-- =============================================================================
-- ChantierFlow — Signature électronique des factures.
-- =============================================================================
-- Reprend le mécanisme déjà utilisé pour les devis (jeton public, signature
-- horodatée avec IP) afin que le client puisse accuser réception d'une
-- facture en ligne. Contrairement à la signature d'un devis, signer une
-- facture n'a aucun effet sur son statut de paiement (À payer / Payée /
-- En retard) : c'est un accusé de réception, pas un paiement — le déclencheur
-- factures_only_statut_updatable() n'a d'ailleurs jamais interdit les
-- colonnes ajoutées ici de bouger, seulement montant/lignes/numéro/etc.
set search_path = public, extensions;

alter table public.factures
  add column signature_token text,
  add column lien_expire_le  timestamptz,
  add column signature_nom   text,
  add column signe_le        timestamptz,
  add column signature_ip    text;

update public.factures
set signature_token = encode(gen_random_bytes(32), 'hex'),
    lien_expire_le  = now() + interval '30 days'
where signature_token is null;

alter table public.factures
  alter column signature_token set default encode(gen_random_bytes(32), 'hex'),
  alter column lien_expire_le  set default (now() + interval '30 days'),
  add constraint factures_signature_token_key unique (signature_token);

-- ------------------------------------------------------------------ fonctions --

create or replace function public.signer_facture(p_token text, p_nom text, p_ip text default '')
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare f public.factures%rowtype;
begin
  if coalesce(p_token, '') = '' then raise exception 'Lien invalide ou facture introuvable'; end if;
  if char_length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Votre nom complet est requis pour signer'; end if;

  select * into f from public.factures where signature_token = p_token for update;
  if not found then raise exception 'Lien invalide ou facture introuvable'; end if;
  if f.lien_expire_le is not null and f.lien_expire_le < now() then
    raise exception 'Ce lien a expiré. Demandez un nouveau lien à l''entreprise';
  end if;
  if f.signe_le is not null then
    raise exception 'Cette facture a déjà été signée le %', to_char(f.signe_le at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  end if;

  update public.factures
  set signe_le = now(), signature_nom = left(trim(p_nom), 100), signature_ip = left(p_ip, 45)
  where id = f.id;

  return jsonb_build_object('factureId', f.id, 'numero', f.numero, 'signeLe', now());
end $$;

create function public.get_facture_public(p_token text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', f.id, 'numero', f.numero, 'date', f.date, 'statut', f.statut, 'montant', f.montant,
    'lignes', f.lignes, 'signature_nom', f.signature_nom, 'signe_le', f.signe_le,
    'lien_expire_le', f.lien_expire_le,
    'client', jsonb_build_object('nom', c.nom, 'entreprise', c.entreprise, 'email', c.email,
                                 'telephone', c.telephone, 'adresse', c.adresse),
    'entreprise', jsonb_build_object(
      'nom', coalesce(nullif(s.nom, ''), o.name), 'adresse', s.adresse, 'ville', s.ville,
      'telephone', s.telephone, 'email', s.email, 'couleur', coalesce(s.couleur, '#173D3A'),
      'identifiant_legal', s.identifiant_legal, 'numero_tva', s.numero_tva))
  from public.factures f
  join public.clients c on c.id = f.client_id
  join public.organizations o on o.id = f.organization_id
  left join public.organization_settings s on s.organization_id = f.organization_id
  where coalesce(p_token, '') <> '' and f.signature_token = p_token;
$$;

-- -------------------------------------------------------------------- droits --
-- Mêmes règles que pour les devis : ces deux fonctions sont les seules à être
-- exécutables sans compte (client via son jeton public).
revoke execute on function
  public.signer_facture(text, text, text), public.get_facture_public(text)
from public, anon, authenticated;

grant execute on function
  public.signer_facture(text, text, text), public.get_facture_public(text)
to anon, authenticated;

-- ------------------------------------------------------- diagnostic_schema --
create or replace function public.diagnostic_schema() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_catalog' as $$
declare
  v_tables text[] := array['profiles','organizations','organization_members','invitations',
    'organization_settings','clients','chantiers','document_counters','devis','factures','avoirs',
    'paiements','acomptes','depenses','pointages','materiaux','mouvements_stock','activity_logs',
    'modeles_devis','bons_commande'];
  v_fonctions text[] := array['is_org_member','has_org_role','next_document_number','create_organization',
    'inviter_membre','accepter_invitation','supprimer_mon_compte','changer_statut_devis','signer_devis',
    'enregistrer_paiement','enregistrer_mouvement_stock','get_devis_public','get_chantier_public',
    'creer_acompte','payer_acompte','signer_facture','get_facture_public'];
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
