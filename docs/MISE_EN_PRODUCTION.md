# Mise en production — checklist

À suivre dans l'ordre. Cochez au fur et à mesure.

## 0. Avant de déployer

- [ ] Tous les patchs sont dans `main` et la **CI est verte** (onglet Actions de GitHub).
- [ ] Les migrations de `supabase/` sont appliquées sur MonSaas, **après** déploiement du code et **après sauvegarde** : voir [`supabase/README.md`](../supabase/README.md).
- [ ] Choisir **un seul nom de produit**. Le code et les pages légales parlent d'« Enit » (adresses `contact@enit.fr`, `privacy@enit.fr`), le dépôt s'appelle ChantierFlow. Ces adresses doivent exister, sinon les demandes RGPD de vos clients tomberont dans le vide.

## 1. Supabase

- [ ] **Offre** : un projet gratuit est mis en pause après une semaine d'inactivité et n'offre pas de sauvegardes automatiques. Pour de vrais clients, passez à l'offre Pro (sauvegardes quotidiennes, restauration à un instant donné).
- [ ] **Authentication → URL Configuration** : *Site URL* = `https://<votre-domaine>` ; *Redirect URLs* : `https://<votre-domaine>/auth/callback` (gardez celle de `localhost` pour le développement).
- [ ] **E-mails d'authentification** : le service d'e-mails de Supabase est très limité en volume. Configurez un **SMTP personnalisé** (Authentication → Emails → SMTP Settings), par exemple avec Resend, sinon les confirmations d'inscription et les réinitialisations de mot de passe n'arriveront pas dès quelques utilisateurs.
- [ ] **Authentication → Providers → Email** : décidez si la confirmation par e-mail est obligatoire (recommandé).
- [ ] **Région** : les mentions légales annoncent « Europe — Frankfurt ». Vérifiez dans Project Settings → General que c'est bien la région du projet.
- [ ] La clé **`service_role`** n'existe que dans les variables d'environnement *serveur* de Vercel, jamais préfixée `NEXT_PUBLIC_`, jamais collée dans un message ou un fichier du dépôt. Si elle a fuité quelque part : *Project Settings → API → Roll*, puis mettez à jour Vercel.

## 2. Vercel

- [ ] Importer le dépôt GitHub. Framework : Next.js. **Node.js 22** (comme la CI).
- [ ] Variables d'environnement (Production, et Preview si vous voulez des déploiements de test) :

| Variable | Valeur en production |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://<votre-domaine>` (HTTPS obligatoire : liens de signature, de partage, d'invitation, retours Stripe) |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ursnazvoadudhligxpmm.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé publique du projet |
| `SUPABASE_SERVICE_ROLE_KEY` | clé secrète du projet |
| `STRIPE_SECRET_KEY` | `sk_live_…` (voir §3) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` de l'endpoint **live** |
| `STRIPE_PRICE_{PRO,BUSINESS}_{MONTHLY,YEARLY}` | les 4 identifiants `price_…` **live** |
| `RESEND_API_KEY`, `RESEND_FROM` | voir §4 |

- [ ] Les variables `NEXT_PUBLIC_*` sont figées **au moment du build** : après toute modification, redéployez.
- [ ] Brancher le nom de domaine (Settings → Domains) et configurer le DNS indiqué par Vercel.
- [ ] Après le premier déploiement, ouvrir **`/diagnostic`** (compte propriétaire) : tout doit être vert.

## 3. Stripe (mode live)

- [ ] Activer le compte Stripe (informations légales, IBAN de versement).
- [ ] En mode **live** (et non test), recréer les produits **Pro** et **Business** avec leurs prix mensuel et annuel. Recopier les 4 identifiants `price_…` dans Vercel.
- [ ] **Developers → Webhooks → Add endpoint** : `https://<votre-domaine>/api/stripe/webhook`, événements `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`. Copier le *Signing secret* dans `STRIPE_WEBHOOK_SECRET`.
- [ ] **Settings → Billing → Customer portal** : l'activer et le configurer (annulation, moyens de paiement, factures). Sans cela, le bouton de gestion de l'abonnement échoue.
- [ ] Vérifier les prix : les CGV annoncent des montants **HT** (29 € et 79 €). Configurez la TVA (Stripe Tax ou taux fixe) pour que le montant payé corresponde.
- [ ] **Test réel** : s'abonner avec une vraie carte pour un petit montant, vérifier que le plan passe à Pro (dans la base et dans l'application), puis résilier et se faire rembourser. Dans Stripe, l'événement du webhook doit afficher « 200 ».

## 4. Resend (e-mails)

- [ ] Ajouter et **vérifier votre domaine** (enregistrements SPF et DKIM chez votre hébergeur DNS) ; ajouter aussi un enregistrement DMARC.
- [ ] `RESEND_FROM` = une adresse de ce domaine, par exemple `Enit <noreply@votre-domaine>`. Tant que le domaine n'est pas vérifié, les e-mails sont refusés ou partent d'une adresse de test.
- [ ] Envoyer chaque type : invitation d'équipe, devis, facture, relance. Vérifier qu'aucun n'atterrit en courrier indésirable.

## 5. Pages légales (à compléter avant d'ouvrir au public)

Ces champs sont encore entre crochets dans le code :

| Page | À remplacer |
|---|---|
| `src/app/mentions-legales/page.tsx` | `[Nom de votre société]`, `[forme juridique]`, `[montant]` (capital), `[ville]` (RCS), `[SIRET]`, `[adresse complète]`, `[numéro]` (téléphone), `[Nom du responsable]` |
| `src/app/cgv/page.tsx` | `[ville]` (tribunal compétent), `[nom du médiateur et lien]` (médiateur de la consommation) |
| `src/app/confidentialite/page.tsx` | `[Nom de votre société]`, `[adresse]`, `[e-mail de contact]` |

- [ ] Faire relire les CGV et la politique de confidentialité par un juriste : ce sont des modèles.
- [ ] RGPD : tenir un registre des traitements et vérifier les accords de sous-traitance (DPA) avec Supabase, Vercel, Stripe et Resend (disponibles dans leurs espaces « Legal »).
- [ ] Vos propres clients doivent renseigner leurs informations légales dans **Paramètres** (SIRET, TVA, IBAN, mentions) : elles apparaissent sur leurs devis et factures.
- [ ] Le **QR code de virement** n'apparaît sur une facture que si l'entreprise a renseigné un **IBAN valide** et une devise en euros : à vérifier en scannant le code d'une facture de test avec l'application de votre banque (le montant, l'IBAN et le libellé doivent être pré-remplis).

## 6. Contrôles de sécurité

- [ ] `/diagnostic` : tout vert, en particulier « Sécurité RLS ».
- [ ] **Test d'accès direct** : avec la clé publique seule, aucune donnée ne doit sortir (erreur de permission ou liste vide) :
  ```bash
  curl "https://ursnazvoadudhligxpmm.supabase.co/rest/v1/clients?select=*" \
    -H "apikey: <clé publique>" -H "Authorization: Bearer <clé publique>"
  ```
- [ ] **Test d'isolation** : avec deux comptes d'entreprises différentes, vérifier que l'un ne voit jamais les clients, devis ou factures de l'autre.
- [ ] **Test d'abonnement** : depuis un compte propriétaire connecté, une modification directe du plan (`UPDATE organizations SET plan = 'business'`) doit être refusée (« permission denied »).
- [ ] En-têtes de sécurité : ajoutés dans `next.config.ts` (anti-clickjacking, HSTS…). Une politique CSP stricte reste à étudier.
- [ ] **Limitation de fréquence** : `src/lib/rateLimit.ts` n'est branché nulle part et, en mémoire, serait inefficace sur Vercel (plusieurs instances). Pour limiter les abus sur les routes publiques (`/api/devis/signer`, `/api/devis/public`), utilisez le pare-feu de Vercel ou un service dédié.
- [ ] Les relances de factures (`/api/relances`) sont **manuelles** : rien ne les déclenche automatiquement.

## 7. Recette : parcours à jouer sur la production

1. Créer un compte, confirmer l'e-mail, créer une entreprise, remplir les Paramètres.
2. Créer un client, un chantier, un devis ; l'envoyer par e-mail.
3. Ouvrir le lien de signature **dans une fenêtre privée** et signer : le devis passe à « Accepté », une facture au **montant TTC** apparaît.
4. Enregistrer un paiement partiel puis le solde : la facture passe à « Payée ». Générer un avoir.
5. Créer un matériau (catégorie « Matériaux »), une entrée puis une sortie de stock.
6. Pointer des heures ; ouvrir le portail client du chantier (fenêtre privée).
7. Inviter un collaborateur, accepter l'invitation avec un autre compte, vérifier ses droits, puis le retirer.
8. S'abonner à Pro avec Stripe, ouvrir le portail de facturation, résilier.
9. Exporter le FEC et l'Excel ; vérifier que le FEC est équilibré.
10. Supprimer un compte de test (page Profil) et vérifier que ses données ont disparu.

## 8. Après la mise en ligne

- [ ] Surveiller **Vercel → Logs**, **Supabase → Logs** et **Stripe → Webhooks** (alerte sur les échecs).
- [ ] Une sonde de disponibilité (UptimeRobot, Better Stack…) sur la page d'accueil.
- [ ] Un outil de suivi d'erreurs (Sentry par exemple) si vous le souhaitez : rien n'est branché aujourd'hui.
- [ ] Vérifier de temps en temps qu'une **restauration de sauvegarde** fonctionne.

## 9. Retour arrière

- **Application** : Vercel → Deployments → *Instant Rollback* sur le déploiement précédent.
- **Base** : une migration ne s'annule pas d'un clic. Restaurez la sauvegarde faite avant la migration (point 0) ; c'est pour cela qu'elle est obligatoire.
