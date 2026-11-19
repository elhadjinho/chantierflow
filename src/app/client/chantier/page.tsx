"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";

type ChantierPublic = {
  nom: string;
  adresse: string;
  dateDebut: string;
  dateFin: string;
  budget: number | null;
  avancement: number | null;
  statut: string;
  description: string;
  clientNom: string;
};

type Entreprise = {
  nom: string;
  telephone: string;
  email: string;
  couleur: string;
  adresse: string;
  ville: string;
};

type Facture = {
  numero: string;
  date: string;
  montant: number;
  statut: string;
};

type Pointage = {
  date: string;
  heures: number;
  description: string;
  userNom: string;
};

type DonnéesPage = {
  chantier: ChantierPublic;
  entreprise: Entreprise;
  factures: Facture[];
  totalHeures: number | null;
  pointages: Pointage[];
  options: { avancement: boolean; factures: boolean };
};

const STATUT_COULEUR: Record<string, { bg: string; text: string }> = {
  "A planifier": { bg: "#F1F5F9", text: "#1E293B" },
  "En cours":    { bg: "#D4EDDA", text: "#155724" },
  "En pause":    { bg: "#FFF3CD", text: "#856404" },
  "Terminer":    { bg: "#D1ECF1", text: "#0C5460" },
  "Annuler":     { bg: "#F8D7DA", text: "#721C24" },
};

const STATUT_FACTURE: Record<string, { bg: string; text: string; label: string }> = {
  "À payer":   { bg: "#FFF3CD", text: "#856404", label: "À payer" },
  "Payée":     { bg: "#D4EDDA", text: "#155724", label: "Payée ?" },
  "En retard": { bg: "#F8D7DA", text: "#721C24", label: "En retard" },
};

const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);

function formatDate(iso: string) {
  if (!iso) return "?";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function TableauDeBordClientContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [données, setDonnées]   = useState<DonnéesPage | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur]         = useState("");

  useEffect(() => {
    if (!token) {
      setErreur("Lien invalide.");
      setChargement(false);
      return;
    }

    fetch(`/api/client/chantier?token=${token}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data: DonnéesPage & { error?: string }) => {
        if (data.error) { setErreur(data.error); return; }
        setDonnées(data);
      })
      .catch(() => setErreur("Impossible de charger les informations."))
      .finally(() => setChargement(false));
  }, [token]);

  if (chargement) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
        <p className="text-sm text-[#687771]">Chargement?</p>
      </div>
    );
  }

  if (erreur) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7] p-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-10 text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-3xl">
            ??
          </div>
          <h1 className="text-xl font-bold text-[#0F172A]">Lien invalide</h1>
          <p className="mt-3 text-sm text-[#687771]">{erreur}</p>
        </div>
      </div>
    );
  }

  if (!données) return null;

  const { chantier, entreprise, factures, totalHeures, pointages, options } = données;
  const couleur = entreprise.couleur;
  const statutStyle = STATUT_COULEUR[chantier.statut] ?? STATUT_COULEUR["A planifier"];

  const totalFactures = factures.reduce((s, f) => s + f.montant, 0);
  const totalPaye     = factures
    .filter((f) => f.statut === "Payée")
    .reduce((s, f) => s + f.montant, 0);
  const resteAPayer = totalFactures - totalPaye;

  return (
    <div className="min-h-screen bg-[#F4F5F7]">

      {/* Header entreprise */}
      <header
        className="px-6 py-8 text-white"
        style={{ background: couleur }}
      >
        <div className="mx-auto max-w-2xl">
          <p className="text-sm font-semibold opacity-70 uppercase tracking-wider">
            Suivi de chantier
          </p>
          <h1 className="mt-2 text-2xl font-bold">{chantier.nom}</h1>
          {chantier.adresse && (
            <p className="mt-1 text-sm opacity-75">?? {chantier.adresse}</p>
          )}
          <div className="mt-4 flex items-center gap-3">
            <span
              className="rounded-full px-3 py-1 text-xs font-bold"
              style={{ background: "rgba(255,255,255,.15)", color: "#fff" }}
            >
              {chantier.statut}
            </span>
            {chantier.clientNom && (
              <span className="text-sm opacity-70">
                Client : {chantier.clientNom}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">

        {/* Avancement */}
        {options.avancement && chantier.avancement !== null && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-[#0F172A]">Avancement du chantier</h2>
              <span className="text-2xl font-bold text-[#0F172A]">
                {chantier.avancement} %
              </span>
            </div>

            <div className="h-4 overflow-hidden rounded-full bg-[#F1F5F9]">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width:      `${chantier.avancement}%`,
                  background: couleur,
                }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-[#94A3B8]">Date de début</p>
                <p className="font-semibold text-[#0F172A]">
                  {formatDate(chantier.dateDebut)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#94A3B8]">Date de fin prévue</p>
                <p className="font-semibold text-[#0F172A]">
                  {formatDate(chantier.dateFin)}
                </p>
              </div>
            </div>

            {totalHeures !== null && totalHeures > 0 && (
              <div className="mt-4 rounded-xl bg-[#F4F5F7] px-4 py-3">
                <p className="text-xs text-[#94A3B8]">Heures de travail enregistrées</p>
                <p className="text-lg font-bold text-[#0F172A]">{totalHeures}h</p>
              </div>
            )}
          </div>
        )}

        {/* Description */}
        {chantier.description && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <h2 className="mb-3 font-bold text-[#0F172A]">Description</h2>
            <p className="text-sm leading-relaxed text-[#475569]">
              {chantier.description}
            </p>
          </div>
        )}

        {/* Journal des travaux */}
        {options.avancement && pointages.length > 0 && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <h2 className="mb-4 font-bold text-[#0F172A]">
              Dernières interventions
            </h2>
            <ul className="space-y-3">
              {pointages.map((p, i) => (
                <li key={i} className="flex gap-4">
                  <div className="shrink-0 text-center w-14">
                    <div className="text-base font-bold text-[#0F172A]">
                      {new Date(p.date).toLocaleDateString("fr-FR", { day: "2-digit" })}
                    </div>
                    <div className="text-xs text-[#94A3B8] capitalize">
                      {new Date(p.date).toLocaleDateString("fr-FR", { month: "short" })}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 rounded-xl bg-[#F4F5F7] px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {p.userNom}
                      </span>
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold"
                        style={{
                          background: "rgba(23,61,58,.1)",
                          color: couleur,
                        }}
                      >
                        {p.heures}h
                      </span>
                    </div>
                    {p.description && (
                      <p className="mt-1 text-xs text-[#475569]">{p.description}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Factures */}
        {options.factures && factures.length > 0 && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <h2 className="mb-4 font-bold text-[#0F172A]">Factures</h2>

            {/* Résumé financier */}
            <div className="mb-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F4F5F7] p-3 text-center">
                <p className="text-xs text-[#94A3B8]">Total</p>
                <p className="mt-1 text-base font-bold text-[#0F172A]">
                  {euro(totalFactures)}
                </p>
              </div>
              <div className="rounded-xl bg-[#D4EDDA] p-3 text-center">
                <p className="text-xs text-[#155724]">Payé</p>
                <p className="mt-1 text-base font-bold text-[#155724]">
                  {euro(totalPaye)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FFF3CD] p-3 text-center">
                <p className="text-xs text-[#856404]">Reste</p>
                <p className="mt-1 text-base font-bold text-[#856404]">
                  {euro(resteAPayer)}
                </p>
              </div>
            </div>

            <ul className="divide-y divide-[#F0F2ED]">
              {factures.map((f) => {
                const style =
                  STATUT_FACTURE[f.statut] ?? STATUT_FACTURE["À payer"];
                return (
                  <li
                    key={f.numero}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {f.numero}
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        {formatDate(f.date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-[#0F172A]">
                        {euro(f.montant)}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{ background: style.bg, color: style.text }}
                      >
                        {style.label}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Contact entreprise */}
        <div
          className="rounded-2xl p-6 text-white"
          style={{ background: couleur }}
        >
          <h2 className="mb-3 font-bold">Une question ?</h2>
          <p className="text-sm opacity-80 mb-4">
            Contactez directement {entreprise.nom} :
          </p>
          <div className="space-y-2">
            {entreprise.telephone && (
              <a
                href={`tel:${entreprise.telephone}`}
                className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold hover:bg-white/20"
              >
                ?? {entreprise.telephone}
              </a>
            )}
            {entreprise.email && (
              <a
                href={`mailto:${entreprise.email}`}
                className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold hover:bg-white/20"
              >
                ?? {entreprise.email}
              </a>
            )}
          </div>
          {(entreprise.adresse || entreprise.ville) && (
            <p className="mt-4 text-xs opacity-60">
              ?? {[entreprise.adresse, entreprise.ville].filter(Boolean).join(", ")}
            </p>
          )}
        </div>

        <p className="text-center text-xs text-[#94A3B8]">
          Suivi généré par <strong>Enit</strong> ·{" "}
          <a
            href="/"
            className="underline hover:no-underline"
          >
            enit.fr
          </a>
        </p>
      </main>
    </div>
  );
}
export default function TableauDeBordClientPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
          <p className="text-sm text-[#687771]">Chargement...</p>
        </div>
      }
    >
      <TableauDeBordClientContent />
    </Suspense>
  );
}