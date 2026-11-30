-- =============================================================================
-- ChantierFlow — Row Level Security et droits
-- Principe : chaque ligne appartient à une entreprise (organization_id) et seuls
-- ses membres y accèdent. Les rôles fins sont aussi vérifiés dans les routes API ;
-- ici on pose un second verrou côté base.
-- Rôles : owner · admin · manager · accountant · collaborator
-- =============================================================================

-- Rien n'est exposé à `anon` par défaut.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Activer RLS partout.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','organizations','organization_members','invitations','organization_settings',
    'clients','chantiers','document_counters','devis','factures','avoirs','paiements',
    'depenses','pointages','materiaux','mouvements_stock','activity_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Lecture : tout membre de l'entreprise lit les données de son entreprise.
do $$
declare t text;
begin
  foreach t in array array[
    'organization_settings','clients','chantiers','devis','factures','avoirs','paiements',
    'depenses','pointages','materiaux','mouvements_stock','activity_logs','organization_members'
  ] loop
    execute format(
      'create policy "membres : lecture" on public.%I for select to authenticated
         using (public.is_org_member(organization_id))', t);
  end loop;
end $$;

-- ---- profiles : chacun gère son propre profil ----
create policy "profil : lecture" on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "profil : modification" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---- organizations : lecture membres ; modification limitée (voir GRANT plus bas) ----
create policy "entreprise : lecture" on public.organizations for select to authenticated
  using (public.is_org_member(id));
create policy "entreprise : modification" on public.organizations for update to authenticated
  using (public.org_has_role(id, array['owner','admin']))
  with check (public.org_has_role(id, array['owner','admin']));

-- ---- organization_members : création via RPC uniquement ----
create policy "équipe : changer un rôle" on public.organization_members for update to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']) and role <> 'owner')
  with check (role <> 'owner');
create policy "équipe : retirer un membre" on public.organization_members for delete to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']) and role <> 'owner');

-- ---- invitations : visibles par owner/admin, créées via inviter_membre() ----
create policy "invitations : lecture" on public.invitations for select to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']));
create policy "invitations : suppression" on public.invitations for delete to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']));

-- ---- organization_settings ----
create policy "réglages : création" on public.organization_settings for insert to authenticated
  with check (public.org_has_role(organization_id, array['owner','admin']));
create policy "réglages : modification" on public.organization_settings for update to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']))
  with check (public.org_has_role(organization_id, array['owner','admin']));
create policy "réglages : suppression" on public.organization_settings for delete to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']));

-- ---- Données opérationnelles : tout membre écrit, suppression réservée à la direction ----
do $$
declare t text;
begin
  foreach t in array array['clients','chantiers','depenses','materiaux'] loop
    execute format(
      'create policy "membres : création" on public.%I for insert to authenticated
         with check (public.is_org_member(organization_id))', t);
    execute format(
      'create policy "membres : modification" on public.%I for update to authenticated
         using (public.is_org_member(organization_id))
         with check (public.is_org_member(organization_id))', t);
    execute format(
      'create policy "direction : suppression" on public.%I for delete to authenticated
         using (public.org_has_role(organization_id, array[''owner'',''admin'',''manager'']))', t);
  end loop;
end $$;

-- ---- Devis ----
create policy "devis : création" on public.devis for insert to authenticated
  with check (public.org_has_role(organization_id, array['owner','admin','manager','collaborator']));
create policy "devis : modification" on public.devis for update to authenticated
  using (public.org_has_role(organization_id, array['owner','admin','manager','collaborator']))
  with check (public.org_has_role(organization_id, array['owner','admin','manager','collaborator']));
create policy "devis : suppression" on public.devis for delete to authenticated
  using (public.org_has_role(organization_id, array['owner','admin','manager']));

-- ---- Factures (jamais supprimables : obligation de conservation) ----
create policy "factures : création" on public.factures for insert to authenticated
  with check (public.org_has_role(organization_id, array['owner','admin','manager','collaborator']));
create policy "factures : modification" on public.factures for update to authenticated
  using (public.org_has_role(organization_id, array['owner','admin','manager','accountant']))
  with check (public.org_has_role(organization_id, array['owner','admin','manager','accountant']));

-- ---- Avoirs ----
create policy "avoirs : création" on public.avoirs for insert to authenticated
  with check (public.org_has_role(organization_id, array['owner','admin','manager','accountant']));
create policy "avoirs : suppression" on public.avoirs for delete to authenticated
  using (public.org_has_role(organization_id, array['owner','admin']));

-- ---- Paiements, mouvements de stock : écriture via RPC uniquement ----
-- (pas de politique d'écriture ⇒ refusé en direct)

-- ---- Pointages : chacun saisit les siens, la direction gère ceux de l'équipe ----
create policy "pointages : création" on public.pointages for insert to authenticated
  with check (
    public.org_has_role(organization_id, array['owner','admin','manager'])
    or (user_id = auth.uid() and public.is_org_member(organization_id))
  );
create policy "pointages : modification" on public.pointages for update to authenticated
  using (
    public.org_has_role(organization_id, array['owner','admin','manager'])
    or (user_id = auth.uid() and public.is_org_member(organization_id))
  )
  with check (
    public.org_has_role(organization_id, array['owner','admin','manager'])
    or (user_id = auth.uid() and public.is_org_member(organization_id))
  );
create policy "pointages : suppression" on public.pointages for delete to authenticated
  using (
    public.org_has_role(organization_id, array['owner','admin','manager'])
    or (user_id = auth.uid() and public.is_org_member(organization_id))
  );

-- ---- Journal d'activité ----
create policy "journal : écriture" on public.activity_logs for insert to authenticated
  with check (public.is_org_member(organization_id) and user_id = auth.uid());

-- document_counters : aucune politique ⇒ accessible uniquement via next_document_number().

-- =============================================================================
-- Droits par colonne / par table
-- =============================================================================

-- L'abonnement (plan, statut, Stripe…) ne doit JAMAIS être modifiable par un
-- utilisateur : seul le webhook Stripe (clé service_role) l'écrit.
revoke insert, update, delete on public.organizations from authenticated;
grant update (name, sector, stripe_customer_id) on public.organizations to authenticated;
-- ⚠ stripe_customer_id est écrit par /api/stripe/checkout avec le client utilisateur.
--   Idéalement, passer cette écriture côté serveur avec la clé service_role puis
--   retirer stripe_customer_id de la liste ci-dessus.

-- Membres et invitations : création uniquement via les fonctions SQL.
revoke insert on public.organization_members from authenticated;
revoke insert on public.invitations from authenticated;
revoke update on public.organization_members from authenticated;
grant update (role) on public.organization_members to authenticated;

-- =============================================================================
-- Droits d'exécution des fonctions
-- =============================================================================
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.is_org_member(uuid),
  public.org_has_role(uuid, text[]),
  public.total_ttc_lignes(jsonb),
  public.next_document_number(uuid, text),
  public.create_organization(text, text),
  public.inviter_membre(uuid, text, text),
  public.accepter_invitation(text),
  public.supprimer_mon_compte(),
  public.changer_statut_devis(uuid, text),
  public.enregistrer_paiement(uuid, numeric, date, text, text),
  public.enregistrer_mouvement_stock(uuid, text, numeric, date, uuid, text, text)
to authenticated;

-- La signature d'un devis se fait sans compte (lien envoyé au client).
grant execute on function public.signer_devis(text, text, text) to anon, authenticated;
