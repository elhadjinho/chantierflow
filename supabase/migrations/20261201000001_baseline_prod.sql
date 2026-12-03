-- =============================================================================
-- ChantierFlow — BASELINE : reproduction de la base de production (MonSaas)
-- au 1er décembre 2026, d'après son listing (colonnes, contraintes, politiques,
-- triggers) et le code de ses fonctions.
--
--  • Sur la production ce fichier ne doit PAS être exécuté : la base existe déjà.
--    Marquez-le comme appliqué :   supabase migration repair --status applied 20261201000001
--  • Sur une base vierge (local, CI) il recrée l'état de production, défauts compris
--    (textes mal encodés dans les contraintes de `materiaux`, politiques manquantes…).
--    Ils sont corrigés par la migration suivante (…02_alignement.sql).
--  • Les index et contraintes en doublon de la production ne sont pas reproduits.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
set search_path = public, extensions;

-- ---------------------------------------------------------------- tables ----
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.organizations (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null,
  sector                  text not null default 'general',
  plan                    text not null default 'gratuit',
  plan_statut             text not null default 'actif',
  plan_expire_le          timestamptz,
  essai_termine_le        timestamptz default (now() + interval '14 days'),
  stripe_customer_id      text,
  stripe_subscription_id  text,
  created_by              uuid not null references auth.users (id) on delete restrict,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint organizations_name_check check (char_length(trim(both from name)) between 2 and 150),
  constraint organizations_plan_check check (plan in ('gratuit','pro','business')),
  constraint organizations_plan_statut_check check (plan_statut in ('actif','annulé','en_retard','essai')),
  constraint organizations_stripe_customer_id_key unique (stripe_customer_id),
  constraint organizations_stripe_subscription_id_key unique (stripe_subscription_id)
);

create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  role             text not null default 'collaborator',
  created_at       timestamptz not null default now(),
  constraint organization_members_org_user_key unique (organization_id, user_id),
  constraint organization_members_role_check check (role in ('owner','admin','manager','accountant','collaborator'))
);
create index idx_members_user on public.organization_members (user_id);

create table public.invitations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  email            text not null,
  role             text not null default 'collaborator',
  token            text not null default encode(gen_random_bytes(32), 'hex'),
  invited_by       uuid not null references auth.users (id),
  expires_at       timestamptz not null default (now() + interval '7 days'),
  accepted_at      timestamptz,
  created_at       timestamptz not null default now(),
  constraint invitations_email_check check (email = lower(trim(both from email))),
  constraint invitations_org_email_unique unique (organization_id, email),
  constraint invitations_role_check check (role in ('admin','manager','accountant','collaborator')),
  constraint invitations_token_key unique (token)
);

create table public.organization_settings (
  organization_id          uuid primary key references public.organizations (id) on delete cascade,
  nom                      text not null default '',
  responsable              text not null default '',
  adresse                  text not null default '',
  code_postal              text not null default '',
  ville                    text not null default '',
  pays                     text not null default 'France',
  telephone                text not null default '',
  email                    text not null default '',
  site_web                 text not null default '',
  identifiant_legal        text not null default '',
  numero_tva               text not null default '',
  devise                   text not null default 'EUR',
  format_date              text not null default 'DD/MM/YYYY',
  couleur                  text not null default '#173D3A',
  banque                   text not null default '',
  iban                     text not null default '',
  bic                      text not null default '',
  delai_paiement           integer not null default 30,
  conditions_paiement      text not null default 'Paiement par virement bancaire.',
  mentions_legales         text not null default '',
  assurance_nom            text not null default '',
  assurance_numero         text not null default '',
  assurance_assureur       text not null default '',
  forme_juridique          text not null default '',
  capital_social           text not null default '',
  rcs_ville                text not null default '',
  rcs_numero               text not null default '',
  taux_penalites           text not null default '3 fois le taux légal',
  indemnite_recouvrement   text not null default '40',
  mention_autoliquidation  text not null default 'TVA non applicable — autoliquidation par le preneur conformément à l''article 283-2 nonies du CGI.',
  updated_at               timestamptz not null default now(),
  constraint organization_settings_couleur_check check (couleur ~ '^#[0-9A-Fa-f]{6}$'),
  constraint organization_settings_delai_paiement_check check (delai_paiement between 0 and 365),
  constraint organization_settings_devise_check check (devise in ('EUR','XOF','XAF','USD','GBP','MAD','DZD'))
);

create table public.clients (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  nom              text not null,
  entreprise       text,
  email            text,
  telephone        text,
  adresse          text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint clients_id_organization_key unique (id, organization_id),
  constraint clients_nom_check check (char_length(trim(both from nom)) >= 2)
);
create index idx_clients_org on public.clients (organization_id);

create table public.chantiers (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  client_id           uuid,
  nom                 text not null,
  adresse             text,
  date_debut          date,
  date_fin            date,
  budget              numeric not null default 0,
  avancement          integer not null default 0,
  statut              text not null default 'En cours',
  description         text,
  token_client        text default encode(gen_random_bytes(32), 'hex'),
  partage_client      boolean not null default false,
  partage_avancement  boolean not null default true,
  partage_factures    boolean not null default false,
  partage_photos      boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint chantiers_id_org_unique unique (id, organization_id),
  constraint chantiers_token_client_key unique (token_client),
  constraint chantiers_client_organization_fkey foreign key (client_id, organization_id)
    references public.clients (id, organization_id) on delete restrict,
  constraint chantiers_avancement_check check (avancement between 0 and 100),
  constraint chantiers_budget_check check (budget >= 0),
  constraint chantiers_dates_check check (date_debut is null or date_fin is null or date_fin >= date_debut),
  constraint chantiers_nom_check check (char_length(trim(both from nom)) >= 2),
  constraint chantiers_statut_check check (statut in ('A planifier','En cours','En pause','Terminer','Annuler'))
);
create index idx_chantiers_org on public.chantiers (organization_id);
create index idx_chantiers_client on public.chantiers (client_id);

create table public.document_counters (
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  kind             text not null,
  year             integer not null,
  last_value       integer not null default 0,
  primary key (organization_id, kind, year),
  constraint document_counters_kind_check check (kind in ('DEV','FAC','AC','AV'))
);

create table public.devis (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  numero            text not null,
  client_id         uuid not null,
  chantier_id       uuid,
  chantier_nom      text not null default '',
  date              date not null default current_date,
  statut            text not null default 'Brouillon',
  lignes            jsonb not null default '[]'::jsonb,
  signature_token   text default encode(gen_random_bytes(32), 'hex'),
  lien_expire_le    timestamptz default (now() + interval '30 days'),
  signature_nom     text,
  signe_le          timestamptz,
  signature_ip      text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint devis_id_org_unique unique (id, organization_id),
  constraint devis_numero_unique unique (organization_id, numero),
  constraint devis_signature_token_key unique (signature_token),
  constraint devis_client_fkey foreign key (client_id, organization_id)
    references public.clients (id, organization_id) on delete restrict,
  constraint devis_chantier_fkey foreign key (chantier_id, organization_id)
    references public.chantiers (id, organization_id) on delete set null (chantier_id),
  constraint devis_lignes_check check (jsonb_typeof(lignes) = 'array'),
  constraint devis_statut_check check (statut in ('Brouillon','Envoyé','Accepté','Refusé'))
);
create index idx_devis_org on public.devis (organization_id, created_at desc);

create table public.factures (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  numero              text not null,
  devis_id            uuid,
  devis_numero        text not null default '',
  client_id           uuid not null,
  client_nom          text not null,
  chantier_id         uuid,
  chantier_nom        text not null default '',
  date                date not null default current_date,
  montant             numeric not null,
  statut              text not null default 'À payer',
  lignes              jsonb not null default '[]'::jsonb,
  relance_envoyee_le  date,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint factures_id_org_unique unique (id, organization_id),
  constraint factures_numero_unique unique (organization_id, numero),
  constraint factures_devis_unique unique (devis_id),
  constraint factures_client_fkey foreign key (client_id, organization_id)
    references public.clients (id, organization_id) on delete restrict,
  constraint factures_chantier_fkey foreign key (chantier_id, organization_id)
    references public.chantiers (id, organization_id) on delete set null (chantier_id),
  constraint factures_devis_fkey foreign key (devis_id, organization_id)
    references public.devis (id, organization_id) on delete set null (devis_id),
  constraint factures_lignes_check check (jsonb_typeof(lignes) = 'array'),
  constraint factures_montant_check check (montant >= 0),
  constraint factures_statut_check check (statut in ('À payer','Payée','En retard'))
);
create index idx_factures_org on public.factures (organization_id, created_at desc);

create table public.avoirs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  numero           text not null,
  facture_id       uuid not null,
  client_id        uuid not null,
  client_nom       text not null,
  date             date not null default current_date,
  montant          numeric not null,
  motif            text not null default '',
  lignes           jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  constraint avoirs_id_org_unique unique (id, organization_id),
  constraint avoirs_numero_unique unique (organization_id, numero),
  constraint avoirs_facture_fkey foreign key (facture_id, organization_id)
    references public.factures (id, organization_id) on delete restrict,
  constraint avoirs_montant_check check (montant > 0)
);

create table public.paiements (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  facture_id       uuid not null,
  montant          numeric not null,
  date             date not null,
  mode             text not null default 'Virement',
  reference        text not null default '',
  created_by       uuid references auth.users (id),
  created_at       timestamptz not null default now(),
  constraint paiements_facture_fkey foreign key (facture_id, organization_id)
    references public.factures (id, organization_id) on delete restrict,
  constraint paiements_mode_check check (mode in ('Virement','Espèces','Chèque','Carte bancaire','Autre')),
  constraint paiements_montant_check check (montant > 0)
);
create index idx_paiements_facture on public.paiements (facture_id);

create table public.acomptes (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  facture_id       uuid not null,
  numero           text not null,
  type             text not null default 'Acompte',
  description      text not null default '',
  pourcentage      numeric,
  montant_ht       numeric not null,
  taux_tva         numeric not null default 20,
  montant_ttc      numeric not null,
  statut           text not null default 'À payer',
  date             date not null default current_date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint acomptes_id_org_unique unique (id, organization_id),
  constraint acomptes_numero_unique unique (organization_id, numero),
  constraint acomptes_facture_fkey foreign key (facture_id, organization_id)
    references public.factures (id, organization_id) on delete cascade,
  constraint acomptes_montant_ht_check check (montant_ht >= 0),
  constraint acomptes_montant_ttc_check check (montant_ttc >= 0),
  constraint acomptes_statut_check check (statut in ('À payer','Payé','En retard')),
  constraint acomptes_taux_tva_check check (taux_tva in (0, 5.5, 10, 20)),
  constraint acomptes_type_check check (type in ('Acompte','Situation'))
);

create table public.depenses (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  chantier_id      uuid not null,
  description      text not null,
  categorie        text not null default 'Autre',
  fournisseur      text not null default '',
  montant          numeric not null,
  montant_ht       numeric not null default 0,
  taux_tva         numeric not null default 0,
  montant_tva      numeric not null default 0,
  montant_ttc      numeric not null default 0,
  date             date not null,
  reference        text not null default '',
  created_by       uuid references auth.users (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint depenses_chantier_fkey foreign key (chantier_id, organization_id)
    references public.chantiers (id, organization_id) on delete restrict,
  constraint depenses_categorie_check check (categorie in
    ('Matériaux','Main-d’œuvre','Transport','Location de matériel','Sous-traitance','Autre')),
  constraint depenses_description_check check (char_length(trim(both from description)) between 1 and 500),
  constraint depenses_montant_check check (montant > 0)
);
create index idx_depenses_org on public.depenses (organization_id, date desc);
create index idx_depenses_chantier on public.depenses (chantier_id);

create table public.pointages (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  chantier_id      uuid not null,
  chantier_nom     text not null default '',
  user_id          uuid not null references auth.users (id),
  user_nom         text not null default '',
  date             date not null,
  heures           numeric not null,
  taux_horaire     numeric not null default 0,
  description      text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint pointages_id_org_unique unique (id, organization_id),
  constraint pointages_chantier_fkey foreign key (chantier_id, organization_id)
    references public.chantiers (id, organization_id) on delete restrict,
  constraint pointages_heures_check check (heures > 0 and heures <= 24),
  constraint pointages_taux_horaire_check check (taux_horaire >= 0)
);
create index idx_pointages_org on public.pointages (organization_id, date desc);
create index idx_pointages_user on public.pointages (user_id);

-- NB : les textes de CHECK/DEFAULT de `materiaux` et `mouvements_stock` sont mal
-- encodés en production (UTF-8 relu en Latin-1). Reproduits tels quels ici.
create table public.materiaux (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  reference        text not null,
  nom              text not null,
  categorie        text not null default 'MatÃ©riaux',
  unite            text not null default 'unitÃ©',
  fournisseur      text not null default '',
  prix_unitaire    numeric not null default 0,
  stock_actuel     numeric not null default 0,
  seuil_alerte     numeric not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint materiaux_id_org_unique unique (id, organization_id),
  constraint materiaux_categorie_check check (categorie in
    ('MatÃ©riaux','ÃlectricitÃ©','Plomberie','Peinture','Outillage','Ãquipement','Autre')),
  constraint materiaux_nom_check check (char_length(trim(both from nom)) between 1 and 200),
  constraint materiaux_prix_unitaire_check check (prix_unitaire >= 0),
  constraint materiaux_reference_check check (char_length(trim(both from reference)) between 1 and 80),
  constraint materiaux_seuil_alerte_check check (seuil_alerte >= 0),
  constraint materiaux_stock_actuel_check check (stock_actuel >= 0),
  constraint materiaux_unite_check check (unite in
    ('unitÃ©','kg','tonne','m','mÂ²','mÂ³','litre','sac'))
);
create unique index materiaux_reference_unique
  on public.materiaux (organization_id, lower(trim(both from reference)));
create index idx_materiaux_org on public.materiaux (organization_id, nom);

create table public.mouvements_stock (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  materiau_id      uuid,
  materiau_nom     text not null,
  type             text not null,
  quantite         numeric not null,
  date             date not null,
  chantier_id      uuid,
  chantier_nom     text not null default '',
  reference        text not null default '',
  notes            text not null default '',
  created_by       uuid references auth.users (id),
  created_at       timestamptz not null default now(),
  constraint mouvements_materiau_fkey foreign key (materiau_id, organization_id)
    references public.materiaux (id, organization_id) on delete set null (materiau_id),
  constraint mouvements_chantier_fkey foreign key (chantier_id, organization_id)
    references public.chantiers (id, organization_id) on delete set null (chantier_id),
  constraint mouvements_stock_quantite_check check (quantite >= 0),
  constraint mouvements_stock_type_check check (type in ('EntrÃ©e','Sortie','Ajustement'))
);
create index idx_mouvements_org on public.mouvements_stock (organization_id, date desc, created_at desc);

create table public.activity_logs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid references auth.users (id),
  user_name        text,
  action           text not null,
  entity_type      text,
  entity_id        text,
  entity_label     text,
  meta             jsonb default '{}'::jsonb,
  created_at       timestamptz default now()
);
create index activity_logs_organization_id_created_at_idx
  on public.activity_logs (organization_id, created_at desc);

-- ------------------------------------------------------------- fonctions ----
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create or replace function public.chantierflow_set_updated_at() returns trigger
language plpgsql set search_path to 'public', 'pg_temp' as $$
begin new.updated_at = now(); return new; end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.organization_members
                 where organization_id = p_org and user_id = auth.uid());
$$;

create or replace function public.is_organization_member(p_organization_id uuid) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (select 1 from public.organization_members om
                 where om.organization_id = p_organization_id and om.user_id = auth.uid());
$$;

create or replace function public.has_org_role(p_org uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.organization_members
                 where organization_id = p_org and user_id = auth.uid() and role = any (p_roles));
$$;

create or replace function public.factures_only_statut_updatable() returns trigger
language plpgsql as $$
begin
  if new.organization_id is distinct from old.organization_id
     or new.numero       is distinct from old.numero
     or new.client_id    is distinct from old.client_id
     or new.client_nom   is distinct from old.client_nom
     or new.date         is distinct from old.date
     or new.montant      is distinct from old.montant
     or new.lignes       is distinct from old.lignes
     or new.devis_numero is distinct from old.devis_numero
     or (new.devis_id is distinct from old.devis_id and new.devis_id is not null)
  then
    raise exception 'Une facture ne peut pas être modifiée, seul son statut peut changer';
  end if;
  return new;
end $$;

create or replace function public.next_document_number(p_org uuid, p_kind text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  v_year integer := extract(year from now())::integer;
  v_val  integer;
begin
  if not public.is_org_member(p_org) then raise exception 'Acces refuse'; end if;
  if p_kind not in ('DEV','FAC','AC','AV') then raise exception 'Type de document invalide'; end if;

  insert into public.document_counters (organization_id, kind, year, last_value)
  values (p_org, p_kind, v_year, 1)
  on conflict (organization_id, kind, year)
  do update set last_value = public.document_counters.last_value + 1
  returning last_value into v_val;

  return p_kind || '-' || v_year || '-' || lpad(v_val::text, 4, '0');
end $$;

create or replace function public.create_organization(p_name text, p_sector text default 'general')
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  v_user_id uuid; v_org_id uuid; v_name text; v_sector text; v_full_name text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then raise exception 'Authentification requise'; end if;

  v_name := trim(p_name);
  if v_name is null or char_length(v_name) < 2 or char_length(v_name) > 150 then
    raise exception 'Le nom doit contenir entre 2 et 150 caractÃ¨res';
  end if;

  v_sector := lower(trim(coalesce(p_sector, 'general')));
  if v_sector not in ('general','construction','services','commerce','maintenance','technology','other') then
    raise exception 'Secteur d''activitÃ© invalide';
  end if;

  if exists (select 1 from public.organization_members where user_id = v_user_id) then
    raise exception 'Ce compte possÃ¨de dÃ©jÃ  une entreprise';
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

create or replace function public.inviter_membre(p_org uuid, p_email text, p_role text default 'collaborator')
returns uuid language plpgsql security definer set search_path to 'public' as $$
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

create or replace function public.accepter_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare inv public.invitations%rowtype; v_user uuid := auth.uid(); v_email text;
begin
  if v_user is null then raise exception 'Connexion requise'; end if;
  select * into inv from public.invitations where token = p_token for update;
  if not found then raise exception 'Invitation introuvable ou déjà utilisée'; end if;
  if inv.accepted_at is not null then raise exception 'Cette invitation a déjà été acceptée'; end if;
  if inv.expires_at < now() then raise exception 'Cette invitation a expiré'; end if;

  select lower(email) into v_email from auth.users where id = v_user;
  if v_email != inv.email then raise exception 'Cette invitation ne correspond pas à votre adresse e-mail'; end if;

  if exists (select 1 from public.organization_members
             where organization_id = inv.organization_id and user_id = v_user) then
    raise exception 'Vous êtes déjà membre de cette entreprise';
  end if;

  insert into public.profiles (id) values (v_user) on conflict (id) do nothing;
  insert into public.organization_members (organization_id, user_id, role)
  values (inv.organization_id, v_user, inv.role);
  update public.invitations set accepted_at = now() where id = inv.id;

  return jsonb_build_object('organizationId', inv.organization_id, 'role', inv.role);
end $$;

-- NB : en production, le montant de la facture créée ici est le total HT (sans TVA)
-- et la fonction est appelée par signer_devis, qui échoue pour un client sans compte.
create or replace function public.changer_statut_devis(p_devis_id uuid, p_statut text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype; v_montant numeric(12,2); v_client text;
begin
  if p_statut not in ('Brouillon','Envoyé','Accepté','Refusé') then raise exception 'Statut invalide'; end if;

  select * into d from public.devis where id = p_devis_id for update;
  if not found then raise exception 'Devis introuvable'; end if;

  if not public.has_org_role(d.organization_id, array['owner','admin','manager','collaborator']) then
    raise exception 'Accès refusé';
  end if;

  if p_statut = 'Accepté' and d.statut <> 'Accepté'
     and not exists (select 1 from public.factures where devis_id = d.id)
  then
    select coalesce(round(sum((l ->> 'quantite')::numeric * (l ->> 'prixUnitaire')::numeric), 2), 0)
      into v_montant from jsonb_array_elements(d.lignes) as l;

    select coalesce(nullif(trim(c.entreprise), ''), c.nom) into v_client
    from public.clients c where c.id = d.client_id;

    insert into public.factures
      (organization_id, numero, devis_id, devis_numero, client_id, client_nom,
       chantier_id, chantier_nom, date, montant, statut, lignes)
    values
      (d.organization_id, public.next_document_number(d.organization_id, 'FAC'),
       d.id, d.numero, d.client_id, coalesce(v_client, 'Client inconnu'),
       d.chantier_id, coalesce(d.chantier_nom, ''), current_date, v_montant, 'À payer', d.lignes);
  end if;

  update public.devis set statut = p_statut where id = d.id;
end $$;

create or replace function public.signer_devis(p_token text, p_nom text, p_ip text default '')
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype;
begin
  select * into d from public.devis where signature_token = p_token for update;
  if not found then raise exception 'Lien invalide ou devis introuvable'; end if;
  if d.lien_expire_le < now() then raise exception 'Ce lien a expiré. Demandez un nouveau lien à l''entreprise'; end if;
  if d.statut = 'Refusé' then raise exception 'Ce devis a ete refuse et ne peut plus etre signe'; end if;
  if d.signe_le is not null then
    raise exception 'Ce devis a deja ete signe le %', to_char(d.signe_le at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  end if;
  if d.statut not in ('Brouillon', 'Envoyé') then
    raise exception 'Ce devis ne peut plus etre signe (statut : %)', d.statut;
  end if;

  update public.devis
  set signe_le = now(), signature_nom = left(trim(p_nom), 100), signature_ip = left(p_ip, 45), statut = 'Accepté'
  where id = d.id;

  perform public.changer_statut_devis(d.id, 'Accepté');

  return jsonb_build_object('devisId', d.id, 'numero', d.numero, 'signeLe', now());
end $$;

create or replace function public.enregistrer_paiement(
  p_facture_id uuid, p_montant numeric, p_date date, p_mode text default 'Virement', p_reference text default ''
) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare f public.factures%rowtype; v_paye numeric(12,2); v_reste numeric(12,2);
        v_montant numeric(12,2) := round(p_montant, 2); v_id uuid;
begin
  select * into f from public.factures where id = p_facture_id for update;
  if not found then raise exception 'Facture introuvable'; end if;
  if not public.has_org_role(f.organization_id, array['owner','admin','manager','accountant']) then
    raise exception 'Accès refusé';
  end if;
  if v_montant is null or v_montant <= 0 then raise exception 'Le montant doit être supérieur à zéro'; end if;
  if p_date is null then raise exception 'La date de paiement est obligatoire'; end if;

  select coalesce(sum(montant), 0) into v_paye from public.paiements where facture_id = f.id;
  v_reste := f.montant - v_paye;
  if v_reste <= 0.001 then raise exception 'Cette facture est déjà intégralement réglée'; end if;
  if v_montant > v_reste + 0.001 then raise exception 'Le montant dépasse le solde restant (% €)', v_reste; end if;

  insert into public.paiements (organization_id, facture_id, montant, date, mode, reference, created_by)
  values (f.organization_id, f.id, v_montant, p_date, p_mode, left(coalesce(p_reference, ''), 200), auth.uid())
  returning id into v_id;

  if v_paye + v_montant >= f.montant - 0.001 then
    update public.factures set statut = 'Payée' where id = f.id;
  end if;
  return v_id;
end $$;

create or replace function public.creer_acompte(
  p_facture_id uuid, p_type text, p_description text, p_montant_ht numeric, p_taux_tva numeric,
  p_pourcentage numeric default null, p_date date default current_date
) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare f public.factures%rowtype; v_ttc numeric(12,2); v_deja numeric(12,2); v_reste numeric(12,2);
        v_id uuid; v_numero text;
begin
  if p_type not in ('Acompte', 'Situation') then raise exception 'Type invalide (Acompte ou Situation)'; end if;
  if p_montant_ht is null or p_montant_ht < 0 then raise exception 'Le montant HT doit être positif ou nul'; end if;
  if p_taux_tva not in (0, 5.5, 10, 20) then raise exception 'Taux de TVA invalide (0, 5.5, 10 ou 20 %%)'; end if;
  if p_pourcentage is not null and (p_pourcentage < 0 or p_pourcentage > 100) then
    raise exception 'Le pourcentage doit être compris entre 0 et 100';
  end if;

  select * into f from public.factures where id = p_facture_id for update;
  if not found then raise exception 'Facture introuvable'; end if;
  if not public.has_org_role(f.organization_id, array['owner','admin','manager','accountant']) then
    raise exception 'Accès refusé';
  end if;

  v_ttc := round(p_montant_ht * (1 + p_taux_tva / 100), 2);
  select coalesce(sum(montant_ttc), 0) into v_deja from public.acomptes where facture_id = p_facture_id;
  v_reste := f.montant - v_deja;
  if v_ttc > v_reste + 0.01 then raise exception 'Le montant dépasse le solde restant de la facture (% EUR)', v_reste; end if;

  v_numero := public.next_document_number(f.organization_id, 'AC');
  insert into public.acomptes (organization_id, facture_id, numero, type, description,
                               pourcentage, montant_ht, taux_tva, montant_ttc, statut, date)
  values (f.organization_id, p_facture_id, v_numero, p_type, coalesce(left(p_description, 500), ''),
          p_pourcentage, p_montant_ht, p_taux_tva, v_ttc, 'À payer', p_date)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.enregistrer_mouvement_stock(
  p_materiau_id uuid, p_type text, p_quantite numeric, p_date date,
  p_chantier_id uuid default null, p_reference text default '', p_notes text default ''
) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare m public.materiaux%rowtype; v_chantier text := ''; v_nouveau numeric(14,3); v_id uuid;
begin
  if p_type not in ('EntrÃ©e','Sortie','Ajustement') then raise exception 'Type de mouvement invalide'; end if;

  select * into m from public.materiaux where id = p_materiau_id for update;
  if not found then raise exception 'MatÃ©riau introuvable'; end if;
  if not public.has_org_role(m.organization_id, array['owner','admin','manager','collaborator']) then
    raise exception 'AccÃ¨s refusÃ©';
  end if;
  if p_date is null then raise exception 'La date du mouvement est obligatoire'; end if;
  if p_quantite is null or p_quantite <= 0 then
    raise exception 'La quantitÃ© doit Ãªtre supÃ©rieure Ã  zÃ©ro';
  end if;

  if p_chantier_id is not null then
    select nom into v_chantier from public.chantiers
    where id = p_chantier_id and organization_id = m.organization_id;
    if not found then raise exception 'Chantier introuvable'; end if;
  end if;

  if p_type = 'EntrÃ©e' then
    v_nouveau := m.stock_actuel + p_quantite;
  elsif p_type = 'Sortie' then
    if p_quantite > m.stock_actuel then
      raise exception 'Stock insuffisant : % % disponible(s)', m.stock_actuel, m.unite;
    end if;
    v_nouveau := m.stock_actuel - p_quantite;
  else
    v_nouveau := p_quantite;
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

-- ------------------------------------------------------------- triggers ----
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger trg_factures_only_statut before update on public.factures
  for each row execute function public.factures_only_statut_updatable();

do $$
declare t text;
begin
  foreach t in array array['acomptes','chantiers','clients','depenses','devis','factures',
                           'materiaux','organization_settings','organizations','pointages','profiles'] loop
    execute format('create trigger trg_%s_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- --------------------------------------------------------------- RLS -------
do $$
declare t text;
begin
  foreach t in array array['acomptes','activity_logs','avoirs','chantiers','clients','depenses',
    'devis','document_counters','factures','invitations','materiaux','mouvements_stock',
    'organization_members','organization_settings','organizations','paiements','pointages','profiles'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- lecture : tout membre
  foreach t in array array['acomptes','avoirs','chantiers','clients','depenses','devis','factures',
    'materiaux','mouvements_stock','organization_members','organization_settings','paiements','pointages'] loop
    execute format('create policy %I on public.%I for select to authenticated
                    using (is_org_member(organization_id))', t || '_select', t);
  end loop;
end $$;

-- helper local pour les politiques par rôle
create function pg_temp.role_policy(t text, cmd text, roles text[]) returns void language plpgsql as $$
declare r text := format('has_org_role(organization_id, %L::text[])', roles::text);
begin
  if cmd = 'insert' then
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', t||'_insert', t, r);
  elsif cmd = 'update' then
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t||'_update', t, r, r);
  else
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', t||'_delete', t, r);
  end if;
end $$;

select pg_temp.role_policy('acomptes','insert','{owner,admin,manager,accountant}'),
       pg_temp.role_policy('acomptes','update','{owner,admin,manager,accountant}'),
       pg_temp.role_policy('acomptes','delete','{owner,admin,manager}'),
       pg_temp.role_policy('avoirs','insert','{owner,admin,manager,accountant}'),
       pg_temp.role_policy('avoirs','delete','{owner,admin}'),
       pg_temp.role_policy('chantiers','insert','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('chantiers','update','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('chantiers','delete','{owner,admin,manager}'),
       pg_temp.role_policy('clients','insert','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('clients','update','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('clients','delete','{owner,admin,manager}'),
       pg_temp.role_policy('depenses','insert','{owner,admin,manager,accountant,collaborator}'),
       pg_temp.role_policy('depenses','update','{owner,admin,manager,accountant,collaborator}'),
       pg_temp.role_policy('depenses','delete','{owner,admin,manager}'),
       pg_temp.role_policy('devis','insert','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('devis','update','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('devis','delete','{owner,admin,manager}'),
       pg_temp.role_policy('factures','update','{owner,admin,manager,accountant}'),
       pg_temp.role_policy('materiaux','insert','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('materiaux','update','{owner,admin,manager,collaborator}'),
       pg_temp.role_policy('materiaux','delete','{owner,admin,manager}'),
       pg_temp.role_policy('organization_settings','insert','{owner,admin}'),
       pg_temp.role_policy('organization_settings','update','{owner,admin}'),
       pg_temp.role_policy('organization_settings','delete','{owner,admin}');

create policy invitations_select on public.invitations for select to authenticated
  using (has_org_role(organization_id, array['owner','admin']));

create policy org_select on public.organizations for select to authenticated using (is_org_member(id));
create policy org_update on public.organizations for update to authenticated
  using (has_org_role(id, array['owner','admin'])) with check (has_org_role(id, array['owner','admin']));

create policy pointages_insert on public.pointages for insert to authenticated
  with check (is_org_member(organization_id)
              and (user_id = auth.uid() or has_org_role(organization_id, array['owner','admin','manager'])));
create policy pointages_update on public.pointages for update to authenticated
  using (user_id = auth.uid() or has_org_role(organization_id, array['owner','admin','manager']))
  with check (user_id = auth.uid() or has_org_role(organization_id, array['owner','admin','manager']));
create policy pointages_delete on public.pointages for delete to authenticated
  using (user_id = auth.uid() or has_org_role(organization_id, array['owner','admin','manager']));

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from organization_members me join organization_members other
      on other.organization_id = me.organization_id
    where me.user_id = auth.uid() and other.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "membres peuvent lire" on public.activity_logs for select to public
  using (organization_id in (select organization_id from organization_members where user_id = auth.uid()));
create policy "membres peuvent insérer" on public.activity_logs for insert to public
  with check (organization_id in (select organization_id from organization_members where user_id = auth.uid()));
