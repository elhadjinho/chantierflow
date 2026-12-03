-- État de la PRODUCTION avant la migration d'alignement : on vérifie que les défauts
-- constatés existent bien dans le baseline (il reproduit donc fidèlement la production),
-- et on dépose une ligne mal encodée pour contrôler sa réparation ensuite.
\set ON_ERROR_STOP on
\set A '99999999-9999-9999-9999-999999999991'
\o /dev/null

-- Fixture persistante : lignes à textes mal encodés, réparées par l'alignement.
insert into auth.users (id, email) values (:'A', 'fixture@x.fr');
insert into public.organizations (id, name, created_by)
  values ('99999999-9999-9999-9999-999999999990', 'Fixture SARL', :'A');
insert into public.materiaux (id, organization_id, reference, nom, categorie, unite)
  values ('99999999-9999-9999-9999-999999999992', '99999999-9999-9999-9999-999999999990', 'F1', 'Ciment', 'MatÃ©riaux', 'mÂ²');
insert into public.mouvements_stock (organization_id, materiau_id, materiau_nom, type, quantite, date)
  values ('99999999-9999-9999-9999-999999999990', '99999999-9999-9999-9999-999999999992', 'Ciment', 'EntrÃ©e', 5, current_date);

begin;
insert into auth.users (id, email, raw_user_meta_data)
  values ('11111111-1111-1111-1111-111111111111', 'owner@x.fr', '{"full_name":"Awa"}');
select tests.login('11111111-1111-1111-1111-111111111111', 'owner@x.fr');
select public.create_organization('Test SARL', 'construction') as org \gset
insert into public.clients (organization_id, nom) values (:'org', 'Dupont') returning id as cli \gset
select public.next_document_number(:'org', 'DEV') as num \gset
insert into public.devis (organization_id, numero, client_id, lignes)
  values (:'org', :'num', :'cli', '[{"quantite":10,"prixUnitaire":100,"tauxTVA":20}]')
  returning id as dev, signature_token as tok \gset
select public.changer_statut_devis(:'dev', 'Envoyé');

-- 1. Un propriétaire peut se donner le plan business.
update public.organizations set plan = 'business' where id = :'org';
select tests.eq((select plan from public.organizations where id = :'org'), 'business', 'AVANT : un propriétaire peut modifier son plan');
update public.organizations set plan = 'gratuit' where id = :'org';

-- 2. La signature par un visiteur sans compte échoue.
select tests.anon();
select tests.raises(format('select public.signer_devis(%L, %L, %L)', :'tok', 'Jean Dupont', '1.2.3.4'), 'Accès refusé');

-- 3. La facture créée à l'acceptation est au montant HT.
select tests.login('11111111-1111-1111-1111-111111111111', 'owner@x.fr');
select public.changer_statut_devis(:'dev', 'Accepté');
select tests.eq((select montant from public.factures where devis_id = :'dev'), 1000.00::numeric, 'AVANT : facture au montant HT (1000) au lieu de TTC (1200)');

-- 4. Stocks : les valeurs de l'application sont refusées.
select tests.raises(format($q$insert into public.materiaux (organization_id, reference, nom, categorie, unite) values (%L, 'C1', 'Ciment', 'Matériaux', 'unité')$q$, :'org'), 'materiaux_categorie_check');
insert into public.materiaux (organization_id, reference, nom, categorie, unite) values (:'org', 'C2', 'Peinture', 'Peinture', 'kg') returning id as mat \gset
select tests.raises(format('select public.enregistrer_mouvement_stock(%L, %L, 5, current_date)', :'mat', 'Entrée'), 'Type de mouvement invalide');

-- 5. Politiques manquantes.
select tests.eq((select count(*) from pg_policies where tablename = 'organization_members' and cmd = 'DELETE'), 0::bigint, 'AVANT : aucune politique DELETE sur organization_members');
select tests.eq((select count(*) from pg_policies where tablename = 'factures' and cmd = 'INSERT'), 0::bigint, 'AVANT : aucune politique INSERT sur factures');

-- 6. Fonctions absentes.
select tests.eq((select count(*) from pg_proc where proname in ('supprimer_mon_compte','get_devis_public','get_chantier_public','diagnostic_schema')), 0::bigint, 'AVANT : 4 fonctions absentes');
reset role;
rollback;
