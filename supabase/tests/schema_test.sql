-- Tests de bout en bout des migrations : numérotation, totaux, signature publique,
-- paiements, stocks, invitations, isolation entre entreprises, protection de l'abonnement.
-- Échoue (code ≠ 0) à la première assertion fausse.
\set ON_ERROR_STOP on
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
\set C '33333333-3333-3333-3333-333333333333'

-- ---- Outils de test ---------------------------------------------------------
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.eq(p_actual anyelement, p_expected anyelement, p_msg text) returns void
language plpgsql as $$
begin
  if p_actual is distinct from p_expected then
    raise exception 'ÉCHEC : % — obtenu %, attendu %', p_msg, p_actual, p_expected;
  end if;
  raise notice 'ok : %', p_msg;
end $$;

create function tests.raises(p_sql text, p_fragment text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_fragment || '%' then
      raise notice 'ok : refus attendu (%)', p_fragment;
      return;
    end if;
    raise exception 'ÉCHEC : erreur inattendue (attendu « % ») : %', p_fragment, sqlerrm;
  end;
  raise exception 'ÉCHEC : aucune erreur levée (attendu « % ») pour : %', p_fragment, p_sql;
end $$;

create function tests.login(p_uid uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
  set role authenticated;
end $$;

create function tests.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  set role anon;
end $$;

\o /dev/null
-- ---- Utilisateurs -----------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (:'A', 'owner@x.fr', '{"full_name":"Awa Owner"}'),
  (:'B', 'bob@x.fr',   '{"full_name":"Bob Collab"}'),
  (:'C', 'carl@x.fr',  '{"full_name":"Carl Autre"}');

select tests.eq((select count(*) from public.profiles), 3::bigint, 'un profil est créé automatiquement par utilisateur');

-- ---- Entreprise A -----------------------------------------------------------
select tests.login(:'A', 'owner@x.fr');
select public.create_organization('Maçonnerie Awa', 'construction') as org \gset

select tests.eq((select role from public.organization_members where organization_id = :'org' and user_id = :'A'),
                'owner', 'le créateur devient owner');
select tests.eq((select nom from public.organization_settings where organization_id = :'org'),
                'Maçonnerie Awa', 'les réglages sont créés avec le nom');
select tests.eq((select essai_termine_le > now() from public.organizations where id = :'org'),
                true, 'un essai est ouvert à la création');

insert into public.clients (organization_id, nom, entreprise) values (:'org', 'Dupont', 'SARL Dupont')
  returning id as cli \gset

-- Numérotation
select tests.eq(public.next_document_number(:'org', 'DEV'), 'DEV-0001', 'premier devis = DEV-0001');
select tests.eq(public.next_document_number(:'org', 'DEV'), 'DEV-0002', 'numérotation continue');
select tests.eq(public.next_document_number(:'org', 'FAC'), 'FAC-0001', 'compteur indépendant par type');
select tests.raises(format('select public.next_document_number(%L, %L)', :'org', 'XXX'), 'invalide');

-- Devis : total TTC calculé par la base
insert into public.devis (organization_id, numero, client_id, lignes)
values (:'org', 'DEV-0001', :'cli',
  '[{"designation":"Mur","quantite":10,"prixUnitaire":100,"tauxTVA":20},
    {"designation":"Enduit","quantite":2,"prixUnitaire":50,"tauxTVA":10}]')
returning id as dev, signature_token as tok \gset
select tests.eq((select montant from public.devis where id = :'dev'), 1310.00::numeric, 'devis : TTC = 1200 + 110');
select tests.eq((select statut from public.devis where id = :'dev'), 'Brouillon', 'devis : statut initial');
select tests.raises(format($q$insert into public.devis (organization_id, numero, client_id, lignes) values (%L,'DEV-0001',%L,'[]')$q$, :'org', :'cli'),
                    'duplicate key');

select public.changer_statut_devis(:'dev', 'Envoyé');

-- ---- Signature publique (sans compte) ----------------------------------------
select tests.anon();
select tests.raises('select * from public.devis', 'permission denied');
select tests.eq(public.get_devis_public(:'tok') ->> 'numero', 'DEV-0001', 'anon : lecture du devis via son jeton');
select tests.eq(public.get_devis_public('mauvais-jeton'), null::jsonb, 'anon : jeton inconnu = rien');
select tests.raises(format('select public.signer_devis(%L, %L)', :'tok', 'X'), 'nom complet');
select public.signer_devis(:'tok', 'Jean Dupont', '1.2.3.4');
select tests.raises(format('select public.signer_devis(%L, %L)', :'tok', 'Jean Dupont'), 'déjà été signé');

select tests.login(:'A', 'owner@x.fr');
select tests.eq((select statut from public.devis where id = :'dev'), 'Accepté', 'devis signé = Accepté');
select tests.eq((select signature_nom from public.devis where id = :'dev'), 'Jean Dupont', 'nom du signataire conservé');
select tests.raises(format('select public.changer_statut_devis(%L, %L)', :'dev', 'Faux'), 'invalide');

-- ---- Facture, paiements -------------------------------------------------------
insert into public.factures (organization_id, numero, devis_id, client_id, lignes)
select organization_id, 'FAC-0001', id, client_id, lignes from public.devis where id = :'dev'
returning id as fac \gset
select tests.eq((select montant from public.factures where id = :'fac'), 1310.00::numeric, 'facture : TTC recalculé');
select tests.eq((select client_nom from public.factures where id = :'fac'), 'SARL Dupont', 'facture : nom client copié');
select tests.eq((select devis_numero from public.factures where id = :'fac'), 'DEV-0001', 'facture : numéro de devis copié');
select tests.eq((select date_echeance from public.factures where id = :'fac'), current_date + 30, 'facture : échéance = +30 jours');

select public.enregistrer_paiement(:'fac', 500, current_date, 'Virement', 'acompte');
select tests.eq((select statut from public.factures where id = :'fac'), 'À payer', 'paiement partiel : reste « À payer »');
select tests.raises(format('select public.enregistrer_paiement(%L, 900, current_date, %L)', :'fac', 'Virement'), 'dépasse');
select tests.raises(format('select public.enregistrer_paiement(%L, 0, current_date, %L)', :'fac', 'Virement'), 'supérieur à zéro');
select public.enregistrer_paiement(:'fac', 810, current_date, 'Chèque', 'solde');
select tests.eq((select statut from public.factures where id = :'fac'), 'Payée', 'solde réglé : « Payée »');
select tests.raises(format('insert into public.paiements (organization_id, facture_id, montant) values (%L, %L, 1)', :'org', :'fac'),
                    'row-level security');
delete from public.factures where id = :'fac';   -- aucune politique de suppression : 0 ligne touchée, sans erreur
select tests.eq((select count(*) from public.factures), 1::bigint, 'une facture ne peut pas être supprimée');

-- ---- Stocks -------------------------------------------------------------------
insert into public.materiaux (organization_id, reference, nom) values (:'org', 'CIM-1', 'Ciment') returning id as mat \gset
select public.enregistrer_mouvement_stock(:'mat', 'Entrée', 50, current_date);
select public.enregistrer_mouvement_stock(:'mat', 'Sortie', 20, current_date);
select tests.eq((select stock_actuel from public.materiaux where id = :'mat'), 30::numeric, 'stock : 50 − 20 = 30');
select tests.raises(format('select public.enregistrer_mouvement_stock(%L, %L, 999, current_date)', :'mat', 'Sortie'), 'insuffisant');
select public.enregistrer_mouvement_stock(:'mat', 'Ajustement', 12, current_date);
select tests.eq((select stock_actuel from public.materiaux where id = :'mat'), 12::numeric, 'stock : ajustement = nouvelle valeur');
select tests.eq((select count(*) from public.mouvements_stock), 3::bigint, 'stock : 3 mouvements historisés');

-- ---- Pointage + portail client -------------------------------------------------
insert into public.chantiers (organization_id, client_id, nom) values (:'org', :'cli', 'Villa Dupont')
  returning id as ch, token_client as ctok \gset
insert into public.pointages (organization_id, chantier_id, user_id, date, heures)
values (:'org', :'ch', :'A', current_date, 7.5);
select tests.eq((select user_nom from public.pointages), 'Awa Owner', 'pointage : nom du salarié copié');
select tests.eq((select chantier_nom from public.pointages), 'Villa Dupont', 'pointage : nom du chantier copié');
select tests.raises(format($q$insert into public.pointages (organization_id, chantier_id, date, heures) values (%L,%L,current_date,25)$q$, :'org', :'ch'), 'check');

select tests.anon();
select tests.eq(public.get_chantier_public(:'ctok'), null::jsonb, 'portail : rien tant que le partage est désactivé');
select tests.login(:'A', 'owner@x.fr');
update public.chantiers set partage_client = true where id = :'ch';
select tests.anon();
select tests.eq(public.get_chantier_public(:'ctok') ->> 'nom', 'Villa Dupont', 'portail : visible une fois partagé');
select tests.eq(jsonb_array_length(public.get_chantier_public(:'ctok') -> 'pointages'), 1, 'portail : heures visibles');
select tests.eq(jsonb_array_length(public.get_chantier_public(:'ctok') -> 'factures'), 0, 'portail : factures masquées par défaut');

-- ---- Équipe -----------------------------------------------------------------------
select tests.login(:'A', 'owner@x.fr');
select public.inviter_membre(:'org', 'bob@x.fr', 'collaborateur');
select tests.eq((select role from public.invitations where email = 'bob@x.fr'), 'collaborator', '« collaborateur » est converti en « collaborator »');
select tests.raises(format('select public.inviter_membre(%L, %L, %L)', :'org', 'z@x.fr', 'owner'), 'Rôle invalide');
select tests.raises(format('select public.inviter_membre(%L, %L, %L)', :'org', 'pas-un-mail', 'admin'), 'invalide');
select token as itok from public.invitations where email = 'bob@x.fr' \gset

select tests.login(:'C', 'carl@x.fr');
select tests.raises(format('select public.accepter_invitation(%L)', :'itok'), 'autre adresse');
select tests.eq((select count(*) from public.devis), 0::bigint, 'isolation : un étranger ne voit aucun devis');
select tests.eq((select count(*) from public.clients), 0::bigint, 'isolation : un étranger ne voit aucun client');
select tests.raises(format($q$insert into public.clients (organization_id, nom) values (%L, 'intrus')$q$, :'org'), 'row-level security');

select tests.login(:'B', 'bob@x.fr');
select public.accepter_invitation(:'itok');
select tests.raises(format('select public.accepter_invitation(%L)', :'itok'), 'déjà été utilisée');
select tests.eq((select count(*) from public.devis), 1::bigint, 'le nouveau membre voit les devis');
select tests.eq((select full_name from public.organization_members where user_id = :'B'), 'Bob Collab', 'nom du membre copié depuis le profil');

-- Un collaborateur ne peut ni inviter, ni toucher à l'abonnement, ni aux réglages
select tests.raises(format('select public.inviter_membre(%L, %L, %L)', :'org', 'z@x.fr', 'admin'), 'propriétaire ou un administrateur');
select tests.raises('update public.organizations set plan = ''business''', 'permission denied');
update public.organization_settings set nom = 'Piraté';   -- aucune politique pour un collaborateur : 0 ligne touchée
select tests.eq((select nom from public.organization_settings), 'Maçonnerie Awa', 'réglages inchangés par un collaborateur');
select tests.raises(format('select public.enregistrer_paiement(%L, 1, current_date, %L)', :'fac', 'Virement'), 'accès refusé');

-- ---- Contrôle du schéma (page /diagnostic) -----------------------------------------------
select tests.login(:'B', 'bob@x.fr');
select tests.raises('select public.diagnostic_schema()', 'réservé');
select tests.anon();
select tests.raises('select public.diagnostic_schema()', 'permission denied');
select tests.login(:'A', 'owner@x.fr');
select tests.eq(public.diagnostic_schema() -> 'tables_manquantes', '[]'::jsonb, 'diagnostic : aucune table manquante');
select tests.eq(public.diagnostic_schema() -> 'tables_sans_rls', '[]'::jsonb, 'diagnostic : RLS actif sur toutes les tables');
select tests.eq(public.diagnostic_schema() -> 'fonctions_manquantes', '[]'::jsonb, 'diagnostic : aucune fonction manquante');

-- Garde-fou indépendant de la fonction : aucune table du schéma public sans RLS.
reset role;
select tests.eq((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
                0::bigint, 'garde-fou : toutes les tables ont RLS');
-- ...et le diagnostic détecte bien un RLS désactivé.
alter table public.avoirs disable row level security;
select tests.login(:'A', 'owner@x.fr');
select tests.eq(public.diagnostic_schema() -> 'tables_sans_rls', '["avoirs"]'::jsonb, 'diagnostic : détecte un RLS désactivé');
reset role;
alter table public.avoirs enable row level security;

-- ---- Suppression de compte -------------------------------------------------------------
select tests.login(:'A', 'owner@x.fr');
select tests.raises('select public.supprimer_mon_compte()', 'autres membres');
select tests.login(:'B', 'bob@x.fr');
select public.supprimer_mon_compte();
select tests.eq((select count(*) from public.organization_members where user_id = :'B'), 0::bigint, 'collaborateur : adhésion supprimée');
select tests.login(:'A', 'owner@x.fr');
select public.supprimer_mon_compte();
reset role;
select tests.eq((select count(*) from public.organizations), 0::bigint, 'propriétaire seul : entreprise et données supprimées');
select tests.eq((select count(*) from public.factures), 0::bigint, 'suppression en cascade des factures');

\echo
\echo === Tous les tests SQL ont réussi ===
