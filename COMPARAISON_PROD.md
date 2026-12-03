# Comparaison : base de production (MonSaas) ↔ ce que le code attend

Établie à partir de trois relevés de la base réelle : structure (colonnes, contraintes, index), sécurité (RLS, politiques, triggers) et **code de ses 16 fonctions**, avec ses droits d'accès. Chaque défaut ci-dessous a été **reproduit** sur un PostgreSQL vierge portant le baseline de production, puis vérifié corrigé après la migration d'alignement (`supabase/tests/`).

## Verdict

La base est solide sur le fond (RLS partout, isolation entre entreprises, factures immuables). Elle contient en revanche **plusieurs défauts de sécurité et de fonctionnement** :

## Défauts confirmés

| # | Défaut | Gravité | Conséquence |
|---|---|---|---|
| 1 | `organizations` : toutes les colonnes sont modifiables par un propriétaire ou un administrateur | **Sécurité** | `UPDATE organizations SET plan = 'business'` depuis le navigateur : abonnement gratuit, sans Stripe. |
| 2 | `signer_devis` appelle `changer_statut_devis`, qui exige un utilisateur connecté | **Fonction cassée** | Un client sans compte qui signe reçoit « Accès refusé » : la signature en ligne ne marche pas. |
| 3 | La facture créée à l'acceptation d'un devis prend le total **HT** | **Comptable** | TVA oubliée dans `montant` : paiements, reste à payer et statut « Payée » sont faux d'autant. |
| 4 | Textes mal encodés dans les contraintes de `materiaux` et `mouvements_stock` (`'MatÃ©riaux'`, `'EntrÃ©e'`…) | **Fonction cassée** | Impossible de créer un matériau « Matériaux », « Électricité », « Équipement » ou d'unité « unité », « m² », « m³ » ; impossible d'enregistrer une « Entrée » de stock. Messages d'erreur illisibles. |
| 5 | Aucune politique DELETE sur `organization_members` | Fonction cassée | « Retirer un membre » est refusé. |
| 6 | Fonctions `supprimer_mon_compte`, `get_devis_public`, `get_chantier_public` absentes | Fonction cassée | Suppression de compte, page de signature et portail client ne peuvent pas lire leurs données. |
| 7 | Clés étrangères vers `auth.users` sans `ON DELETE` (pointages, paiements, dépenses, mouvements, journal, invitations) | Fonction cassée | Supprimer un utilisateur échoue dès qu'il a écrit quelque chose. |
| 8 | `renouveler une invitation` utilise `gen_random_bytes` avec un `search_path` sans `extensions` | À confirmer | Peut échouer si pgcrypto est dans le schéma `extensions` (cas courant sur Supabase). |
| 9 | Toutes les fonctions et tables exécutables / lisibles par `anon` | Durcissement | RLS bloquait les lignes, mais rien ne justifie ces droits. |
| 10 | `activity_logs` : on peut écrire au nom d'un autre utilisateur | Durcissement | Journal falsifiable. |

*Constaté aussi* : `create_organization` renvoie des messages à moitié encodés ; deux versions du même trigger `updated_at` sur `chantiers` et `clients` ; index et contraintes en doublon.

## Ce que fait la migration `…02_alignement.sql`

1. **Abonnement protégé** : seules les colonnes `name` et `sector` restent modifiables par les utilisateurs ; plus d'accès direct de `anon` aux tables.
2. **Facturation** : nouvelle fonction interne `creer_facture_depuis_devis` (montant **TTC**, une seule facture par devis) utilisée par `changer_statut_devis` **et** par `signer_devis`, qui ne dépend plus d'une session. La numérotation interne est séparée de la version publique.
3. **Stocks** : contraintes et valeurs par défaut réécrites avec les bons caractères ; les lignes déjà enregistrées avec les anciennes valeurs sont réparées ; fonction `enregistrer_mouvement_stock` et messages de `create_organization` corrigés.
4. **Suppression de compte** : clés vers `auth.users` en `ON DELETE SET NULL` (les noms restent dans les pointages et le journal), et fonction `supprimer_mon_compte` qui supprime les tables dans l'ordre imposé par les clés `RESTRICT`.
5. **Fonctions publiques** : `get_devis_public`, `get_chantier_public` (une ligne, par jeton) ; **`diagnostic_schema`** pour la page `/diagnostic`.
6. **Politiques** : suppression d'un membre (jamais le propriétaire) ; journal d'activité limité à son propre nom.
7. **Droits d'exécution** : `anon` ne peut appeler que `signer_devis` et les deux lectures publiques ; fonctions internes et de triggers réservées au système.
8. `inviter_membre` recréée avec `extensions` dans le `search_path`.

## Corrigé dans le code (patchs précédents et celui-ci)

- Échéance des factures **calculée** (notifications, relances, tableau de bord) : la colonne `date_echeance` n'existe pas.
- Noms des membres lus dans `profiles` ; `user_nom` et `chantier_nom` enregistrés à la création d'un pointage.
- Catégorie de dépense **« Main-d’œuvre »** (apostrophe typographique), celle de la contrainte de la base.
- Webhook Stripe et paiement avec la clé `service_role` ; pages publiques via les fonctions SQL ; paramètre `p_token`.
- Route de conversion devis → facture : elle appelle maintenant la base (elle tentait d'insérer directement, ce que RLS interdit et que les colonnes obligatoires auraient refusé).

## Ordre d'application

1. Déployer le code, puis sauvegarder.
2. `migration repair` du baseline, puis `db push` de l'alignement (voir `supabase/README.md`).
3. Contrôler `/diagnostic`, une signature de test, un matériau et une entrée de stock.
4. Repérer les factures déjà créées au montant HT (requête dans `supabase/README.md`) et en parler à votre comptable.
