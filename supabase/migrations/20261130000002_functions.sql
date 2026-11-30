-- =============================================================================
-- ChantierFlow — fonctions SQL, triggers et RPC appelées par l'application
-- Les messages levés par `raise exception` (code P0001) sont affichés tels quels
-- à l'utilisateur par messageRpc() (lib/api/documents.ts) : ils restent lisibles.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers utilisés par les politiques RLS (SECURITY DEFINER : pas de récursion
-- sur organization_members)
-- -----------------------------------------------------------------------------
create or replace function public.is_org_member(p_org uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org and user_id = auth.uid()
  );
$$;

create or replace function public.org_has_role(p_org uuid, p_roles text[])
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org and user_id = auth.uid() and role = any (p_roles)
  );
$$;

-- Total TTC d'un tableau de lignes JSON (quantité × prix × (1 + TVA)).
create or replace function public.total_ttc_lignes(p_lignes jsonb)
returns numeric
language sql immutable as $$
  select coalesce(round(sum(
    coalesce((v->>'quantite')::numeric, 0)
    * coalesce((v->>'prixUnitaire')::numeric, 0)
    * (1 + coalesce((v->>'tauxTVA')::numeric, 20) / 100)
  ), 2), 0)
  from jsonb_array_elements(
    case when jsonb_typeof(p_lignes) = 'array' then p_lignes else '[]'::jsonb end
  ) as l(v);
$$;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

-- Création automatique du profil à l'inscription.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Le nom affiché dans l'équipe suit le profil.
create or replace function public.sync_member_name()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.full_name is distinct from old.full_name then
    update public.organization_members set full_name = new.full_name where user_id = new.id;
  end if;
  return new;
end;
$$;

create trigger profiles_sync_member_name
  after update of full_name on public.profiles
  for each row execute function public.sync_member_name();

-- Devis : montant TTC recalculé depuis les lignes.
create or replace function public.devis_before_write()
returns trigger
language plpgsql as $$
begin
  new.montant := public.total_ttc_lignes(new.lignes);
  return new;
end;
$$;

create trigger devis_before_write
  before insert or update of lignes on public.devis
  for each row execute function public.devis_before_write();

-- Factures : montant TTC, noms dénormalisés et échéance.
create or replace function public.factures_before_write()
returns trigger
language plpgsql as $$
declare
  v_delai integer;
begin
  if tg_op = 'INSERT' or new.lignes is distinct from old.lignes then
    new.montant := public.total_ttc_lignes(new.lignes);
  end if;

  if coalesce(new.client_nom, '') = '' and new.client_id is not null then
    select coalesce(nullif(entreprise, ''), nom) into new.client_nom
    from public.clients where id = new.client_id;
    new.client_nom := coalesce(new.client_nom, '');
  end if;

  if coalesce(new.devis_numero, '') = '' and new.devis_id is not null then
    select numero into new.devis_numero from public.devis where id = new.devis_id;
    new.devis_numero := coalesce(new.devis_numero, '');
  end if;

  if new.date_echeance is null then
    select delai_paiement into v_delai
    from public.organization_settings where organization_id = new.organization_id;
    new.date_echeance := new.date + coalesce(v_delai, 30);
  end if;

  return new;
end;
$$;

create trigger factures_before_write
  before insert or update on public.factures
  for each row execute function public.factures_before_write();

-- Pointages : copie du nom du salarié et du chantier.
create or replace function public.pointages_before_write()
returns trigger
language plpgsql as $$
begin
  if coalesce(new.user_nom, '') = '' and new.user_id is not null then
    select coalesce(m.full_name, '') into new.user_nom
    from public.organization_members m
    where m.organization_id = new.organization_id and m.user_id = new.user_id;
    new.user_nom := coalesce(new.user_nom, '');
  end if;

  select nom into new.chantier_nom from public.chantiers where id = new.chantier_id;
  new.chantier_nom := coalesce(new.chantier_nom, '');
  return new;
end;
$$;

create trigger pointages_before_write
  before insert or update on public.pointages
  for each row execute function public.pointages_before_write();

-- -----------------------------------------------------------------------------
-- Numérotation : DEV-0001, FAC-0001, AV-0001 (par entreprise)
-- NB : le compteur avance même si l'insertion qui suit échoue → trous possibles.
-- -----------------------------------------------------------------------------
create or replace function public.next_document_number(p_org uuid, p_kind text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_next integer;
begin
  if not public.is_org_member(p_org) then
    raise exception 'Accès refusé.';
  end if;
  if p_kind not in ('DEV', 'FAC', 'AV') then
    raise exception 'Type de document invalide.';
  end if;

  insert into public.document_counters (organization_id, kind, last_value)
  values (p_org, p_kind, 1)
  on conflict (organization_id, kind)
  do update set last_value = public.document_counters.last_value + 1
  returning last_value into v_next;

  return p_kind || '-' || lpad(v_next::text, 4, '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- Entreprises et équipe
-- -----------------------------------------------------------------------------
create or replace function public.create_organization(p_name text, p_sector text default 'general')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_org  uuid;
  v_full text;
begin
  if v_user is null then
    raise exception 'Connexion requise.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 150 then
    raise exception 'Le nom doit contenir entre 2 et 150 caractères.';
  end if;

  select full_name into v_full from public.profiles where id = v_user;

  -- Essai de 14 jours avec les limites du plan Pro (cf. lib/api/limites.ts).
  insert into public.organizations (name, sector, essai_termine_le, created_by)
  values (v_name, coalesce(p_sector, 'general'), now() + interval '14 days', v_user)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role, full_name)
  values (v_org, v_user, 'owner', v_full);

  insert into public.organization_settings (organization_id, nom)
  values (v_org, v_name);

  return v_org;
end;
$$;

create or replace function public.inviter_membre(p_org uuid, p_email text, p_role text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_role  text := case when p_role = 'collaborateur' then 'collaborator' else p_role end;
  v_id    uuid;
begin
  if not public.org_has_role(p_org, array['owner', 'admin']) then
    raise exception 'Seul un propriétaire ou un administrateur peut inviter des membres.';
  end if;
  if v_role not in ('admin', 'manager', 'accountant', 'collaborator') then
    raise exception 'Rôle invalide.';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Adresse e-mail invalide.';
  end if;

  if exists (
    select 1 from public.organization_members m
    join auth.users u on u.id = m.user_id
    where m.organization_id = p_org and lower(u.email) = v_email
  ) then
    raise exception 'Cette personne fait déjà partie de l''équipe.';
  end if;

  -- Une seule invitation en attente par adresse : on la remplace.
  delete from public.invitations
  where organization_id = p_org and lower(email) = v_email and accepted_at is null;

  insert into public.invitations (organization_id, email, role, invited_by)
  values (p_org, v_email, v_role, auth.uid())
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.accepter_invitation(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user  uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv   public.invitations;
  v_full  text;
begin
  if v_user is null then
    raise exception 'Connexion requise.';
  end if;

  select * into v_inv from public.invitations where token = p_token for update;
  if not found then
    raise exception 'Invitation introuvable.';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'Cette invitation a déjà été utilisée.';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'Cette invitation a expiré.';
  end if;
  if lower(v_inv.email) <> v_email then
    raise exception 'Cette invitation est destinée à une autre adresse e-mail.';
  end if;

  select full_name into v_full from public.profiles where id = v_user;

  insert into public.organization_members (organization_id, user_id, role, full_name)
  values (v_inv.organization_id, v_user, v_inv.role, v_full)
  on conflict (organization_id, user_id) do nothing;

  update public.invitations set accepted_at = now() where id = v_inv.id;

  return jsonb_build_object('organizationId', v_inv.organization_id, 'role', v_inv.role);
end;
$$;

create or replace function public.supprimer_mon_compte()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  r      record;
begin
  if v_user is null then
    raise exception 'Connexion requise.';
  end if;

  for r in
    select organization_id from public.organization_members
    where user_id = v_user and role = 'owner'
  loop
    if exists (
      select 1 from public.organization_members
      where organization_id = r.organization_id and user_id <> v_user
    ) then
      raise exception 'Vous êtes propriétaire d''une entreprise qui compte d''autres membres. Retirez-les avant de supprimer votre compte.';
    end if;
    delete from public.organizations where id = r.organization_id;
  end loop;

  delete from public.organization_members where user_id = v_user;
  delete from public.profiles where id = v_user;
  -- L'utilisateur Auth est supprimé ensuite par la route API (clé service_role).
end;
$$;

-- -----------------------------------------------------------------------------
-- Devis
-- -----------------------------------------------------------------------------
create or replace function public.changer_statut_devis(p_devis_id uuid, p_statut text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_devis public.devis;
begin
  if p_statut not in ('Brouillon', 'Envoyé', 'Accepté', 'Refusé') then
    raise exception 'Statut invalide.';
  end if;

  select * into v_devis from public.devis where id = p_devis_id for update;
  if not found or not public.org_has_role(
    v_devis.organization_id, array['owner', 'admin', 'manager', 'collaborator']
  ) then
    raise exception 'Devis introuvable ou accès refusé.';
  end if;

  if v_devis.statut = 'Facturé' then
    raise exception 'Ce devis a déjà été facturé : son statut ne peut plus changer.';
  end if;

  update public.devis set statut = p_statut where id = p_devis_id;
end;
$$;

-- Appelée par le client, sans compte (page /signer) : exécutable par `anon`.
create or replace function public.signer_devis(p_token text, p_nom text, p_ip text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_devis public.devis;
  v_nom   text := btrim(coalesce(p_nom, ''));
begin
  if coalesce(p_token, '') = '' then
    raise exception 'Lien de signature invalide.';
  end if;
  if char_length(v_nom) < 2 then
    raise exception 'Votre nom complet est requis pour signer.';
  end if;

  select * into v_devis from public.devis where signature_token = p_token for update;
  if not found then
    raise exception 'Devis introuvable ou lien invalide.';
  end if;
  if v_devis.lien_expire_le is not null and v_devis.lien_expire_le < now() then
    raise exception 'Ce lien de signature a expiré.';
  end if;
  if v_devis.signe_le is not null or v_devis.statut in ('Accepté', 'Facturé') then
    raise exception 'Ce devis a déjà été signé.';
  end if;
  if v_devis.statut = 'Refusé' then
    raise exception 'Ce devis a été refusé et ne peut plus être signé.';
  end if;

  update public.devis
  set statut = 'Accepté', signature_nom = v_nom, signe_le = now(), signature_ip = nullif(p_ip, '')
  where id = v_devis.id;

  return jsonb_build_object('statut', 'Accepté', 'signatureNom', v_nom, 'signeLe', now());
end;
$$;

-- -----------------------------------------------------------------------------
-- Paiements
-- -----------------------------------------------------------------------------
create or replace function public.enregistrer_paiement(
  p_facture_id uuid, p_montant numeric, p_date date, p_mode text, p_reference text default ''
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_facture public.factures;
  v_deja    numeric;
  v_id      uuid;
begin
  select * into v_facture from public.factures where id = p_facture_id for update;
  if not found or not public.org_has_role(
    v_facture.organization_id, array['owner', 'admin', 'manager', 'accountant']
  ) then
    raise exception 'Facture introuvable ou accès refusé.';
  end if;

  if p_montant is null or p_montant <= 0 then
    raise exception 'Le montant doit être supérieur à zéro.';
  end if;

  select coalesce(sum(montant), 0) into v_deja
  from public.paiements where facture_id = p_facture_id;

  if v_deja + p_montant > v_facture.montant + 0.01 then
    raise exception 'Le paiement dépasse le reste à payer (% €).', round(v_facture.montant - v_deja, 2);
  end if;

  insert into public.paiements (organization_id, facture_id, montant, date, mode, reference)
  values (v_facture.organization_id, p_facture_id, round(p_montant, 2), p_date, p_mode, coalesce(p_reference, ''))
  returning id into v_id;

  if v_deja + p_montant >= v_facture.montant - 0.01 then
    update public.factures set statut = 'Payée' where id = p_facture_id;
  end if;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Stocks
-- Entrée : + quantité · Sortie : − quantité · Ajustement : le stock devient la quantité saisie
-- -----------------------------------------------------------------------------
create or replace function public.enregistrer_mouvement_stock(
  p_materiau_id uuid, p_type text, p_quantite numeric, p_date date,
  p_chantier_id uuid default null, p_reference text default '', p_notes text default ''
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_mat      public.materiaux;
  v_chantier text := '';
  v_id       uuid;
begin
  select * into v_mat from public.materiaux where id = p_materiau_id for update;
  if not found or not public.is_org_member(v_mat.organization_id) then
    raise exception 'Matériau introuvable ou accès refusé.';
  end if;

  if p_type not in ('Entrée', 'Sortie', 'Ajustement') then
    raise exception 'Type de mouvement invalide.';
  end if;
  if p_quantite is null or p_quantite < 0 or (p_type <> 'Ajustement' and p_quantite = 0) then
    raise exception 'Quantité invalide.';
  end if;

  if p_chantier_id is not null then
    select nom into v_chantier from public.chantiers
    where id = p_chantier_id and organization_id = v_mat.organization_id;
    if not found then
      raise exception 'Chantier introuvable.';
    end if;
  end if;

  if p_type = 'Entrée' then
    update public.materiaux set stock_actuel = stock_actuel + p_quantite where id = v_mat.id;
  elsif p_type = 'Sortie' then
    if v_mat.stock_actuel - p_quantite < 0 then
      raise exception 'Stock insuffisant : % disponible(s).', v_mat.stock_actuel;
    end if;
    update public.materiaux set stock_actuel = stock_actuel - p_quantite where id = v_mat.id;
  else
    update public.materiaux set stock_actuel = p_quantite where id = v_mat.id;
  end if;

  insert into public.mouvements_stock
    (organization_id, materiau_id, materiau_nom, type, quantite, date,
     chantier_id, chantier_nom, reference, notes, created_by)
  values
    (v_mat.organization_id, v_mat.id, v_mat.nom, p_type, p_quantite, p_date,
     p_chantier_id, coalesce(v_chantier, ''), coalesce(p_reference, ''), coalesce(p_notes, ''), auth.uid())
  returning id into v_id;

  return v_id;
end;
$$;
