# Base de données Supabase

La **base de production (projet MonSaas) est la référence**. Ce dossier la décrit et la corrige :

| Fichier | Rôle |
|---|---|
| `migrations/20261201000001_baseline_prod.sql` | Reproduction de la production au 1er décembre 2026 (tables, contraintes, politiques RLS, triggers, fonctions), **défauts compris**. À ne **pas** exécuter sur la production : on le marque comme appliqué (voir plus bas). Sur une base vierge, il sert de point de départ. |
| `migrations/20261201000002_alignement.sql` | Corrections de sécurité et de fonctionnement, **à appliquer sur la production**. Détail dans [`COMPARAISON_PROD.md`](COMPARAISON_PROD.md). |
| `migrations/20261206000001_acomptes.sql` | Acomptes et situations de travaux : lien paiement → acompte, fonction `payer_acompte`, nouvel ordre de suppression de compte. Relançable sans erreur. |
| `tests/` | Tests SQL (voir plus bas). |

## Modèle de données

Chaque table métier porte un `organization_id` : une entreprise = un espace isolé. Un utilisateur y accède via `organization_members` (rôles : `owner`, `admin`, `manager`, `accountant`, `collaborator`) ; un compte ne peut posséder qu'**une** entreprise.

```
organizations ─┬─ organization_members (user ↔ entreprise + rôle)   profiles (nom, 1 ligne par utilisateur)
               ├─ organization_settings (1 ligne : coordonnées, banque, délai de paiement…)
               ├─ invitations
               ├─ clients ─┬─ chantiers ─┬─ depenses
               │           │             ├─ pointages
               │           │             └─ mouvements_stock
               │           └─ devis ──► factures ─┬─ paiements
               │                                  ├─ avoirs
               │                                  └─ acomptes (non utilisés par l'app)
               ├─ materiaux ── mouvements_stock
               ├─ document_counters (numérotation annuelle)
               └─ activity_logs
```

Règles à connaître :

- **Multi-entreprise renforcé** : les clés étrangères sont composites `(id, organization_id)`, ce qui empêche de relier des données de deux entreprises.
- **Numéros** : `DEV-2026-0001`, `FAC-2026-0001`… Le compteur repart à 1 chaque année (colonne `year`). Il avance même si l'insertion qui suit échoue : des trous sont possibles.
- **Facture créée par la base** : accepter un devis (en cliquant ou par signature du client) crée automatiquement sa facture, une seule par devis, **au montant TTC**. Il n'existe volontairement aucune politique INSERT sur `factures`.
- **Acomptes et situations** : un acompte (ou une situation de travaux) est une demande de paiement partiel rattachée à une facture, numérotée `AC-AAAA-0001`. La somme des acomptes ne peut pas dépasser le montant de la facture. L'encaisser (`payer_acompte`) enregistre un paiement sur la facture (relié par `paiements.acompte_id`) et passe l'acompte à « Payé » : le reste à payer de la facture reste toujours exact. Un acompte encaissé ne peut plus être supprimé.
- **Factures immuables** : le trigger `trg_factures_only_statut` n'autorise que le changement de statut (et de quelques champs de suivi) ; aucune suppression possible.
- **Pas de colonne d'échéance** : elle se calcule (`date` de la facture + `organization_settings.delai_paiement`, soit `src/lib/echeance.ts`).
- **Les noms** des membres viennent de `profiles` (`organization_members` n'a pas de nom) ; `pointages.user_nom` et `chantier_nom` sont enregistrés à la création.
- **Abonnement** (`organizations.plan`, `plan_statut`, `stripe_*`, `essai_termine_le`) : seul le serveur (clé `service_role`) peut l'écrire. Une entreprise nouvellement créée a 14 jours d'essai (valeur par défaut de la colonne).
- `devis.lignes` / `factures.lignes` : tableau JSON `[{ id, designation, quantite, prixUnitaire, tauxTVA }]`.
- Les suppressions d'un client, d'un chantier ou d'une facture qui a des documents liés sont refusées (clés `RESTRICT`). `supprimer_mon_compte()` supprime les tables dans le bon ordre.

## Appliquer sur la production (MonSaas)

**Avant tout** : déployez d'abord le code (le webhook Stripe et la route de paiement doivent utiliser la clé `service_role`, et les pages publiques les nouvelles fonctions), puis faites une sauvegarde (Supabase → Database → Backups ; sans sauvegarde automatique sur votre offre, exportez au moins les tables en CSV depuis le Table Editor).

```bash
npx supabase login
npx supabase link --project-ref ursnazvoadudhligxpmm
# 1. Le baseline décrit une base qui existe déjà : on le déclare appliqué, sans l'exécuter.
npx supabase migration repair --status applied 20261201000001
# 2. Voir ce qui sera appliqué, puis l'appliquer (seule l'alignement est en attente).
npx supabase db push --dry-run
npx supabase db push
```

Aucun Docker n'est nécessaire pour ces commandes. Ensuite, vérifiez depuis l'application : page **/diagnostic** (tout doit être vert), signature d'un devis de test depuis une fenêtre privée, création d'un matériau en catégorie « Matériaux », entrée de stock.

### Factures déjà créées au montant HT

Avant la correction, la facture générée à l'acceptation d'un devis avait pour montant le total **HT** (TVA oubliée). La migration corrige les nouvelles factures ; elle **ne modifie pas** les anciennes (les factures sont immuables). Pour les repérer (lecture seule) :

```sql
select f.numero, f.montant as montant_enregistre,
       (select round(sum((l->>'quantite')::numeric * (l->>'prixUnitaire')::numeric
                         * (1 + coalesce((l->>'tauxTVA')::numeric, 20) / 100)), 2)
          from jsonb_array_elements(f.lignes) l) as ttc_attendu
from public.factures f
where f.montant is distinct from
      (select round(sum((l->>'quantite')::numeric * (l->>'prixUnitaire')::numeric
                        * (1 + coalesce((l->>'tauxTVA')::numeric, 20) / 100)), 2)
         from jsonb_array_elements(f.lignes) l);
```

S'il y en a, ne corrigez rien sans en parler à votre comptable : les paiements déjà enregistrés se comparent à ce montant.

## Tests SQL

`tests/run.sh` reconstruit la base sur un PostgreSQL **vierge** (faux schéma `auth` : `stub_supabase.sql`), applique le baseline, vérifie que les défauts de production existent (`pre_alignement_test.sql`), applique l'alignement, puis vérifie tout (`schema_test.sql`, une centaine de contrôles : numérotation, TTC, signature sans compte, paiements, stocks, équipe, isolation entre entreprises, abonnement protégé, suppression de compte, droits d'exécution). Il tourne dans la CI.

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres bash supabase/tests/run.sh
```

⚠ Le script **vide la base visée** : jamais sur un vrai projet Supabase.

## Réglages dans le tableau de bord Supabase

- **Authentication → URL Configuration** : ajouter `https://<ton-domaine>/auth/callback` (et `http://localhost:3000/auth/callback` en dev) aux *Redirect URLs*.
- **Authentication → Providers** : e-mail / mot de passe (confirmation par e-mail si souhaitée).

## Reste à surveiller

- La limite de factures du plan gratuit n'est pas appliquée quand la facture naît à la signature d'un client (la création est faite par la base, sans passer par l'application).
- Obligation légale : les factures doivent être conservées 10 ans. `supprimer_mon_compte()` supprime les factures de l'entreprise avec elle ; à valider selon votre politique de conservation.
- La production contient des doublons sans effet (index, contraintes UNIQUE, triggers `updated_at`, fonctions `is_organization_member` / `chantierflow_set_updated_at`). Ils ne sont pas retirés ici.
- Les nouvelles tables créées plus tard reçoivent, par défaut sous Supabase, des droits pour `anon` : pensez à les retirer (`revoke all on public.<table> from anon`).
