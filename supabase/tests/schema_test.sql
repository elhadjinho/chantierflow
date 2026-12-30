-- Tests de la base APRÈS la migration d'alignement : numérotation annuelle, totaux TTC,
-- signature publique, paiements, stocks, équipe, isolation entre entreprises,
-- protection de l'abonnement, suppression de compte, réparation des textes mal encodés.
-- Échoue (code ≠ 0) à la première assertion fausse.
\set ON_ERROR_STOP on
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
\set C '33333333-3333-3333-3333-333333333333'
\set D '44444444-4444-4444-4444-444444444444'
\o /dev/null
select to_char(now(), 'YYYY') as yr \gset

-- ---- Utilisateurs --------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (:'A', 'owner@x.fr', '{"full_name":"Awa Owner"}'),
  (:'B', 'bob@x.fr',   '{"full_name":"Bob Collab"}'),
  (:'C', 'carl@x.fr',  '{"full_name":"Carl Autre"}'),
  (:'D', 'dina@x.fr',  '{"full_name":"Dina Etrangere"}');
select tests.eq((select full_name from public.profiles where id = :'A'), 'Awa Owner', 'le profil est créé automatiquement');

-- ---- Réparation des textes mal encodés (fixture posée avant l'alignement) --------------
select tests.eq((select categorie from public.materiaux where reference = 'F1'), 'Matériaux', 'réparé : catégorie « Matériaux »');
select tests.eq((select unite from public.materiaux where reference = 'F1'), 'm²', 'réparé : unité « m² »');
select tests.eq((select type from public.mouvements_stock where organization_id = '99999999-9999-9999-9999-999999999990'), 'Entrée', 'réparé : mouvement « Entrée »');

-- ---- Entreprise -------------------------------------------------------------------------------
select tests.login(:'A', 'owner@x.fr');
select public.create_organization('Maçonnerie Awa', 'construction') as org \gset
select tests.eq((select role from public.organization_members where organization_id = :'org' and user_id = :'A'), 'owner', 'le créateur devient owner');
select tests.eq((select essai_termine_le > now() from public.organizations where id = :'org'), true, 'essai de 14 jours ouvert');
select tests.raises($q$select public.create_organization('Deuxième', 'general')$q$, 'possède déjà une entreprise');
select tests.login(:'D', 'dina@x.fr');
select tests.raises($q$select public.create_organization('X', 'general')$q$, 'caractères');
select tests.raises($q$select public.create_organization('Valide', 'inconnu')$q$, 'activité invalide');
select tests.login(:'A', 'owner@x.fr');

-- L'abonnement n'est plus modifiable, même par le propriétaire.
select tests.raises('update public.organizations set plan = ''business''', 'permission denied');
select tests.raises('update public.organizations set plan_statut = ''actif''', 'permission denied');
select tests.raises('update public.organizations set stripe_customer_id = ''cus_x''', 'permission denied');
select tests.raises('update public.organizations set essai_termine_le = now() + interval ''10 years''', 'permission denied');
update public.organizations set name = 'Maçonnerie Awa SARL' where id = :'org';
select tests.eq((select name from public.organizations where id = :'org'), 'Maçonnerie Awa SARL', 'le nom reste modifiable');
select tests.eq((select plan from public.organizations where id = :'org'), 'gratuit', 'le plan reste « gratuit »');

insert into public.clients (organization_id, nom, entreprise) values (:'org', 'Dupont', 'SARL Dupont') returning id as cli \gset

-- ---- Numérotation annuelle ------------------------------------------------------------------
select tests.eq(public.next_document_number(:'org', 'DEV'), 'DEV-' || :'yr' || '-0001', 'DEV-AAAA-0001');
select tests.eq(public.next_document_number(:'org', 'DEV'), 'DEV-' || :'yr' || '-0002', 'numérotation continue');
select tests.eq(public.next_document_number(:'org', 'AV'), 'AV-' || :'yr' || '-0001', 'compteur indépendant par type');
select tests.raises(format('select public.next_document_number(%L, %L)', :'org', 'XXX'), 'invalide');

-- ---- Devis, signature publique, facture TTC -------------------------------------------------
insert into public.devis (organization_id, numero, client_id, lignes)
values (:'org', 'DEV-' || :'yr' || '-0001', :'cli',
  '[{"designation":"Mur","quantite":10,"prixUnitaire":100,"tauxTVA":20},
    {"designation":"Enduit","quantite":2,"prixUnitaire":50,"tauxTVA":10}]')
returning id as dev, signature_token as tok \gset
select tests.raises(format($q$insert into public.devis (organization_id, numero, client_id) values (%L, 'DEV-%s-0001', %L)$q$, :'org', :'yr', :'cli'), 'duplicate key');
select public.changer_statut_devis(:'dev', 'Envoyé');
select tests.raises(format('select public.changer_statut_devis(%L, %L)', :'dev', 'Faux'), 'invalide');

select tests.anon();
select tests.raises('select * from public.devis', 'permission denied');
select tests.raises('select * from public.organization_settings', 'permission denied');
select tests.eq(public.get_devis_public(:'tok') ->> 'numero', 'DEV-' || :'yr' || '-0001', 'anon : lecture du devis par son jeton');
select tests.eq(public.get_devis_public('mauvais-jeton'), null::jsonb, 'anon : jeton inconnu = rien');
select tests.raises(format('select public.signer_devis(%L, %L)', :'tok', 'X'), 'nom complet');
select tests.raises(format('select public.signer_devis(%L, %L)', 'mauvais-jeton', 'Jean Dupont'), 'invalide');
select public.signer_devis(:'tok', 'Jean Dupont', '1.2.3.4');
select tests.raises(format('select public.signer_devis(%L, %L)', :'tok', 'Jean Dupont'), 'déjà été signé');

select tests.login(:'A', 'owner@x.fr');
select tests.eq((select statut from public.devis where id = :'dev'), 'Accepté', 'signature : devis accepté');
select tests.eq((select signature_nom from public.devis where id = :'dev'), 'Jean Dupont', 'signature : nom conservé');
select tests.eq((select count(*) from public.factures where devis_id = :'dev'), 1::bigint, 'signature : une facture est créée');
select tests.eq((select montant from public.factures where devis_id = :'dev'), 1310.00::numeric, 'facture au montant TTC (1200 + 110)');
select tests.eq((select numero from public.factures where devis_id = :'dev'), 'FAC-' || :'yr' || '-0001', 'facture numérotée');
select tests.eq((select client_nom from public.factures where devis_id = :'dev'), 'SARL Dupont', 'facture : nom du client');
select tests.eq((select count(*) from public.activity_logs where organization_id = :'org' and action = 'devis.signe' and entity_id = :'dev'::text), 1::bigint, 'journal : signature du devis tracée');
select tests.eq((select count(*) from public.activity_logs where organization_id = :'org' and action = 'facture.creee' and entity_label = 'FAC-' || :'yr' || '-0001'), 1::bigint, 'journal : création de la facture tracée');
select public.changer_statut_devis(:'dev', 'Accepté');
select tests.eq((select count(*) from public.factures where devis_id = :'dev'), 1::bigint, 'pas de seconde facture pour le même devis');
select public.changer_statut_devis(:'dev', 'Refusé');
select tests.eq((select count(*) from public.factures where devis_id = :'dev'), 1::bigint, 'changer le statut ne supprime pas la facture');
select id as fac from public.factures where devis_id = :'dev' \gset

-- Facture immuable
select tests.raises(format('update public.factures set montant = 1 where id = %L', :'fac'), 'ne peut pas être modifiée');
select tests.raises(format('update public.factures set lignes = %L where id = %L', '[]', :'fac'), 'ne peut pas être modifiée');
delete from public.factures where id = :'fac';
select tests.eq((select count(*) from public.factures where id = :'fac'), 1::bigint, 'une facture ne peut pas être supprimée');
select tests.raises(format($q$insert into public.factures (organization_id, numero, client_id, client_nom, montant) values (%L,'FAC-X',%L,'X',1)$q$, :'org', :'cli'), 'row-level security');

-- ---- Signature publique de la facture --------------------------------------------------------
select signature_token as factok from public.factures where id = :'fac' \gset

select tests.anon();
select tests.raises('select * from public.factures', 'permission denied');
select tests.eq(public.get_facture_public(:'factok') ->> 'numero', 'FAC-' || :'yr' || '-0001', 'anon : lecture de la facture par son jeton');
select tests.eq(public.get_facture_public('mauvais-jeton'), null::jsonb, 'anon : jeton facture inconnu = rien');
select tests.raises(format('select public.signer_facture(%L, %L)', :'factok', 'X'), 'nom complet');
select tests.raises(format('select public.signer_facture(%L, %L)', 'mauvais-jeton', 'Jean Dupont'), 'invalide');
select public.signer_facture(:'factok', 'Jean Dupont', '1.2.3.4');
select tests.raises(format('select public.signer_facture(%L, %L)', :'factok', 'Jean Dupont'), 'déjà été signée');

select tests.login(:'A', 'owner@x.fr');
select tests.eq((select signature_nom from public.factures where id = :'fac'), 'Jean Dupont', 'signature facture : nom conservé');
select tests.eq((select statut from public.factures where id = :'fac'), 'À payer', 'signer une facture ne change pas son statut de paiement');
select tests.eq((select count(*) from public.activity_logs where organization_id = :'org' and action = 'facture.signee' and entity_id = :'fac'::text), 1::bigint, 'journal : signature de la facture tracée');

-- ---- Paiements ------------------------------------------------------------------------------
select public.enregistrer_paiement(:'fac', 500, current_date, 'Virement', 'acompte');
select tests.eq((select statut from public.factures where id = :'fac'), 'À payer', 'paiement partiel : « À payer »');
select tests.raises(format('select public.enregistrer_paiement(%L, 900, current_date, %L)', :'fac', 'Virement'), 'dépasse');
select tests.raises(format('select public.enregistrer_paiement(%L, 0, current_date, %L)', :'fac', 'Virement'), 'supérieur à zéro');
select public.enregistrer_paiement(:'fac', 810, current_date, 'Chèque', 'solde');
select tests.eq((select statut from public.factures where id = :'fac'), 'Payée', 'solde réglé : « Payée »');
select tests.raises(format('select public.enregistrer_paiement(%L, 1, current_date, %L)', :'fac', 'Virement'), 'intégralement réglée');
select tests.raises(format('insert into public.paiements (organization_id, facture_id, montant, date) values (%L, %L, 1, current_date)', :'org', :'fac'), 'row-level security');
select tests.eq((select created_by from public.paiements limit 1), :'A'::uuid, 'paiement : auteur enregistré');

-- ---- Acomptes et situations de travaux ----------------------------------------------------------
select public.next_document_number(:'org', 'DEV') as num3 \gset
insert into public.devis (organization_id, numero, client_id, lignes)
  values (:'org', :'num3', :'cli', '[{"designation":"Toiture","quantite":1,"prixUnitaire":1000,"tauxTVA":20}]')
  returning id as dev3 \gset
select public.changer_statut_devis(:'dev3', 'Envoyé');
select public.changer_statut_devis(:'dev3', 'Accepté');
select id as fac3 from public.factures where devis_id = :'dev3' \gset
select tests.eq((select montant from public.factures where id = :'fac3'), 1200.00::numeric, 'acomptes : facture de 1 200 € TTC');

select public.creer_acompte(:'fac3', 'Acompte', 'Acompte de 30 %', 300, 20, 30) as ac1 \gset
select tests.eq((select numero from public.acomptes where id = :'ac1'), 'AC-' || :'yr' || '-0001', 'acompte numéroté AC-AAAA-0001');
select tests.eq((select montant_ttc from public.acomptes where id = :'ac1'), 360.00::numeric, 'acompte : 300 HT + 20 % = 360 TTC');
select tests.eq((select statut from public.acomptes where id = :'ac1'), 'À payer', 'acompte : statut initial « À payer »');
select tests.raises(format('select public.creer_acompte(%L, %L, %L, 900, 20)', :'fac3', 'Situation', 'trop'), 'dépasse le solde restant');
select tests.raises(format('select public.creer_acompte(%L, %L, %L, 100, 7)', :'fac3', 'Acompte', 'tva'), 'TVA invalide');
select public.creer_acompte(:'fac3', 'Situation', 'Situation n°1', 500, 20) as ac2 \gset

select tests.raises(format('select public.payer_acompte(%L, current_date, %L)', :'ac1', 'Troc'), 'paiements_mode_check');
select tests.eq((select statut from public.acomptes where id = :'ac1'), 'À payer', 'un paiement refusé laisse l''acompte « À payer »');
select public.payer_acompte(:'ac1', current_date, 'Virement', 'AC1') as pay1 \gset
select tests.eq((select statut from public.acomptes where id = :'ac1'), 'Payé', 'acompte encaissé : « Payé »');
select tests.eq((select acompte_id from public.paiements where id = :'pay1'), :'ac1'::uuid, 'le paiement est relié à son acompte');
select tests.eq((select montant from public.paiements where id = :'pay1'), 360.00::numeric, 'le paiement vaut le TTC de l''acompte');
select tests.eq((select statut from public.factures where id = :'fac3'), 'À payer', 'la facture n''est pas encore soldée');
select tests.raises(format('select public.payer_acompte(%L, current_date)', :'ac1'), 'déjà réglé');
select tests.raises(format('delete from public.acomptes where id = %L', :'ac1'), 'foreign key');
delete from public.acomptes where id = :'ac2';
select tests.eq((select count(*) from public.acomptes where id = :'ac2'), 0::bigint, 'un acompte non encaissé peut être supprimé');

select public.creer_acompte(:'fac3', 'Situation', 'Solde des travaux', 700, 20) as ac3 \gset
select public.payer_acompte(:'ac3', current_date, 'Chèque');
select tests.eq((select statut from public.factures where id = :'fac3'), 'Payée', 'acomptes réglés = facture « Payée »');
select tests.raises(format('select public.creer_acompte(%L, %L, %L, 10, 20)', :'fac3', 'Acompte', 'x'), 'dépasse le solde restant');

-- ---- Stocks ---------------------------------------------------------------------------------------
insert into public.materiaux (organization_id, reference, nom, categorie, unite)
  values (:'org', 'CIM-1', 'Ciment', 'Matériaux', 'unité') returning id as mat \gset
insert into public.materiaux (organization_id, reference, nom, categorie, unite)
  values (:'org', 'ISO-1', 'Isolant', 'Équipement', 'm²');
select tests.raises(format($q$insert into public.materiaux (organization_id, reference, nom, categorie) values (%L, 'Z', 'Z', 'Inconnue')$q$, :'org'), 'materiaux_categorie_check');
select public.enregistrer_mouvement_stock(:'mat', 'Entrée', 50, current_date);
select public.enregistrer_mouvement_stock(:'mat', 'Sortie', 20, current_date);
select tests.eq((select stock_actuel from public.materiaux where id = :'mat'), 30::numeric, 'stock : 50 − 20 = 30');
select tests.raises(format('select public.enregistrer_mouvement_stock(%L, %L, 999, current_date)', :'mat', 'Sortie'), 'Stock insuffisant');
select tests.raises(format('select public.enregistrer_mouvement_stock(%L, %L, 1, current_date)', :'mat', 'Autre'), 'Type de mouvement invalide');
select public.enregistrer_mouvement_stock(:'mat', 'Ajustement', 12, current_date);
select tests.eq((select stock_actuel from public.materiaux where id = :'mat'), 12::numeric, 'stock : ajustement = nouvelle valeur');
select tests.eq((select count(*) from public.mouvements_stock where materiau_id = :'mat' and type = 'Entrée'), 1::bigint, 'mouvement « Entrée » enregistré');

-- ---- Chantier, pointage, portail client --------------------------------------------------------------
insert into public.chantiers (organization_id, client_id, nom) values (:'org', :'cli', 'Villa Dupont')
  returning id as ch, token_client as ctok \gset
insert into public.pointages (organization_id, chantier_id, user_id, user_nom, chantier_nom, date, heures)
  values (:'org', :'ch', :'A', 'Awa Owner', 'Villa Dupont', current_date, 7.5);
select tests.raises(format($q$insert into public.pointages (organization_id, chantier_id, user_id, date, heures) values (%L,%L,%L,current_date,25)$q$, :'org', :'ch', :'A'), 'pointages_heures_check');
select tests.anon();
select tests.eq(public.get_chantier_public(:'ctok'), null::jsonb, 'portail : rien tant que le partage est désactivé');
select tests.login(:'A', 'owner@x.fr');
update public.chantiers set partage_client = true where id = :'ch';
select tests.anon();
select tests.eq(public.get_chantier_public(:'ctok') ->> 'nom', 'Villa Dupont', 'portail : visible une fois partagé');
select tests.eq(jsonb_array_length(public.get_chantier_public(:'ctok') -> 'pointages'), 1, 'portail : heures visibles');
select tests.eq((public.get_chantier_public(:'ctok') -> 'pointages' -> 0) ->> 'user_nom', 'Awa Owner', 'portail : nom du salarié');
select tests.eq(jsonb_array_length(public.get_chantier_public(:'ctok') -> 'factures'), 0, 'portail : factures masquées par défaut');

-- ---- Équipe ----------------------------------------------------------------------------------------------
select tests.login(:'A', 'owner@x.fr');
select public.inviter_membre(:'org', 'bob@x.fr', 'collaborator');
select token as tok1 from public.invitations where email = 'bob@x.fr' \gset
select public.inviter_membre(:'org', 'bob@x.fr', 'manager');
select token as tok2 from public.invitations where email = 'bob@x.fr' \gset
select tests.eq(:'tok1' <> :'tok2', true, 're-inviter la même adresse renouvelle le jeton');
select tests.eq((select role from public.invitations where email = 'bob@x.fr'), 'manager', 're-inviter met à jour le rôle');
select tests.raises(format('select public.inviter_membre(%L, %L, %L)', :'org', 'z@x.fr', 'owner'), 'Rôle invalide');
select tests.raises(format('select public.inviter_membre(%L, %L, %L)', :'org', 'pas-un-mail', 'admin'), 'invalide');

select tests.login(:'C', 'carl@x.fr');
select tests.raises(format('select public.accepter_invitation(%L)', :'tok2'), 'ne correspond pas');
select tests.eq((select count(*) from public.devis), 0::bigint, 'isolation : un étranger ne voit aucun devis');
select tests.raises(format($q$insert into public.clients (organization_id, nom) values (%L, 'intrus')$q$, :'org'), 'row-level security');

select tests.login(:'B', 'bob@x.fr');
select tests.raises(format('select public.accepter_invitation(%L)', :'tok1'), 'introuvable');
select public.accepter_invitation(:'tok2');
select tests.raises(format('select public.accepter_invitation(%L)', :'tok2'), 'déjà');
select tests.eq((select count(*) from public.devis), 2::bigint, 'le nouveau membre voit les devis');
select tests.raises('update public.organizations set plan = ''business''', 'permission denied');
select tests.raises(format('select public.inviter_membre(%L, %L, %L)', :'org', 'z@x.fr', 'admin'), 'propriétaire ou un administrateur');
delete from public.organization_members where user_id = :'A';
select tests.eq((select count(*) from public.organization_members where organization_id = :'org'), 2::bigint, 'un manager ne peut pas retirer un membre');
select tests.raises(format('select public.enregistrer_paiement(%L, 1, current_date, %L)', :'fac', 'Virement'), 'déjà intégralement');
-- Journal d'activité : seulement en son propre nom
insert into public.activity_logs (organization_id, user_id, user_name, action) values (:'org', :'B', 'Bob', 'test');
select tests.raises(format($q$insert into public.activity_logs (organization_id, user_id, action) values (%L, %L, 'faux')$q$, :'org', :'A'), 'row-level security');
insert into public.pointages (organization_id, chantier_id, user_id, user_nom, date, heures)
  values (:'org', :'ch', :'B', 'Bob Collab', current_date, 3);

-- Le propriétaire retire Bob (suppression de membre) : Bob ne voit plus rien.
select tests.login(:'A', 'owner@x.fr');
delete from public.organization_members where user_id = :'B';
select tests.eq((select count(*) from public.organization_members where organization_id = :'org' and user_id = :'B'), 0::bigint, 'le propriétaire peut retirer un membre');
delete from public.organization_members where user_id = :'A';
select tests.eq((select count(*) from public.organization_members where user_id = :'A'), 1::bigint, 'le propriétaire ne peut pas être retiré');
select tests.login(:'B', 'bob@x.fr');
select tests.eq((select count(*) from public.devis), 0::bigint, 'isolation : un membre retiré ne voit plus rien');

-- ---- Contrôle du schéma (page /diagnostic) -------------------------------------------------------------------
select tests.raises('select public.diagnostic_schema()', 'réservé');
select tests.anon();
select tests.raises('select public.diagnostic_schema()', 'permission denied');
select tests.login(:'A', 'owner@x.fr');
select tests.eq(public.diagnostic_schema() -> 'tables_manquantes', '[]'::jsonb, 'diagnostic : aucune table manquante');
select tests.eq(public.diagnostic_schema() -> 'tables_sans_rls', '[]'::jsonb, 'diagnostic : RLS actif partout');
select tests.eq(public.diagnostic_schema() -> 'fonctions_manquantes', '[]'::jsonb, 'diagnostic : aucune fonction manquante');
reset role;
alter table public.avoirs disable row level security;
select tests.login(:'A', 'owner@x.fr');
select tests.eq(public.diagnostic_schema() -> 'tables_sans_rls', '["avoirs"]'::jsonb, 'diagnostic : détecte un RLS désactivé');
reset role;
alter table public.avoirs enable row level security;

-- ---- Droits d'exécution ---------------------------------------------------------------------------------------
select tests.eq((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
                 and p.proname in ('creer_facture_depuis_devis','_next_document_number','total_ttc_lignes','handle_new_user')
                 and has_function_privilege('anon', p.oid, 'EXECUTE')), 0::bigint, 'fonctions internes : inaccessibles à anon');
select tests.eq((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
                 and p.proname in ('creer_facture_depuis_devis','_next_document_number')
                 and has_function_privilege('authenticated', p.oid, 'EXECUTE')), 0::bigint, 'fonctions internes : inaccessibles aux utilisateurs');
select tests.eq((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
                 and has_function_privilege('anon', p.oid, 'EXECUTE')), 5::bigint, 'anon : seulement signer_devis, signer_facture et les 3 lectures publiques');
select tests.eq((select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                 and has_table_privilege('anon', c.oid, 'SELECT')), 0::bigint, 'anon : aucun accès direct aux tables');

-- ---- Suppression de compte --------------------------------------------------------------------------------------
select tests.login(:'A', 'owner@x.fr');
select public.inviter_membre(:'org', 'carl@x.fr', 'collaborator');
select token as tokc from public.invitations where email = 'carl@x.fr' \gset
select tests.login(:'C', 'carl@x.fr');
select public.accepter_invitation(:'tokc');
-- Un collaborateur ne crée ni n'encaisse d'acompte.
select tests.raises(format('select public.creer_acompte(%L, %L, %L, 10, 20)', :'fac3', 'Acompte', 'x'), 'Accès refusé');
select tests.raises(format('select public.payer_acompte(%L, current_date)', :'ac1'), 'Accès refusé');
insert into public.pointages (organization_id, chantier_id, user_id, user_nom, date, heures)
  values (:'org', :'ch', :'C', 'Carl Autre', current_date, 2);
insert into public.activity_logs (organization_id, user_id, user_name, action) values (:'org', :'C', 'Carl', 'test');
select tests.login(:'A', 'owner@x.fr');
select tests.raises('select public.supprimer_mon_compte()', 'd''autres membres');

select tests.login(:'C', 'carl@x.fr');
select public.supprimer_mon_compte();
reset role;
delete from auth.users where id = :'C';
select tests.eq((select count(*) from auth.users where id = :'C'), 0::bigint, 'collaborateur : le compte peut être supprimé malgré ses écritures');
select tests.eq((select user_nom from public.pointages where organization_id = :'org' and user_nom = 'Carl Autre'), 'Carl Autre', 'son pointage reste, avec son nom');
select tests.eq((select user_id from public.pointages where user_nom = 'Carl Autre'), null::uuid, 'son pointage n''est plus rattaché à un compte');

select tests.login(:'A', 'owner@x.fr');
select public.supprimer_mon_compte();
reset role;
select tests.eq((select count(*) from public.organizations where id = :'org'), 0::bigint, 'propriétaire seul : entreprise supprimée');
select tests.eq((select count(*) from public.factures where organization_id = :'org'), 0::bigint, 'factures supprimées avec l''entreprise');
select tests.eq((select count(*) from public.paiements where organization_id = :'org'), 0::bigint, 'paiements supprimés avec l''entreprise');
delete from auth.users where id = :'A';
select tests.eq((select count(*) from auth.users where id = :'A'), 0::bigint, 'propriétaire : le compte peut être supprimé');

\o
\echo
\echo === Tous les tests SQL ont réussi ===
