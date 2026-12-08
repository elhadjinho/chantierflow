-- =============================================================================
-- ChantierFlow — Acomptes et situations de travaux
--
-- La table `acomptes` et la fonction `creer_acompte` existaient déjà sans interface.
-- Cette migration ajoute ce qui manque pour les utiliser :
--   1. un lien entre un paiement et l'acompte qu'il règle (paiements.acompte_id) ;
--   2. la fonction `payer_acompte` : encaisser un acompte = enregistrer un paiement
--      sur sa facture (le reste à payer reste exact) ET passer l'acompte à « Payé » ;
--   3. `supprimer_mon_compte` : nouvel ordre de suppression (paiements avant acomptes) ;
--   4. `diagnostic_schema` : les deux fonctions d'acomptes sont désormais contrôlées.
-- Relançable sans erreur : chaque étape ignore ce qui existe déjà.
-- =============================================================================
set search_path = public, extensions;

-- 1. Lien paiement → acompte -------------------------------------------------
alter table public.paiements add column if not exists acompte_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'paiements_acompte_fkey') then
    alter table public.paiements
      add constraint paiements_acompte_fkey foreign key (acompte_id, organization_id)
      references public.acomptes (id, organization_id) on delete restrict;
  end if;
end $$;

-- Un acompte ne se règle qu'une fois.
create unique index if not exists paiements_acompte_unique
  on public.paiements (acompte_id) where acompte_id is not null;

-- 2. Encaisser un acompte ------------------------------------------------------
create or replace function public.payer_acompte(
  p_acompte_id uuid, p_date date, p_mode text default 'Virement', p_reference text default ''
) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare
  a      public.acomptes%rowtype;
  v_paie uuid;
begin
  select * into a from public.acomptes where id = p_acompte_id for update;
  if not found then raise exception 'Acompte introuvable'; end if;

  if not public.has_org_role(a.organization_id, array['owner','admin','manager','accountant']) then
    raise exception 'Accès refusé';
  end if;

  if a.statut = 'Payé' then raise exception 'Cet acompte est déjà réglé'; end if;

  -- Même règles que tout paiement : droits, montant, solde restant de la facture.
  v_paie := public.enregistrer_paiement(a.facture_id, a.montant_ttc, p_date, p_mode, p_reference);

  update public.paiements set acompte_id = a.id where id = v_paie;
  update public.acomptes set statut = 'Payé' where id = a.id;
  return v_paie;
end $$;

-- 3. Suppression de compte : les paiements référencent les acomptes (RESTRICT) -----
create or replace function public.supprimer_mon_compte() returns void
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
    delete from public.paiements where organization_id = r.organization_id;
    delete from public.acomptes where organization_id = r.organization_id;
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

-- 4. Diagnostic : contrôler aussi les fonctions d'acomptes ----------------------------
create or replace function public.diagnostic_schema() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_catalog' as $$
declare
  v_tables text[] := array['profiles','organizations','organization_members','invitations',
    'organization_settings','clients','chantiers','document_counters','devis','factures','avoirs',
    'paiements','acomptes','depenses','pointages','materiaux','mouvements_stock','activity_logs'];
  v_fonctions text[] := array['is_org_member','has_org_role','next_document_number','create_organization',
    'inviter_membre','accepter_invitation','supprimer_mon_compte','changer_statut_devis','signer_devis',
    'enregistrer_paiement','enregistrer_mouvement_stock','get_devis_public','get_chantier_public',
    'creer_acompte','payer_acompte'];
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

-- Droits d'exécution --------------------------------------------------------------------
revoke execute on function public.payer_acompte(uuid, date, text, text) from public, anon;
grant execute on function public.payer_acompte(uuid, date, text, text) to authenticated;
revoke execute on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;
revoke execute on function public.diagnostic_schema() from public, anon;
grant execute on function public.diagnostic_schema() to authenticated;
