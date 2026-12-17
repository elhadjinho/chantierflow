export default function CGVPage() {
  return (
    <div className="min-h-screen bg-[#F4F5F7] px-4 py-16">
      <div className="mx-auto max-w-2xl space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-[#0F172A]">
            Conditions générales de vente
          </h1>
          <p className="mt-2 text-sm text-[#687771]">
            Dernière mise à jour : janvier 2026
          </p>
        </div>

        <Section titre="Article 1 — Objet">
          <p>
            Les présentes CGV régissent l&apos;accès et l&apos;utilisation du service
            Enit, logiciel de gestion en ligne (SaaS) destiné aux
            artisans et TPE du secteur du bâtiment et des services.
          </p>
        </Section>

        <Section titre="Article 2 — Acceptation">
          <p>
            Toute inscription ou utilisation du service vaut acceptation pleine
            et entière des présentes CGV. L&apos;utilisateur déclare avoir la capacité
            légale de contracter.
          </p>
        </Section>

        <Section titre="Article 3 — Gratuité du service">
          <p>
            Enit est un service entièrement gratuit, sans plan payant, sans
            carte bancaire requise et sans limite de clients, chantiers,
            devis, factures ou membres d&apos;équipe.
          </p>
        </Section>

        <Section titre="Article 4 — Résiliation">
          <ul className="space-y-2">
            <Li>L&apos;utilisateur peut supprimer son compte à tout moment depuis son espace Paramètres.</Li>
            <Li>
              Les données sont conservées 90 jours après la suppression du compte, puis
              supprimées définitivement. L&apos;utilisateur peut les exporter avant
              cette échéance.
            </Li>
          </ul>
        </Section>

        <Section titre="Article 5 — Disponibilité du service">
          <p>
            Enit s&apos;engage à maintenir une disponibilité de 99,5 % par mois.
            Des maintenances planifiées peuvent interrompre le service ; elles sont
            annoncées 48h à l&apos;avance par e-mail.
          </p>
        </Section>

        <Section titre="Article 6 — Données et confidentialité">
          <p>
            L&apos;utilisateur reste propriétaire de ses données. Enit agit
            en qualité de sous-traitant au sens du RGPD. Les données ne sont
            jamais revendues à des tiers.
            Voir notre{" "}
            <a href="/confidentialite" className="text-[#0F172A] underline">
              politique de confidentialité
            </a>.
          </p>
        </Section>

        <Section titre="Article 7 — Responsabilité">
          <p>
            Enit est un outil de gestion. L&apos;utilisateur est seul responsable
            de la conformité de ses devis, factures et déclarations fiscales à la
            réglementation applicable. Enit ne fournit pas de conseil
            juridique, fiscal ou comptable.
          </p>
        </Section>

        <Section titre="Article 8 — Droit applicable et litiges">
          <p>
            Les présentes CGV sont soumises au droit français.
            En cas de litige, une résolution amiable sera recherchée en priorité.
            À défaut, le Tribunal de Commerce de [ville] sera seul compétent.
          </p>
          <p className="mt-2">
            Conformément à l&apos;article L.616-1 du Code de la consommation,
            les consommateurs peuvent recourir gratuitement à un médiateur :
            [nom du médiateur et lien].
          </p>
        </Section>

        <div className="flex flex-wrap gap-4 pt-4 text-sm">
          <a href="/mentions-legales" className="text-[#0F172A] underline">Mentions légales</a>
          <a href="/confidentialite" className="text-[#0F172A] underline">Politique de confidentialité</a>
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