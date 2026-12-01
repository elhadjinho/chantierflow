# Base de données Supabase

Les migrations de ce dossier décrivent toute la base de ChantierFlow : tables, fonctions SQL, sécurité (RLS).

> **Important — schéma reconstitué.** Il a été déduit du code de l'application (requêtes `.from()`, `.rpc()`, colonnes lues et écrites), **pas exporté depuis ta base de production**. Il a été testé sur un PostgreSQL 16 vierge (scénario complet : création d'entreprise, devis, signature, facture, paiement, stock, isolation entre entreprises), mais il peut différer de ce qui tourne réellement chez toi. Voir « Si la base existe déjà » ci-dessous.

## Tests

`supabase/tests/run.sh` rejoue les migrations sur un PostgreSQL vierge (avec un faux schéma `auth` : `stub_supabase.sql`) puis exécute `schema_test.sql`. Il tourne aussi dans la CI. Voir le README principal.

## Migrations

| Fichier | Contenu |
|---|---|
| `20261130000001_schema.sql` | Tables, contraintes, index |
| `20261130000002_functions.sql` | Triggers et fonctions SQL appelées par l'app (`create_organization`, `signer_devis`, `enregistrer_paiement`…) |
| `20261130000003_rls.sql` | Row Level Security, droits par colonne, droits d'exécution |
| `20261130000004_public_token_access.sql` | `get_devis_public` et `get_chantier_public` pour les pages ouvertes sans compte (**nécessite un petit changement de code**, voir plus bas) |

## Modèle de données

Chaque table métier porte un `organization_id` : une entreprise = un espace isolé. Un utilisateur y accède via `organization_members` (rôle : `owner`, `admin`, `manager`, `accountant`, `collaborator`).

```
organizations ─┬─ organization_members (user ↔ entreprise + rôle)
               ├─ organization_settings (1 ligne : coordonnées, banque, mentions légales)
               ├─ invitations
               ├─ clients ─┬─ chantiers ─┬─ depenses
               │           │             ├─ pointages
               │           │             └─ mouvements_stock
               │           └─ devis ──► factures ─┬─ paiements
               │                                  └─ avoirs
               ├─ materiaux ── mouvements_stock
               ├─ document_counters (DEV-0001, FAC-0001, AV-0001)
               └─ activity_logs
profiles (1 ligne par utilisateur Auth, créée automatiquement)
```

Points à connaître :

- `devis.lignes` / `factures.lignes` / `avoirs.lignes` : tableau JSON `[{ id, designation, quantite, prixUnitaire, tauxTVA }]`.
- `devis.montant` et `factures.montant` sont **TTC et calculés par trigger** depuis les lignes : ne pas les écrire à la main.
- `factures.client_nom`, `factures.devis_numero`, `pointages.user_nom`, `pointages.chantier_nom` sont des copies dénormalisées remplies par trigger.
- L'échéance d'une facture (`date_echeance`) = date + `organization_settings.delai_paiement` (30 jours par défaut).
- Les factures ne sont **pas supprimables** (aucune politique `delete`), conformément à l'obligation de conservation.
- Le plan d'abonnement (`organizations.plan`, `plan_statut`…) n'est modifiable que par la clé `service_role` (webhook Stripe).
- `create_organization` ouvre un **essai de 14 jours** aux limites du plan Pro (la durée n'est écrite nulle part dans le code : à ajuster si besoin).
- La numérotation avance même si l'insertion qui suit échoue : des **trous de numéros** sont possibles. Pour une facturation strictement continue (obligation française), il faudra l'attribuer au moment de la validation.

## Appliquer les migrations

### Nouvelle base (ou base locale)

```bash
npm i -g supabase            # ou : brew install supabase/tap/supabase
supabase init                # une seule fois : crée supabase/config.toml
supabase start               # base locale (Docker requis)
supabase db reset            # rejoue toutes les migrations
```

Pour un projet Supabase hébergé :

```bash
supabase login
supabase link --project-ref <ref-du-projet>
supabase db push
```

### Si la base existe déjà

Ne lance pas `db push` à l'aveugle : les `create table` échoueront (ou pire, divergeront).

```bash
supabase link --project-ref <ref-du-projet>
supabase db pull             # exporte le schéma RÉEL dans une migration
supabase db diff             # compare avec ces fichiers
```

Utilise le résultat de `db pull` comme source de vérité, et pioche dans ces migrations ce qui manque (surtout les fonctions SQL et les politiques RLS).

## Réglages Supabase à faire dans le tableau de bord

- **Authentication → URL Configuration** : ajouter `https://<ton-domaine>/auth/callback` (et `http://localhost:3000/auth/callback` en dev) aux *Redirect URLs*.
- **Authentication → Providers** : activer e-mail/mot de passe (et la confirmation par e-mail si souhaitée).

## Corrections de code associées

Ces écarts entre le code et la base ont été relevés pendant la reconstitution, puis corrigés dans le dépôt :

- **Webhook Stripe** et **checkout** : ils utilisent maintenant un client `service_role` (`src/lib/supabase/admin.ts`). Avec RLS, le client lié à la session ne pouvait pas écrire l'abonnement. Une erreur d'écriture renvoie désormais 500 pour que Stripe réessaie.
- **Pages publiques** (`api/devis/public`, `api/client/chantier`) : elles passent par `get_devis_public` / `get_chantier_public` (migration 4) au lieu de lire les tables.
- **Signature de devis** : le paramètre `p_toekn` est devenu `p_token`.
- **Notifications** : `organizations_id` → `organization_id`, `"A payer"` → `"À payer"`, `materiaux.quantite` → `stock_actuel`, et la limite de 30 jours des devis sans réponse est enfin calculée.
- **Relances** : lisent `organization_settings` (la table `parametres` n'existe pas).
- **Limites de plan** : `api/devis`, `api/chantiers` et `api/equipe` vérifient la bonne limite (elles comptaient les clients).
- **Devis → chantier** : le chantier est résolu avant l'insertion, donc enregistré avec le devis.
- **Rôle « collaborateur »** : l'API accepte les deux graphies et enregistre `collaborator` ; la valeur par défaut du formulaire d'invitation (`"collaborateurr"`) est corrigée.
- `StatutDevis` inclut `Facturé`.
- **Catégorie de dépense « Main-d’œuvre »** : l'interface l'envoyait avec une apostrophe typographique et un œ, l'API et la base attendent `Main-d'oeuvre`. La création était refusée et l'affichage retombait sur « Autre ». L'API accepte maintenant les deux graphies et l'export FEC utilise la bonne clé (compte 641000 au lieu de 628000).
- **Export FEC** : les écritures de vente étaient déséquilibrées d'un centime sur certaines factures (arrondi par taux de TVA). Calcul refait en centimes entiers, avec un TTC identique à `factures.montant`.

## Restant à surveiller

- Numérotation : le compteur avance même si l'insertion échoue, d'où des trous possibles (voir plus haut).
- `src/lib/plans.ts` est un doublon inutilisé de `src/lib/stripe.ts` (la version réellement importée, avec 100 clients pour le plan Pro). À supprimer pour éviter qu'ils divergent.
- Les routes `devis/signer` et `devis/public` utilisent le client de session : elles fonctionnent pour un visiteur anonyme grâce aux fonctions SQL `signer_devis`, `get_devis_public` et à `grant execute … to anon`.
