# ChantierFlow

Application web de gestion pour artisans et entreprises du bâtiment : clients, chantiers, devis avec signature en ligne, factures, avoirs, paiements, dépenses, pointage des heures, stocks et suivi d'équipe, avec un portail de suivi pour le client final.

Interface en français. Multi-entreprises : chaque entreprise dispose d'un espace isolé, avec des rôles pour son équipe.

## Fonctionnalités

| Domaine | Ce que l'application permet |
|---|---|
| **Clients** | Fiches clients (particulier ou entreprise), recherche globale |
| **Chantiers** | Suivi du budget, de l'avancement (0–100 %) et du statut, planning |
| **Devis** | Lignes avec TVA (0 / 5,5 / 10 / 20 %), PDF, envoi par e-mail, **signature en ligne** par le client via un lien, conversion en facture en un clic |
| **Factures** | Numérotation automatique, échéances, relances par e-mail, PDF complet (coordonnées légales, pénalités de retard et indemnité de recouvrement, TVA détaillée) avec **QR code de virement SEPA** : le client scanne, son application bancaire pré-remplit montant, IBAN et libellé |
| **Acomptes & situations** | Demande de paiement partiel sur une facture (en % ou en € HT, avec TVA), plafonnée au solde restant ; encaissement qui enregistre le paiement sur la facture ; PDF « facture d'acompte » / « situation de travaux » avec récapitulatif (reste à facturer) |
| **Avoirs & paiements** | Avoirs plafonnés au montant de la facture, paiements partiels ou soldés (le statut passe à « Payée » automatiquement) |
| **Dépenses** | Par chantier et par catégorie, avec HT / TVA / TTC |
| **Pointage** | Saisie des heures par chantier et par salarié, taux horaire |
| **Stocks** | Matériaux, seuils d'alerte, mouvements (entrée / sortie / ajustement) |
| **Équipe** | Invitations par e-mail, rôles `owner`, `admin`, `manager`, `accountant`, `collaborator` |
| **Portail client** | Lien public en lecture seule : avancement, heures, factures (selon ce que l'entreprise choisit de partager) |
| **Comptabilité** | Export Excel et export **FEC** (fichier des écritures comptables) |
| **Abonnement** | Plans Gratuit / Pro / Business via Stripe, essai à la création de l'entreprise |
| **Rentabilité** | Marge réelle par chantier (facturé HT − dépenses HT − main-d'œuvre), budget consommé face à l'avancement, alertes (perte, marge faible, budget dépassé, heures sans taux horaire), tri des chantiers à traiter en premier |
| **Suivi** | Tableau de bord, rapports, journal d'activité, notifications |

## Stack

- [Next.js 16](https://nextjs.org) (App Router) · React 19 · TypeScript · Tailwind CSS 4
- [Supabase](https://supabase.com) : PostgreSQL, authentification, Row Level Security
- [Stripe](https://stripe.com) : abonnements et portail de facturation
- [Resend](https://resend.com) : envoi des e-mails (devis, factures, relances, invitations)
- jsPDF (PDF), xlsx (export Excel), Recharts (graphiques), Lucide (icônes)

## Démarrage rapide

### Prérequis

- Node.js 20 ou plus récent
- Un projet Supabase (gratuit suffisant) ou la [CLI Supabase](https://supabase.com/docs/guides/cli) avec Docker pour une base locale
- Un compte Stripe (mode test) et un compte Resend pour les fonctions d'abonnement et d'e-mail. Sans clé Stripe, les routes d'abonnement échouent au chargement ; sans Resend, l'envoi d'e-mails échoue.

### Installation

```bash
git clone https://github.com/elhadjinho/chantierflow.git
cd chantierflow
npm install
cp .env.example .env.local     # puis remplis les valeurs (voir ci-dessous)
```

### Base de données

La base de production (Supabase, projet MonSaas) est la référence : le dossier [`supabase/`](supabase/README.md) la décrit (`baseline`) et contient les corrections à lui appliquer (`alignement`). **Ne lancez pas `supabase db push` à l'aveugle** : suivez la procédure de [`supabase/README.md`](supabase/README.md) (marquer le baseline comme appliqué, puis pousser l'alignement), et lisez [`supabase/COMPARAISON_PROD.md`](supabase/COMPARAISON_PROD.md) pour les défauts constatés.

Pour une base **neuve** (autre projet Supabase), appliquez les deux migrations dans l'ordre.

Dans le tableau de bord Supabase, ajoutez `http://localhost:3000/auth/callback` (et l'URL de production) dans **Authentication → URL Configuration → Redirect URLs**.

### Lancer

```bash
npm run dev      # http://localhost:3000
```

Crée un compte sur `/inscription`, puis crée ton entreprise depuis la page **Paramètres**. La page `/demarrage` affiche ensuite une checklist de prise en main (paramètres, premier client, premier chantier, premier devis, équipe).

## Variables d'environnement

Toutes sont décrites dans [`.env.example`](.env.example).

| Variable | Rôle | Obligatoire |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | URL publique de l'app (liens de signature, de partage, d'invitation) | Oui |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase | Oui |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` (ou `..._PUBLISHABLE_KEY`) | Clé publique Supabase | Oui |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé secrète, **serveur uniquement** (suppression de compte) | Oui |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe | Oui (erreur au chargement des routes Stripe sans elle) |
| `STRIPE_WEBHOOK_SECRET` | Secret de signature du webhook | Pour l'abonnement |
| `STRIPE_PRICE_{PRO,BUSINESS}_{MONTHLY,YEARLY}` | Identifiants des 4 prix Stripe | Pour l'abonnement |
| `RESEND_API_KEY`, `RESEND_FROM` | Envoi des e-mails | Pour les e-mails |

Ne commite jamais `.env.local` (il est ignoré par Git). La clé `SUPABASE_SERVICE_ROLE_KEY` contourne la sécurité de la base : elle ne doit jamais être exposée au navigateur.

## Stripe en local

1. Crée dans Stripe deux produits (Pro, Business) avec un prix mensuel et un prix annuel chacun, et recopie les 4 identifiants `price_...` dans `.env.local`.
2. Redirige les webhooks vers ta machine :
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   puis recopie le `whsec_...` affiché dans `STRIPE_WEBHOOK_SECRET`.
3. En production, crée un endpoint webhook pointant sur `https://<ton-domaine>/api/stripe/webhook` avec les événements `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted` et `invoice.payment_failed`.

## Plans et limites

| | Gratuit | Pro (29 €/mois) | Business (79 €/mois) |
|---|---|---|---|
| Clients | 5 | 100 | illimité |
| Chantiers | 3 | 50 | illimité |
| Devis / factures | 10 / 10 | 500 / 500 | illimité |
| Membres | 1 | 5 | illimité |

Une entreprise nouvellement créée bénéficie d'une période d'essai (14 jours dans la migration fournie) avec les limites du plan Pro. Les définitions sont dans `src/lib/plans.ts`.

## Rôles et permissions

D'après les routes API (la base ajoute un second verrou via RLS) :

| Action | owner | admin | manager | accountant | collaborator |
|---|:-:|:-:|:-:|:-:|:-:|
| Créer devis / factures | ✅ | ✅ | ✅ | ❌ | ✅ |
| Supprimer un devis | ✅ | ✅ | ✅ | ❌ | ❌ |
| Enregistrer paiements et avoirs | ✅ | ✅ | ✅ | ✅ | ❌ |
| Inviter / retirer des membres | ✅ | ✅ | ❌ | ❌ | ❌ |
| Modifier les paramètres de l'entreprise | ✅ | ✅ | ❌ | ❌ | ❌ |
| Pointer les heures d'un autre membre | ✅ | ✅ | ✅ | ❌ | ❌ |
| Créer et encaisser des acomptes | ✅ | ✅ | ✅ | ✅ | ❌ |
| Consulter la rentabilité des chantiers | ✅ | ✅ | ✅ | ✅ | ❌ |

## Structure du projet

```
src/
├── app/
│   ├── pages métier      clients, chantiers, devis, factures, avoirs, paiements,
│   │                     depenses, pointage, stocks, equipe, planning, rapports…
│   ├── signer/           page publique de signature d'un devis
│   ├── client/chantier/  portail client public
│   ├── connexion · inscription · rejoindre · demarrage
│   └── api/              routes API (une par ressource, protégées par session et rôle)
├── components/           app-shell, notifications, génération de PDF
├── hooks/                useNotifications
├── lib/
│   ├── api/              authentification (context.ts), validation, limites de plan
│   ├── supabase/         clients navigateur et serveur
│   ├── stripe*.ts · plans.ts · email.ts · fec.ts · rateLimit.ts
└── proxy.ts              protection des routes et rafraîchissement de session
supabase/
└── migrations/           schéma SQL, fonctions, RLS
```

Toutes les routes API commencent par `getAuthContext()` (`src/lib/api/context.ts`) : il vérifie la session, retrouve l'entreprise de l'utilisateur et son rôle. Les pages publiques (`/signer`, `/client`, `/connexion`…) sont listées dans `src/proxy.ts`.

## Scripts

```bash
npm run dev         # serveur de développement
npm run build       # build de production
npm run start       # lance le build
npm run lint        # ESLint
npm run typecheck   # contrôle TypeScript
npm test            # tests unitaires (Vitest)
```

## Tests et intégration continue

- **Tests unitaires et d'interface** (`src/**/*.test.ts(x)`, Vitest ; les écrans sont testés dans un navigateur simulé) : validation des lignes de devis, limites de plan, export FEC (équilibre débit/crédit au centime), acomptes et situations (calculs, routes API, écran), notifications, catégories de dépenses.
- **Tests SQL** (`supabase/tests/`) : reconstruisent la base de production sur un PostgreSQL vierge, vérifient que ses défauts existent, appliquent les corrections, puis contrôlent numérotation, totaux TTC, signature sans compte, paiements, stocks, équipe, isolation entre entreprises, protection de l'abonnement et suppression de compte. En local, sur une base **jetable** :
  ```bash
  DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres bash supabase/tests/run.sh
  ```
  (le script vide la base visée : ne jamais l'utiliser sur un vrai projet Supabase).
- **GitHub Actions** (`.github/workflows/ci.yml`) : à chaque push et pull request, contrôle des types, tests, ESLint, build, puis migrations et tests SQL.

## Déploiement

Le plus simple est [Vercel](https://vercel.com) : importe le dépôt, renseigne les variables d'environnement, puis ajoute l'URL de production dans les Redirect URLs de Supabase et dans les webhooks Stripe. N'oublie pas de vérifier ton domaine d'envoi dans Resend.

## Sécurité

- Chaque ligne de données est rattachée à une entreprise et protégée par Row Level Security.
- Le plan d'abonnement n'est modifiable que par le webhook Stripe (clé `service_role`).
- Les pages publiques (signature, portail client) fonctionnent avec des jetons longs et aléatoires ; le partage d'un chantier peut être désactivé à tout moment.

Pour signaler une faille, ouvre une *security advisory* privée sur GitHub plutôt qu'une issue publique.

## Notes pour les contributeurs

Next.js 16 a des changements incompatibles avec les versions précédentes (par exemple `proxy.ts` remplace `middleware.ts`). Avant de modifier du code lié au framework, consulte la documentation fournie dans `node_modules/next/dist/docs/` (voir `AGENTS.md`).
