-- =============================================================================
-- ChantierFlow — contrôle de la base pour la page /diagnostic
--
-- Remplace l'ancien « test RLS » de la page, qui lisait simplement /api/clients :
-- ce test réussit aussi quand RLS est DÉSACTIVÉ, il ne prouvait donc rien.
-- Cette fonction lit le catalogue PostgreSQL pour vérifier la réalité : tables
-- présentes, RLS actif, fonctions SQL présentes. Elle ne renvoie aucune donnée
-- métier, seulement des noms d'objets, et uniquement aux propriétaires et
-- administrateurs.
-- =============================================================================

create or replace function public.diagnostic_schema()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare
  v_tables    text[] := array[
    'profiles','organizations','organization_members','invitations','organization_settings',
    'clients','chantiers','document_counters','devis','factures','avoirs','paiements',
    'depenses','pointages','materiaux','mouvements_stock','activity_logs'];
  v_fonctions text[] := array[
    'is_org_member','org_has_role','total_ttc_lignes','next_document_number',
    'create_organization','inviter_membre','accepter_invitation','supprimer_mon_compte',
    'changer_statut_devis','signer_devis','enregistrer_paiement','enregistrer_mouvement_stock',
    'get_devis_public','get_chantier_public'];
begin
  if not exists (
    select 1 from public.organization_members
    where user_id = auth.uid() and role in ('owner', 'admin')
  ) then
    raise exception 'Accès réservé aux propriétaires et aux administrateurs.';
  end if;

  return jsonb_build_object(
    'tables_manquantes', coalesce((
      select jsonb_agg(t order by t) from unnest(v_tables) t
      where not exists (
        select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = t and c.relkind = 'r')
    ), '[]'::jsonb),
    'tables_sans_rls', coalesce((
      select jsonb_agg(c.relname order by c.relname)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
    ), '[]'::jsonb),
    'fonctions_manquantes', coalesce((
      select jsonb_agg(f order by f) from unnest(v_fonctions) f
      where not exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = f)
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.diagnostic_schema() from public, anon;
grant execute on function public.diagnostic_schema() to authenticated;
