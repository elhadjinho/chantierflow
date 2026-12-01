export default function MentionsLegalesPage() {
  return (
    <div className="min-h-screen bg-[#F4F5F7] px-4 py-16">
      <div className="mx-auto max-w-2xl space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-[#0F172A]">Mentions légales</h1>
          <p className="mt-2 text-sm text-[#687771]">
            Dernière mise à jour : janvier 2026
          </p>
        </div>

        <Section titre="Éditeur du site">
          <p>
            Enit est édité par <strong>[Nom de votre société]</strong>,
            [forme juridique] au capital de [montant] €,
            immatriculée au RCS de [ville] sous le numéro [SIRET].
          </p>
          <p className="mt-2">
            Siège social : [adresse complète]<br />
            E-mail : <a href="mailto:contact@enit.fr" className="text-[#0F172A] underline">contact@enit.fr</a><br />
            Téléphone : [numéro]
          </p>
          <p className="mt-2">
            Directeur de la publication : [Nom du responsable]
          </p>
        </Section>

        <Section titre="Hébergement">
          <p>
            Ce site est hébergé par <strong>Vercel Inc.</strong>,
            440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.
            Les données sont stockées sur les serveurs de <strong>Supabase</strong>
            (région Europe — Frankfurt, Allemagne).
          </p>
        </Section>

        <Section titre="Propriété intellectuelle">
          <p>
            L&apos;ensemble des contenus présents sur Enit (textes, graphismes,
            logiciels, code source) est protégé par le droit d&apos;auteur.
            Toute reproduction, même partielle, est interdite sans autorisation
            préalable écrite.
          </p>
        </Section>

        <Section titre="Limitation de responsabilité">
          <p>
            Enit est un outil de gestion. Les documents générés
            (devis, factures) sont fournis à titre indicatif. L&apos;utilisateur
            reste seul responsable de leur conformité à la réglementation
            applicable à son activité.
          </p>
          <p className="mt-2">
            Enit ne saurait être tenu responsable d&apos;une interruption
            de service, d&apos;une perte de données ou d&apos;un dommage indirect résultant
            de l&apos;utilisation du service.
          </p>
        </Section>

        <Section titre="Droit applicable">
          <p>
            Les présentes mentions légales sont soumises au droit français.
            En cas de litige, et après tentative de résolution amiable,
            les tribunaux français seront seuls compétents.
          </p>
        </Section>

        <div className="flex flex-wrap gap-4 pt-4 text-sm">
          <a href="/confidentialite" className="text-[#0F172A] underline">Politique de confidentialité</a>
          <a href="/cgv" className="text-[#0F172A] underline">Conditions générales de vente</a>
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