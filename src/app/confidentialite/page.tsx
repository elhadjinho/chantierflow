export default function ConfidentialitePage() {
  return (
    <div className="min-h-screen bg-[#F4F5F7] px-4 py-16">
      <div className="mx-auto max-w-2xl space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-[#0F172A]">
            Politique de confidentialité
          </h1>
          <p className="mt-2 text-sm text-[#687771]">
            Dernière mise à jour : janvier 2026
          </p>
        </div>

        <Section titre="Responsable du traitement">
          <p>
            [Nom de votre société], [adresse], [e-mail de contact].
            Pour toute question relative à vos données personnelles :
            <a href="mailto:privacy@enit.fr" className="ml-1 text-[#0F172A] underline">
              privacy@enit.fr
            </a>
          </p>
        </Section>

        <Section titre="Données collectées">
          <ul className="space-y-2">
            <Li>
              <strong>Données de compte :</strong> nom, adresse e-mail, mot de passe chiffré.
              Collectées lors de l&apos;inscription. Base légale : exécution du contrat.
            </Li>
            <Li>
              <strong>Données d&apos;entreprise :</strong> nom, SIRET, coordonnées, logo.
              Collectées lors de la configuration. Base légale : exécution du contrat.
            </Li>
            <Li>
              <strong>Données clients et chantiers :</strong> noms, adresses, devis,
              factures saisis par l&apos;utilisateur. Base légale : exécution du contrat.
              Enit agit en tant que sous-traitant au sens du RGPD.
            </Li>
            <Li>
              <strong>Données de paiement :</strong> gérées exclusivement par Stripe.
              Enit ne stocke jamais de numéro de carte bancaire.
            </Li>
            <Li>
              <strong>Données techniques :</strong> adresse IP, navigateur, logs de connexion.
              Base légale : intérêt légitime (sécurité).
            </Li>
          </ul>
        </Section>

        <Section titre="Sous-traitants">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E6E8DF]">
                <th className="pb-2 text-left font-semibold text-[#334155]">Service</th>
                <th className="pb-2 text-left font-semibold text-[#334155]">Rôle</th>
                <th className="pb-2 text-left font-semibold text-[#334155]">Localisation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2ED]">
              {[
                ["Supabase", "Base de données, authentification", "Allemagne (UE)"],
                ["Vercel", "Hébergement de l'application", "États-Unis"],
                ["Stripe", "Paiements en ligne", "États-Unis"],
                ["Resend", "Envoi d'e-mails transactionnels", "États-Unis"],
              ].map(([s, r, l]) => (
                <tr key={s}>
                  <td className="py-2 font-medium text-[#0F172A]">{s}</td>
                  <td className="py-2 text-[#475569]">{r}</td>
                  <td className="py-2 text-[#475569]">{l}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-[#94A3B8]">
            Les transferts hors UE (Vercel, Stripe, Resend) sont encadrés
            par les clauses contractuelles types de la Commission européenne.
          </p>
        </Section>

        <Section titre="Durée de conservation">
          <ul className="space-y-2">
            <Li>Données de compte : durée de l&apos;abonnement + 3 ans après résiliation.</Li>
            <Li>Données comptables (factures, devis) : 10 ans (obligation légale).</Li>
            <Li>Logs techniques : 12 mois.</Li>
          </ul>
        </Section>

        <Section titre="Vos droits (RGPD)">
          <p className="mb-3">
            Conformément au RGPD, vous disposez des droits suivants :
          </p>
          <ul className="space-y-2">
            <Li><strong>Accès</strong> : obtenir une copie de vos données.</Li>
            <Li><strong>Rectification</strong> : corriger des données inexactes.</Li>
            <Li><strong>Effacement</strong> : supprimer votre compte et vos données.</Li>
            <Li><strong>Portabilité</strong> : exporter vos données au format JSON ou CSV.</Li>
            <Li><strong>Opposition</strong> : vous opposer à certains traitements.</Li>
          </ul>
          <p className="mt-3">
            Pour exercer ces droits : <a href="mailto:privacy@enit.fr" className="text-[#0F172A] underline">privacy@enit.fr</a>.
            Vous pouvez également introduire une réclamation auprès de la{" "}
            <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-[#0F172A] underline">CNIL</a>.
          </p>
        </Section>

        <Section titre="Cookies">
          <p>
            Enit utilise uniquement des cookies strictement nécessaires
            au fonctionnement du service (session d&apos;authentification).
            Aucun cookie publicitaire ou de tracking n&apos;est utilisé.
          </p>
        </Section>

        <div className="flex flex-wrap gap-4 pt-4 text-sm">
          <a href="/mentions-legales" className="text-[#0F172A] underline">Mentions légales</a>
          <a href="/cgv" className="text-[#0F172A] underline">CGV</a>
        </div>
      </div>
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
      <h2 className="mb-4 text-lg font-bold text-[#0F172A]">{titre}</h2>
      <div className="text-sm leading-relaxed text-[#475569]">{children}</div>
    </section>
  );
}

function Li({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="mt-0.5 shrink-0 text-[#0F172A]">•</span>
      <span>{children}</span>
    </li>
  );
}