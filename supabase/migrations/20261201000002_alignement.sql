-- =============================================================================
-- ChantierFlow — ALIGNEMENT : corrections de sécurité et de fonctionnement
-- À appliquer sur la production (après avoir marqué le baseline comme appliqué).
-- Voir supabase/COMPARAISON_PROD.md pour le détail de chaque correction.
-- =============================================================================
set search_path = public, extensions;

-- =============================================================================
-- 1. SÉCURITÉ : l'abonnement n'est plus modifiable par les utilisateurs
--    Avant : owner et admin pouvaient faire UPDATE organizations SET plan = 'business'
--    depuis le navigateur (toutes les colonnes étaient modifiables).
--    Désormais seuls le webhook Stripe et la route de paiement (clé service_role) l'écrivent.
-- =============================================================================
revoke insert, update, delete on public.organizations from authenticated;
grant update (name, sector) on public.organizations to authenticated;

-- L'accès anonyme direct aux tables n'a aucune raison d'exister (RLS le bloquait
-- déjà, c'est une ceinture de sécurité supplémentaire).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Journal d'activité : on ne peut écrire qu'en son propre nom.
drop policy if exists "membres peuvent insérer" on public.activity_logs;
create policy activity_logs_insert on public.activity_logs for insert to authenticated
  with check (user_id = auth.uid() and is_org_member(organization_id));

-- Retirer un membre de l'équipe (aucune politique DELETE n'existait).
create policy organization_members_delete on public.organization_members for delete to authenticated
  using (has_org_role(organization_id, array['owner','admin']) and role <> 'owner');

-- =============================================================================
-- 2. STOCKS : textes mal encodés (UTF-8 relu en Latin-1) dans les contraintes
-- =============================================================================
create function pg_temp.repare(t text) returns text language plpgsql as $$
begin
  if t ~ '[ÃÂ]' then return convert_from(convert_to(t, 'LATIN1'), 'UTF8'); end if;
  return t;
exception when others then
  return t;
end $$;

alter table public.materiaux
  drop constraint materiaux_categorie_check,
  drop constraint materiaux_unite_check;
alter table public.mouvements_stock drop constraint mouvements_stock_type_check;

update public.materiaux
   set categorie = pg_temp.repare(categorie), unite = pg_temp.repare(unite)
 where categorie ~ '[ÃÂ]' or unite ~ '[ÃÂ]';
update public.mouvements_stock set type = pg_temp.repare(type) where type ~ '[ÃÂ]';

alter table public.materiaux
  alter column categorie set default 'Matériaux',
  alter column unite set default 'unité',
  add constraint materiaux_categorie_check check (categorie in
    ('Matériaux','Électricité','Plomberie','Peinture','Outillage','Équipement','Autre')),
  add constraint materiaux_unite_check check (unite in
    ('unité','kg','tonne','m','m²','m³','litre','sac'));
alter table public.mouvements_stock
  add constraint mouvements_stock_type_check check (type in ('Entrée','Sortie','Ajustement'));

-- =============================================================================
-- 3. SUPPRESSION DE COMPTE : les clés vers auth.users ne doivent pas bloquer
--    Sans cela, supprimer l'utilisateur échoue dès qu'il a écrit un pointage,
--    un paiement, une dépense, un mouvement de stock ou une ligne de journal.
--    Les noms restent lisibles (pointages.user_nom, activity_logs.user_name).
-- =============================================================================
alter table public.activity_logs
  drop constraint activity_logs_user_id_fkey,
  add constraint activity_logs_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;
alter table public.depenses
  drop constraint depenses_created_by_fkey,
  add constraint depenses_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.mouvements_stock
  drop constraint mouvements_stock_created_by_fkey,
  add constraint mouvements_stock_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.paiements
  drop constraint paiements_created_by_fkey,
  add constraint paiements_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.pointages
  alter column user_id drop not null,
  drop constraint pointages_user_id_fkey,
  add constraint pointages_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;
alter table public.invitations
  alter column invited_by drop not null,
  drop constraint invitations_invited_by_fkey,
  add constraint invitations_invited_by_fkey foreign key (invited_by) references auth.users (id) on delete set null;

-- =============================================================================
-- 4. FACTURATION : montant TTC, et signature qui fonctionne sans compte
--    Avant : la facture créée à l'acceptation d'un devis avait pour montant le
--    total HT (TVA oubliée), et signer_devis appelait changer_statut_devis, qui
--    exige un utilisateur connecté : la signature échouait toujours pour un client.
-- =============================================================================
create function public.total_ttc_lignes(p_lignes jsonb) returns numeric
language sql immutable as $$
  select coalesce(round(sum(
    coalesce((v ->> 'quantite')::numeric, 0)
    * coalesce((v ->> 'prixUnitaire')::numeric, 0)
    * (1 + coalesce((v ->> 'tauxTVA')::numeric, 20) / 100)
  ), 2), 0)
  from jsonb_array_elements(
    case when jsonb_typeof(p_lignes) = 'array' then p_lignes else '[]'::jsonb end) as l(v);
$$;

-- Numérotation : version interne (sans contrôle de session) + version publique.
create function public._next_document_number(p_org uuid, p_kind text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_year integer := extract(year from now())::integer; v_val integer;
begin
  if p_kind not in ('DEV','FAC','AC','AV') then raise exception 'Type de document invalide'; end if;
  insert into public.document_counters (organization_id, kind, year, last_value)
  values (p_org, p_kind, v_year, 1)
  on conflict (organization_id, kind, year)
  do update set last_value = public.document_counters.last_value + 1
  returning last_value into v_val;
  return p_kind || '-' || v_year || '-' || lpad(v_val::text, 4, '0');
end $$;

create or replace function public.next_document_number(p_org uuid, p_kind text) returns text
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_org_member(p_org) then raise exception 'Acces refuse'; end if;
  return public._next_document_number(p_org, p_kind);
end $$;

-- Crée (une seule fois) la facture d'un devis accepté, montant TTC. Interne.
create function public.creer_facture_depuis_devis(p_devis_id uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype; v_id uuid; v_client text;
begin
  select * into d from public.devis where id = p_devis_id for update;
  if not found then raise exception 'Devis introuvable'; end if;

  select id into v_id from public.factures where devis_id = d.id;
  if found then return v_id; end if;

  select coalesce(nullif(trim(c.entreprise), ''), c.nom) into v_client
  from public.clients c where c.id = d.client_id;

  insert into public.factures
    (organization_id, numero, devis_id, devis_numero, client_id, client_nom,
     chantier_id, chantier_nom, date, montant, statut, lignes)
  values
    (d.organization_id, public._next_document_number(d.organization_id, 'FAC'),
     d.id, d.numero, d.client_id, coalesce(v_client, 'Client inconnu'),
     d.chantier_id, coalesce(d.chantier_nom, ''), current_date,
     public.total_ttc_lignes(d.lignes), 'À payer', d.lignes)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.changer_statut_devis(p_devis_id uuid, p_statut text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype;
begin
  if p_statut not in ('Brouillon','Envoyé','Accepté','Refusé') then raise exception 'Statut invalide'; end if;

  select * into d from public.devis where id = p_devis_id for update;
  if not found then raise exception 'Devis introuvable'; end if;

  if not public.has_org_role(d.organization_id, array['owner','admin','manager','collaborator']) then
    raise exception 'Accès refusé';
  end if;

  if p_statut = 'Accepté' and d.statut <> 'Accepté' then
    perform public.creer_facture_depuis_devis(d.id);
  end if;

  update public.devis set statut = p_statut where id = d.id;
end $$;

create or replace function public.signer_devis(p_token text, p_nom text, p_ip text default '')
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype;
begin
  if coalesce(p_token, '') = '' then raise exception 'Lien invalide ou devis introuvable'; end if;
  if char_length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Votre nom complet est requis pour signer'; end if;

  select * into d from public.devis where signature_token = p_token for update;
  if not found then raise exception 'Lien invalide ou devis introuvable'; end if;
  if d.lien_expire_le < now() then raise exception 'Ce lien a expiré. Demandez un nouveau lien à l''entreprise'; end if;
  if d.statut = 'Refusé' then raise exception 'Ce devis a été refusé et ne peut plus être signé'; end if;
  if d.signe_le is not null then
    raise exception 'Ce devis a déjà été signé le %', to_char(d.signe_le at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  end if;
  if d.statut not in ('Brouillon', 'Envoyé') then
    raise exception 'Ce devis ne peut plus être signé (statut : %)', d.statut;
  end if;

  update public.devis
  set signe_le = now(), signature_nom = left(trim(p_nom), 100), signature_ip = left(p_ip, 45), statut = 'Accepté'
  where id = d.id;

  perform public.creer_facture_depuis_devis(d.id);

  return jsonb_build_object('devisId', d.id, 'numero', d.numero, 'signeLe', now());
end $$;

-- =============================================================================
-- 5. FONCTIONS À TEXTES MAL ENCODÉS
-- =============================================================================
create or replace function public.enregistrer_mouvement_stock(
  p_materiau_id uuid, p_type text, p_quantite numeric, p_date date,
  p_chantier_id uuid default null, p_reference text default '', p_notes text default ''
) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare m public.materiaux%rowtype; v_chantier text := ''; v_nouveau numeric(14,3); v_id uuid;
begin
  if p_type not in ('Entrée','Sortie','Ajustement') then raise exception 'Type de mouvement invalide'; end if;

  select * into m from public.materiaux where id = p_materiau_id for update;
  if not found then raise exception 'Matériau introuvable'; end if;
  if not public.has_org_role(m.organization_id, array['owner','admin','manager','collaborator']) then
    raise exception 'Accès refusé';
  end if;
  if p_date is null then raise exception 'La date du mouvement est obligatoire'; end if;
  if p_quantite is null or p_quantite <= 0 then
    raise exception 'La quantité doit être supérieure à zéro';
  end if;

  if p_chantier_id is not null then
    select nom into v_chantier from public.chantiers
    where id = p_chantier_id and organization_id = m.organization_id;
    if not found then raise exception 'Chantier introuvable'; end if;
  end if;

  if p_type = 'Entrée' then
    v_nouveau := m.stock_actuel + p_quantite;
  elsif p_type = 'Sortie' then
    if p_quantite > m.stock_actuel then
      raise exception 'Stock insuffisant : % % disponible(s)', m.stock_actuel, m.unite;
    end if;
    v_nouveau := m.stock_actuel - p_quantite;
  else
    v_nouveau := p_quantite;   -- ajustement : nouvelle valeur du stock
  end if;

  update public.materiaux set stock_actuel = v_nouveau where id = m.id;
  insert into public.mouvements_stock
    (organization_id, materiau_id, materiau_nom, type, quantite, date,
     chantier_id, chantier_nom, reference, notes, created_by)
  values (m.organization_id, m.id, m.nom, p_type, p_quantite, p_date, p_chantier_id,
          coalesce(v_chantier, ''), left(coalesce(p_reference, ''), 200), left(coalesce(p_notes, ''), 1000), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.create_organization(p_name text, p_sector text default 'general')
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_user_id uuid; v_org_id uuid; v_name text; v_sector text; v_full_name text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then raise exception 'Authentification requise'; end if;

  v_name := trim(p_name);
  if v_name is null or char_length(v_name) < 2 or char_length(v_name) > 150 then
    raise exception 'Le nom doit contenir entre 2 et 150 caractères';
  end if;

  v_sector := lower(trim(coalesce(p_sector, 'general')));
  if v_sector not in ('general','construction','services','commerce','maintenance','technology','other') then
    raise exception 'Secteur d''activité invalide';
  end if;

  if exists (select 1 from public.organization_members where user_id = v_user_id) then
    raise exception 'Ce compte possède déjà une entreprise';
  end if;

  select nullif(trim(u.raw_user_meta_data ->> 'full_name'), '') into v_full_name
  from auth.users u where u.id = v_user_id;

  insert into public.profiles (id, full_name, created_at, updated_at)
  values (v_user_id, v_full_name, now(), now())
  on conflict (id) do update
    set full_name = coalesce(excluded.full_name, public.profiles.full_name), updated_at = now();

  insert into public.organizations (name, sector, created_by) values (v_name, v_sector, v_user_id)
  returning id into v_org_id;
  insert into public.organization_members (organization_id, user_id, role) values (v_org_id, v_user_id, 'owner');
  return v_org_id;
end $$;

-- gen_random_bytes (pgcrypto) vit dans le schéma `extensions` sur Supabase : sans lui
-- dans le search_path, renouveler une invitation (ON CONFLICT) échouait.
create or replace function public.inviter_membre(p_org uuid, p_email text, p_role text default 'collaborator')
returns uuid language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_email text := lower(trim(p_email)); v_id uuid;
begin
  if not public.has_org_role(p_org, array['owner','admin']) then
    raise exception 'Seul un propriétaire ou un administrateur peut inviter des membres';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide'; end if;
  if p_role not in ('admin','manager','accountant','collaborator') then raise exception 'Rôle invalide'; end if;

  if exists (select 1 from public.organization_members om join auth.users u on u.id = om.user_id
             where om.organization_id = p_org and lower(u.email) = v_email) then
    raise exception 'Cette personne est déjà membre de l''entreprise';
  end if;

  insert into public.invitations (organization_id, email, role, invited_by, expires_at, accepted_at)
  values (p_org, v_email, p_role, auth.uid(), now() + interval '7 days', null)
  on conflict (organization_id, email) do update
    set role = excluded.role, token = encode(gen_random_bytes(32), 'hex'),
        invited_by = excluded.invited_by, expires_at = excluded.expires_at, accepted_at = null
  returning id into v_id;
  return v_id;
end $$;

-- =============================================================================
-- 6. FONCTIONS MANQUANTES
-- =============================================================================
create function public.supprimer_mon_compte() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid := auth.uid(); r record;
begin
  if v_user is null then raise exception 'Connexion requise'; end if;

  for r in select organization_id from public.organization_members where user_id = v_user and role = 'owner' loop
    if exists (select 1 from public.organization_members
               where organization_id = r.organization_id and user_id <> v_user) then
      raise exception 'Vous êtes propriétaire d''une entreprise qui compte d''autres membres. Retirez-les avant de supprimer votre compte.';
    end if;
    -- Ordre imposé par les clés étrangères RESTRICT.
    delete from public.acomptes where organization_id = r.organization_id;
    delete from public.paiements where organization_id = r.organization_id;
    delete from public.avoirs where organization_id = r.organization_id;
    delete from public.factures where organization_id = r.organization_id;
    delete from public.depenses where organization_id = r.organization_id;
    delete from public.pointages where organization_id = r.organization_id;
    delete from public.mouvements_stock where organization_id = r.organization_id;
    delete from public.materiaux where organization_id = r.organization_id;
    delete from public.devis where organization_id = r.organization_id;
    delete from public.chantiers where organization_id = r.organization_id;
    delete from public.clients where organization_id = r.organization_id;
    delete from public.organizations where id = r.organization_id;
  end loop;

  delete from public.organization_members where user_id = v_user;
  delete from public.profiles where id = v_user;
  -- L'utilisateur Auth est supprimé ensuite par la route API (clé service_role).
end $$;

create function public.get_devis_public(p_token text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', d.id, 'numero', d.numero, 'date', d.date, 'statut', d.statut, 'lignes', d.lignes,
    'signature_nom', d.signature_nom, 'signe_le', d.signe_le, 'lien_expire_le', d.lien_expire_le,
    'client', jsonb_build_object('nom', c.nom, 'entreprise', c.entreprise, 'email', c.email,
                                 'telephone', c.telephone, 'adresse', c.adresse),
    'entreprise', jsonb_build_object(
      'nom', coalesce(nullif(s.nom, ''), o.name), 'adresse', s.adresse, 'ville', s.ville,
      'telephone', s.telephone, 'email', s.email, 'couleur', coalesce(s.couleur, '#173D3A'),
      'identifiant_legal', s.identifiant_legal, 'numero_tva', s.numero_tva))
  from public.devis d
  join public.clients c on c.id = d.client_id
  join public.organizations o on o.id = d.organization_id
  left join public.organization_settings s on s.organization_id = d.organization_id
  where coalesce(p_token, '') <> '' and d.signature_token = p_token;
$$;

create function public.get_chantier_public(p_token text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', ch.id, 'nom', ch.nom, 'adresse', ch.adresse, 'date_debut', ch.date_debut, 'date_fin', ch.date_fin,
    'budget', ch.budget, 'avancement', ch.avancement, 'statut', ch.statut, 'description', ch.description,
    'partage_client', ch.partage_client, 'partage_avancement', ch.partage_avancement,
    'partage_factures', ch.partage_factures,
    'client', jsonb_build_object('nom', c.nom, 'entreprise', c.entreprise),
    'entreprise', jsonb_build_object(
      'nom', coalesce(nullif(s.nom, ''), o.name), 'telephone', s.telephone, 'email', s.email,
      'couleur', coalesce(s.couleur, '#173D3A'), 'adresse', s.adresse, 'ville', s.ville),
    'factures', case when ch.partage_factures then coalesce((
        select jsonb_agg(jsonb_build_object('numero', f.numero, 'date', f.date, 'montant', f.montant, 'statut', f.statut)
                         order by f.date desc)
        from public.factures f where f.chantier_id = ch.id), '[]'::jsonb) else '[]'::jsonb end,
    'pointages', coalesce((
        select jsonb_agg(to_jsonb(x)) from (
          select p.date, p.heures, p.description, p.user_nom from public.pointages p
          where p.chantier_id = ch.id order by p.date desc limit 50) x), '[]'::jsonb))
  from public.chantiers ch
  left join public.clients c on c.id = ch.client_id
  join public.organizations o on o.id = ch.organization_id
  left join public.organization_settings s on s.organization_id = ch.organization_id
  where coalesce(p_token, '') <> '' and ch.token_client = p_token and ch.partage_client;
$$;

create function public.diagnostic_schema() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_catalog' as $$
declare
  v_tables text[] := array['profiles','organizations','organization_members','invitations',
    'organization_settings','clients','chantiers','document_counters','devis','factures','avoirs',
    'paiements','acomptes','depenses','pointages','materiaux','mouvements_stock','activity_logs'];
  v_fonctions text[] := array['is_org_member','has_org_role','next_document_number','create_organization',
    'inviter_membre','accepter_invitation','supprimer_mon_compte','changer_statut_devis','signer_devis',
    'enregistrer_paiement','enregistrer_mouvement_stock','get_devis_public','get_chantier_public'];
begin
  if not exists (select 1 from public.organization_members
                 where user_id = auth.uid() and role in ('owner', 'admin')) then
    raise exception 'Accès réservé aux propriétaires et aux administrateurs.';
  end if;
  return jsonb_build_object(
    'tables_manquantes', coalesce((select jsonb_agg(t order by t) from unnest(v_tables) t
      where not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                        where n.nspname = 'public' and c.relname = t and c.relkind = 'r')), '[]'::jsonb),
    'tables_sans_rls', coalesce((select jsonb_agg(c.relname order by c.relname)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), '[]'::jsonb),
    'fonctions_manquantes', coalesce((select jsonb_agg(f order by f) from unnest(v_fonctions) f
      where not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                        where n.nspname = 'public' and p.proname = f)), '[]'::jsonb));
end $$;

-- =============================================================================
-- 7. DROITS D'EXÉCUTION
--    Avant : toutes les fonctions étaient exécutables par `anon` (droit par défaut).
-- =============================================================================
revoke execute on function
  public.accepter_invitation(text), public.changer_statut_devis(uuid, text),
  public.create_organization(text, text), public.creer_acompte(uuid, text, text, numeric, numeric, numeric, date),
  public.enregistrer_mouvement_stock(uuid, text, numeric, date, uuid, text, text),
  public.enregistrer_paiement(uuid, numeric, date, text, text), public.has_org_role(uuid, text[]),
  public.inviter_membre(uuid, text, text), public.is_org_member(uuid), public.is_organization_member(uuid),
  public.next_document_number(uuid, text), public.signer_devis(text, text, text),
  public.supprimer_mon_compte(), public.get_devis_public(text), public.get_chantier_public(text),
  public.diagnostic_schema(),
  -- fonctions internes et de triggers : personne ne les appelle directement
  public._next_document_number(uuid, text), public.creer_facture_depuis_devis(uuid),
  public.total_ttc_lignes(jsonb), public.handle_new_user(), public.set_updated_at(),
  public.chantierflow_set_updated_at(), public.factures_only_statut_updatable()
from public, anon, authenticated;

grant execute on function
  public.accepter_invitation(text), public.changer_statut_devis(uuid, text),
  public.create_organization(text, text), public.creer_acompte(uuid, text, text, numeric, numeric, numeric, date),
  public.enregistrer_mouvement_stock(uuid, text, numeric, date, uuid, text, text),
  public.enregistrer_paiement(uuid, numeric, date, text, text), public.has_org_role(uuid, text[]),
  public.inviter_membre(uuid, text, text), public.is_org_member(uuid), public.is_organization_member(uuid),
  public.next_document_number(uuid, text), public.supprimer_mon_compte(), public.diagnostic_schema()
to authenticated;

-- Pages publiques (client sans compte) : signature du devis et portail de suivi.
grant execute on function
  public.signer_devis(text, text, text), public.get_devis_public(text), public.get_chantier_public(text)
to anon, authenticated;
