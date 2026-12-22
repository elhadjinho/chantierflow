-- =============================================================================
-- ChantierFlow — Modèles de devis (lignes réutilisables) et bons de commande.
-- =============================================================================
set search_path = public, extensions;

-- ---------------------------------------------------------------- tables ----

-- Un modèle de devis mémorise un jeu de lignes (désignation, quantité, prix,
-- TVA) prêt à être rechargé lors de la création d'un nouveau devis, pour
-- éviter de ressaisir les prestations habituelles de l'entreprise.
create table public.modeles_devis (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  nom              text not null,
  description      text not null default '',
  lignes           jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint modeles_devis_id_org_unique unique (id, organization_id),
  constraint modeles_devis_nom_check check (char_length(trim(both from nom)) between 2 and 150),
  constraint modeles_devis_lignes_check check (jsonb_typeof(lignes) = 'array')
);
create unique index modeles_devis_nom_unique
  on public.modeles_devis (organization_id, lower(trim(both from nom)));
create index idx_modeles_devis_org on public.modeles_devis (organization_id, nom);

-- Un bon de commande suit une commande passée à un fournisseur, rattachée le
-- plus souvent à un chantier. Les lignes ne portent pas de TVA : ce document
-- sert au suivi des commandes, pas à la facturation (la TVA réelle arrive
-- avec la facture du fournisseur, saisie à part dans Dépenses).
create table public.bons_commande (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  numero                 text not null,
  fournisseur            text not null,
  chantier_id            uuid,
  chantier_nom           text not null default '',
  date                   date not null default current_date,
  date_livraison_prevue  date,
  statut                 text not null default 'Brouillon',
  lignes                 jsonb not null default '[]'::jsonb,
  notes                  text not null default '',
  created_by             uuid references auth.users (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint bons_commande_id_org_unique unique (id, organization_id),
  constraint bons_commande_numero_unique unique (organization_id, numero),
  constraint bons_commande_chantier_fkey foreign key (chantier_id, organization_id)
    references public.chantiers (id, organization_id) on delete set null (chantier_id),
  constraint bons_commande_fournisseur_check check (char_length(trim(both from fournisseur)) between 1 and 200),
  constraint bons_commande_lignes_check check (jsonb_typeof(lignes) = 'array'),
  constraint bons_commande_statut_check check (statut in ('Brouillon','Envoyé','Confirmé','Reçu','Annulé')),
  constraint bons_commande_dates_check check (date_livraison_prevue is null or date_livraison_prevue >= date)
);
create index idx_bons_commande_org on public.bons_commande (organization_id, created_at desc);
create index idx_bons_commande_chantier on public.bons_commande (chantier_id);

-- Numérotation des bons de commande via le compteur générique existant.
alter table public.document_counters drop constraint document_counters_kind_check;
alter table public.document_counters
  add constraint document_counters_kind_check check (kind in ('DEV','FAC','AC','AV','BC'));

-- La fonction interne de numérotation valide elle aussi la liste des types :
-- il faut l'étendre pour accepter 'BC' (bon de commande).
create or replace function public._next_document_number(p_org uuid, p_kind text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_year integer := extract(year from now())::integer; v_val integer;
begin
  if p_kind not in ('DEV','FAC','AC','AV','BC') then raise exception 'Type de document invalide'; end if;
  insert into public.document_counters (organization_id, kind, year, last_value)
  values (p_org, p_kind, v_year, 1)
  on conflict (organization_id, kind, year)
  do update set last_value = public.document_counters.last_value + 1
  returning last_value into v_val;
  return p_kind || '-' || v_year || '-' || lpad(v_val::text, 4, '0');
end $$;

-- ------------------------------------------------------------- triggers ----
create trigger trg_modeles_devis_updated_at before update on public.modeles_devis
  for each row execute function public.set_updated_at();
create trigger trg_bons_commande_updated_at before update on public.bons_commande
  for each row execute function public.set_updated_at();

-- --------------------------------------------------------------- RLS -------
alter table public.modeles_devis enable row level security;
alter table public.bons_commande enable row level security;

-- Comme pour toute nouvelle table du schéma public, les privilèges par défaut
-- de Supabase l'ouvrent à `anon` : on le retire explicitement (RLS seul ne
-- suffit pas à masquer l'existence d'un droit d'accès direct).
revoke all on public.modeles_devis, public.bons_commande from anon;

create policy modeles_devis_select on public.modeles_devis for select to authenticated
  using (is_org_member(organization_id));
create policy modeles_devis_insert on public.modeles_devis for insert to authenticated
  with check (has_org_role(organization_id, array['owner','admin','manager','collaborator']));
create policy modeles_devis_update on public.modeles_devis for update to authenticated
  using (has_org_role(organization_id, array['owner','admin','manager','collaborator']))
  with check (has_org_role(organization_id, array['owner','admin','manager','collaborator']));
create policy modeles_devis_delete on public.modeles_devis for delete to authenticated
  using (has_org_role(organization_id, array['owner','admin','manager']));

create policy bons_commande_select on public.bons_commande for select to authenticated
  using (is_org_member(organization_id));
create policy bons_commande_insert on public.bons_commande for insert to authenticated
  with check (has_org_role(organization_id, array['owner','admin','manager','accountant','collaborator']));
create policy bons_commande_update on public.bons_commande for update to authenticated
  using (has_org_role(organization_id, array['owner','admin','manager','accountant','collaborator']))
  with check (has_org_role(organization_id, array['owner','admin','manager','accountant','collaborator']));
create policy bons_commande_delete on public.bons_commande for delete to authenticated
  using (has_org_role(organization_id, array['owner','admin','manager']));

-- ------------------------------------------------------- diagnostic_schema --
-- Étend la liste des tables surveillées par /diagnostic sans toucher au reste
-- de la fonction.
create or replace function public.diagnostic_schema() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_catalog' as $$
declare
  v_tables text[] := array['profiles','organizations','organization_members','invitations',
    'organization_settings','clients','chantiers','document_counters','devis','factures','avoirs',
    'paiements','acomptes','depenses','pointages','materiaux','mouvements_stock','activity_logs',
    'modeles_devis','bons_commande'];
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
