# Base de données Supabase

Les migrations de ce dossier décrivent toute la base de ChantierFlow : tables, fonctions SQL, sécurité (RLS).

> **Important — schéma reconstitué.** Il a été déduit du code de l'application (requêtes `.from()`, `.rpc()`, colonnes lues et écrites), **pas exporté depuis ta base de production**. Il a été testé sur un PostgreSQL 16 vierge (scénario complet : création d'entreprise, devis, signature, facture, paiement, stock, isolation entre entreprises), mais il peut différer de ce qui tourne réellement chez toi. Voir « Si la base existe déjà » ci-dessous.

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

## À corriger dans le code (relevé pendant la reconstitution)

Ce sont des écarts entre le code et la base, repérés à la lecture. Les plus importants d'abord.

1. **Webhook Stripe** (`api/stripe/webhook/route.ts`) : il utilise le client Supabase *lié à la session*, or Stripe n'envoie pas de cookie. Avec RLS, les mises à jour du plan toucheront 0 ligne **sans erreur visible**. Il faut un client `service_role` (`createClient(url, SUPABASE_SERVICE_ROLE_KEY)`), comme dans `api/compte/supprimer`.
2. **Pages publiques** (`api/devis/public`, `api/client/chantier`) : elles lisent les tables avec le client de session. Un visiteur non connecté ne verra rien avec RLS. Remplace les requêtes par `supabase.rpc("get_devis_public", { p_token })` / `supabase.rpc("get_chantier_public", { p_token })` (migration 4), ou utilise `service_role` côté serveur.
3. **Signature de devis** (`api/devis/signer/route.ts`) : le paramètre est envoyé sous le nom `p_toekn` (faute de frappe). La fonction SQL attend `p_token`.
4. **Notifications** (`api/notifications/route.ts`) : colonne `organizations_id` (→ `organization_id`), statut `"A payer"` (→ `"À payer"`), et `materiaux.quantite` n'existe pas (→ `stock_actuel`).
5. **Relances** (`api/relances/route.ts`) : lit une table `parametres` (`nom_entreprise`, `email_contact`) qui n'existe pas ; utiliser `organization_settings` (`nom`, `email`).
6. **Limites de plan** : `verifierLimite(..., "clients")` est appelé dans `api/devis` (devrait être `"devis"`), `api/chantiers` (`"chantiers"`) et `api/equipe` (`"organization_members"`).
7. **Devis → chantier** (`api/devis/route.ts`) : le chantier est résolu *après* l'insertion du devis, donc `chantier_id` n'est jamais enregistré à la création.
8. **Rôle « collaborateur »** (`api/equipe/route.ts`) : l'API accepte `collaborateur` alors que la base et le reste du code utilisent `collaborator`. `inviter_membre` convertit, mais mieux vaut unifier.
9. **Checkout Stripe** écrit `stripe_customer_id` avec le client de l'utilisateur : à passer en `service_role`, puis retirer cette colonne du `grant update` dans la migration 3.
10. `STATUTS_DEVIS` (`lib/api/documents.ts`) ne contient pas `Facturé`, que `convertir` écrit pourtant.
11. `plans.ts` : le plan Pro affiche « 100 clients » mais la limite réelle est 120.
