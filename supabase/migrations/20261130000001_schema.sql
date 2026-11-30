-- =============================================================================
-- ChantierFlow — schéma initial (tables, contraintes, index)
--
-- ATTENTION : ce schéma a été RECONSTITUÉ à partir du code de l'application
-- (requêtes .from(), .rpc(), colonnes lues/écrites), pas exporté depuis la base
-- de production. Avant de l'appliquer sur une base qui existe déjà, compare-le
-- avec la réalité :  supabase db pull   puis   supabase db diff
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Profils (1 ligne par utilisateur Supabase Auth)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Entreprises (tenants) et abonnement Stripe
-- -----------------------------------------------------------------------------
create table public.organizations (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null check (char_length(name) between 2 and 150),
  sector                  text not null default 'general'
    check (sector in ('general','construction','services','commerce','maintenance','technology','other')),
  plan                    text not null default 'gratuit'
    check (plan in ('gratuit','pro','business')),
  plan_statut             text not null default 'actif'
    check (plan_statut in ('actif','en_retard','annulé')),
  plan_expire_le          timestamptz,
  essai_termine_le        timestamptz,
  stripe_customer_id      text unique,
  stripe_subscription_id  text,
  created_by              uuid references auth.users (id) on delete set null,
  created_at              timestamptz not null default now()
);

create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  role             text not null default 'collaborator'
    check (role in ('owner','admin','manager','accountant','collaborator')),
  full_name        text,
  created_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

create table public.invitations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  email            text not null,
  role             text not null
    check (role in ('admin','manager','accountant','collaborator')),
  token            text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  invited_by       uuid references auth.users (id) on delete set null,
  expires_at       timestamptz not null default now() + interval '7 days',
  accepted_at      timestamptz,
  created_at       timestamptz not null default now()
);
create index invitations_org_idx on public.invitations (organization_id);

-- Réglages de l'entreprise (une seule ligne par entreprise ; colonnes = lib/api/parametres.ts)
create table public.organization_settings (
  organization_id         uuid primary key references public.organizations (id) on delete cascade,
  nom                     text,
  responsable             text,
  adresse                 text,
  code_postal             text,
  ville                   text,
  pays                    text,
  telephone               text,
  email                   text,
  site_web                text,
  identifiant_legal       text,
  numero_tva              text,
  devise                  text not null default 'EUR'
    check (devise in ('EUR','XOF','XAF','USD','GBP','MAD','DZD')),
  format_date             text,
  couleur                 text not null default '#0F172A' check (couleur ~ '^#[0-9A-Fa-f]{6}$'),
  banque                  text,
  iban                    text,
  bic                     text,
  delai_paiement          integer not null default 30 check (delai_paiement between 0 and 365),
  conditions_paiement     text,
  mentions_legales        text,
  assurance_nom           text,
  assurance_numero        text,
  assurance_assureur      text,
  forme_juridique         text,
  capital_social          text,
  rcs_ville               text,
  rcs_numero              text,
  taux_penalites          text,
  indemnite_recouvrement  text,
  mention_autoliquidation text
);

-- -----------------------------------------------------------------------------
-- Clients et chantiers
-- -----------------------------------------------------------------------------
create table public.clients (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  nom              text not null,
  entreprise       text,
  email            text,
  telephone        text,
  adresse          text,
  created_at       timestamptz not null default now()
);
create index clients_org_idx on public.clients (organization_id);

create table public.chantiers (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  client_id           uuid references public.clients (id) on delete set null,
  nom                 text not null check (char_length(nom) between 2 and 200),
  adresse             text,
  date_debut          date,
  date_fin            date,
  budget              numeric(14,2) not null default 0 check (budget >= 0),
  avancement          integer not null default 0 check (avancement between 0 and 100),
  statut              text not null default 'A planifier'
    check (statut in ('A planifier','En cours','En pause','Terminer','Annuler')),
  description         text,
  -- Portail client : lien public /client/chantier?token=...
  token_client        text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  partage_client      boolean not null default false,
  partage_avancement  boolean not null default true,
  partage_factures    boolean not null default false,
  created_at          timestamptz not null default now(),
  check (date_fin is null or date_debut is null or date_fin >= date_debut)
);
create index chantiers_org_idx on public.chantiers (organization_id);
create index chantiers_client_idx on public.chantiers (client_id);

-- -----------------------------------------------------------------------------
-- Numérotation des documents (DEV-0001, FAC-0001, AV-0001)
-- -----------------------------------------------------------------------------
create table public.document_counters (
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  kind             text not null check (kind in ('DEV','FAC','AV')),
  last_value       integer not null default 0,
  primary key (organization_id, kind)
);

-- -----------------------------------------------------------------------------
-- Devis, factures, avoirs, paiements
-- `lignes` = tableau JSON : [{ id, designation, quantite, prixUnitaire, tauxTVA }]
-- -----------------------------------------------------------------------------
create table public.devis (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  numero            text not null,
  client_id         uuid not null references public.clients (id),
  chantier_id       uuid references public.chantiers (id) on delete set null,
  chantier_nom      text not null default '',
  date              date not null default current_date,
  statut            text not null default 'Brouillon'
    check (statut in ('Brouillon','Envoyé','Accepté','Refusé','Facturé')),
  lignes            jsonb not null default '[]'::jsonb,
  montant           numeric(14,2) not null default 0,   -- TTC, maintenu par trigger
  notes             text not null default '',
  -- Signature en ligne
  signature_token   text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  lien_expire_le    timestamptz default now() + interval '30 days',
  signature_nom     text,
  signe_le          timestamptz,
  signature_ip      text,
  created_at        timestamptz not null default now(),
  unique (organization_id, numero)
);
create index devis_org_idx on public.devis (organization_id, created_at desc);
create index devis_client_idx on public.devis (client_id);

create table public.factures (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  numero              text not null,
  devis_id            uuid references public.devis (id) on delete set null,
  devis_numero        text not null default '',
  client_id           uuid not null references public.clients (id),
  client_nom          text not null default '',
  chantier_id         uuid references public.chantiers (id) on delete set null,
  chantier_nom        text not null default '',
  date                date not null default current_date,
  date_echeance       date,
  montant             numeric(14,2) not null default 0,   -- TTC, maintenu par trigger
  statut              text not null default 'À payer'
    check (statut in ('À payer','Payée','En retard')),
  lignes              jsonb not null default '[]'::jsonb,
  notes               text not null default '',
  relance_envoyee_le  date,
  created_at          timestamptz not null default now(),
  unique (organization_id, numero)
);
create index factures_org_idx on public.factures (organization_id, created_at desc);
create index factures_chantier_idx on public.factures (chantier_id);
create index factures_client_idx on public.factures (client_id);

create table public.avoirs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  numero           text not null,
  facture_id       uuid not null references public.factures (id),
  client_id        uuid references public.clients (id),
  client_nom       text not null default '',
  date             date not null default current_date,
  montant          numeric(14,2) not null check (montant > 0),
  motif            text not null,
  lignes           jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  unique (organization_id, numero)
);
create index avoirs_org_idx on public.avoirs (organization_id);
create index avoirs_facture_idx on public.avoirs (facture_id);

create table public.paiements (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  facture_id       uuid not null references public.factures (id) on delete cascade,
  montant          numeric(14,2) not null check (montant > 0),
  date             date not null default current_date,
  mode             text not null default 'Virement'
    check (mode in ('Virement','Espèces','Chèque','Carte bancaire','Autre')),
  reference        text not null default '',
  created_at       timestamptz not null default now()
);
create index paiements_org_idx on public.paiements (organization_id, date desc);
create index paiements_facture_idx on public.paiements (facture_id);

-- -----------------------------------------------------------------------------
-- Dépenses, pointages, stocks
-- -----------------------------------------------------------------------------
create table public.depenses (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  chantier_id      uuid not null references public.chantiers (id),
  description      text not null,
  categorie        text not null default 'Autre'
    check (categorie in ('Matériaux','Main-d''oeuvre','Transport','Location de matériel','Sous-traitance','Autre')),
  fournisseur      text not null default '',
  montant          numeric(14,2) not null,              -- = montant_ttc (compatibilité)
  montant_ht       numeric(14,2),
  taux_tva         numeric(4,1) not null default 20 check (taux_tva in (0, 5.5, 10, 20)),
  montant_tva      numeric(14,2),
  montant_ttc      numeric(14,2),
  date             date not null,
  reference        text not null default '',
  created_at       timestamptz not null default now()
);
create index depenses_org_idx on public.depenses (organization_id, date desc);
create index depenses_chantier_idx on public.depenses (chantier_id);

create table public.pointages (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  chantier_id      uuid not null references public.chantiers (id) on delete cascade,
  user_id          uuid references auth.users (id) on delete set null,
  user_nom         text not null default '',            -- copie dénormalisée (exports, portail client)
  chantier_nom     text not null default '',            -- copie dénormalisée (export Excel)
  date             date not null,
  heures           numeric(5,2) not null check (heures > 0 and heures <= 24),
  taux_horaire     numeric(10,2) not null default 0 check (taux_horaire >= 0),
  description      text not null default '',
  created_at       timestamptz not null default now()
);
create index pointages_org_idx on public.pointages (organization_id, date desc);
create index pointages_chantier_idx on public.pointages (chantier_id);
create index pointages_user_idx on public.pointages (user_id);

create table public.materiaux (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  reference        text not null,
  nom              text not null,
  categorie        text not null default 'Autre'
    check (categorie in ('Matériaux','Électricité','Plomberie','Peinture','Outillage','Équipement','Autre')),
  unite            text not null default 'unité'
    check (unite in ('unité','kg','tonne','m','m²','m³','litre','sac')),
  fournisseur      text not null default '',
  prix_unitaire    numeric(14,2) not null default 0 check (prix_unitaire >= 0),
  stock_actuel     numeric(14,3) not null default 0,
  seuil_alerte     numeric(14,3) not null default 0 check (seuil_alerte >= 0),
  created_at       timestamptz not null default now(),
  unique (organization_id, reference)
);
create index materiaux_org_idx on public.materiaux (organization_id);

create table public.mouvements_stock (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  materiau_id      uuid references public.materiaux (id) on delete set null,
  materiau_nom     text not null,
  type             text not null check (type in ('Entrée','Sortie','Ajustement')),
  quantite         numeric(14,3) not null check (quantite >= 0),
  date             date not null default current_date,
  chantier_id      uuid references public.chantiers (id) on delete set null,
  chantier_nom     text not null default '',
  reference        text not null default '',
  notes            text not null default '',
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index mouvements_stock_org_idx on public.mouvements_stock (organization_id, date desc);
create index mouvements_stock_materiau_idx on public.mouvements_stock (materiau_id);

-- -----------------------------------------------------------------------------
-- Journal d'activité
-- -----------------------------------------------------------------------------
create table public.activity_logs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid references auth.users (id) on delete set null,
  user_name        text,
  action           text not null,
  entity_type      text,
  entity_id        text,
  entity_label     text,
  meta             jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index activity_logs_org_idx on public.activity_logs (organization_id, created_at desc);
