"use client";

import { useEffect, useState } from "react";

type Alerte = { niveau: "danger" | "attention"; message: string };
type Niveau = "perte" | "faible" | "bon" | "inconnu";

type Chantier = {
  id: string;
  nom: string;
  clientNom: string;
  statut: string;
  budget: number;
  avancement: number;
  caNetHt: number;
  coutDepenses: number;
  coutMainOeuvre: number;
  coutTotal: number;
  marge: number;
  margePct: number | null;
  encaisse: number;
  resteAEncaisser: number;
  heures: number;
  consommationPct: number | null;
  devisEnAttenteHt: number;
  niveau: Niveau;
  alertes: Alerte[];
};

type Totaux = {
  caNetHt: number;
  coutTotal: number;
  marge: number;
  margePct: number | null;
  encaisse: number;
  resteAEncaisser: number;
  nbEnPerte: number;
  nbAvecAlerte: number;
};

type Filtre = "tous" | "alertes" | "perte" | "en-cours";

const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const pct = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} %`;

const BADGE: Record<Niveau, { libelle: string; classe: string }> = {
  perte: { libelle: "En perte", classe: "bg-rose-50 text-rose-700 border-rose-200" },
  faible: { libelle: "Marge faible", classe: "bg-amber-50 text-amber-700 border-amber-200" },
  bon: { libelle: "Rentable", classe: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  inconnu: { libelle: "Non facturé", classe: "bg-slate-100 text-slate-600 border-slate-200" },
};

const COULEUR_MARGE: Record<Niveau, string> = {
  perte: "text-rose-700",
  faible: "text-amber-700",
  bon: "text-emerald-700",
  inconnu: "text-[#334155]",
};

function Barre({ libelle, valeur, couleur }: { libelle: string; valeur: number; couleur: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-[#475569]">
        <span>{libelle}</span>
        <span className="font-semibold">{pct(valeur)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#E6E8DF]" role="presentation">
        <div className={`h-full rounded-full ${couleur}`} style={{ width: `${Math.max(0, Math.min(100, valeur))}%` }} />
      </div>
    </div>
  );
}

export default function RentabilitePage() {
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [totaux, setTotaux] = useState<Totaux | null>(null);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");

  useEffect(() => {
    let actif = true;
    async function charger() {
      try {
        const r = await fetch("/api/rentabilite", { cache: "no-store" });
        const json = (await r.json()) as { chantiers?: Chantier[]; totaux?: Totaux; error?: string };
        if (!r.ok) throw new Error(json.error ?? "Chargement impossible.");
        if (!actif) return;
        setChantiers(json.chantiers ?? []);
        setTotaux(json.totaux ?? null);
      } catch (e) {
        if (actif) setErreur(e instanceof Error ? e.message : "Chargement impossible.");
      } finally {
        if (actif) setCharge(true);
      }
    }
    void charger();
    return () => { actif = false; };
  }, []);

  if (!charge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
        <p className="text-sm text-[#687771]">Calcul en cours…</p>
      </div>
    );
  }

  const visibles = chantiers.filter((c) => {
    if (filtre === "alertes") return c.alertes.length > 0;
    if (filtre === "perte") return c.niveau === "perte";
    if (filtre === "en-cours") return c.statut === "En cours";
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F4F5F7] p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Rentabilité des chantiers</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Marge = facturé HT − dépenses HT − main-d&apos;œuvre (heures pointées × taux horaire). Hors frais généraux.
          </p>
        </div>

        {erreur && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreur}
          </div>
        )}

        {totaux && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">Facturé net (HT)</p>
                <p className="mt-1 text-xl font-bold text-[#0F172A]">{euro(totaux.caNetHt)}</p>
              </div>
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">Coûts directs</p>
                <p className="mt-1 text-xl font-bold text-[#0F172A]">{euro(totaux.coutTotal)}</p>
              </div>
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">Marge</p>
                <p className={`mt-1 text-xl font-bold ${totaux.marge < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                  {euro(totaux.marge)}
                  {totaux.margePct !== null && (
                    <span className="ml-2 text-sm font-semibold">({pct(totaux.margePct)})</span>
                  )}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">Reste à encaisser (TTC)</p>
                <p className="mt-1 text-xl font-bold text-amber-700">{euro(totaux.resteAEncaisser)}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#475569]">
                {totaux.nbEnPerte > 0 && (
                  <span className="mr-3 font-semibold text-rose-700">
                    {totaux.nbEnPerte} chantier{totaux.nbEnPerte > 1 ? "s" : ""} en perte
                  </span>
                )}
                {totaux.nbAvecAlerte} chantier{totaux.nbAvecAlerte > 1 ? "s" : ""} avec alerte
              </p>
              <select
                value={filtre}
                onChange={(e) => setFiltre(e.target.value as Filtre)}
                aria-label="Filtrer les chantiers"
                className="rounded-xl border border-[#DCE3DA] bg-white px-4 py-2 text-sm text-[#203B38]"
              >
                <option value="tous">Tous les chantiers</option>
                <option value="alertes">Avec alertes</option>
                <option value="perte">En perte</option>
                <option value="en-cours">En cours</option>
              </select>
            </div>
          </>
        )}

        {!erreur && chantiers.length === 0 && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-12 text-center text-sm text-[#687771]">
            Aucun chantier. Créez un chantier pour suivre sa rentabilité.
          </div>
        )}

        {chantiers.length > 0 && visibles.length === 0 && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-8 text-center text-sm text-[#687771]">
            Aucun chantier ne correspond à ce filtre.
          </div>
        )}

        <div className="space-y-4">
          {visibles.map((c) => {
            const badge = BADGE[c.niveau];
            return (
              <article key={c.id} className="rounded-2xl border border-[#E6E8DF] bg-white p-5" aria-label={c.nom}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A]">{c.nom}</h2>
                    <p className="text-xs text-[#687771]">
                      {c.clientNom || "Sans client"} · {c.statut}
                    </p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${badge.classe}`}>
                    {badge.libelle}
                  </span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-[#687771]">Marge</p>
                    <p className={`text-lg font-bold ${COULEUR_MARGE[c.niveau]}`}>
                      {euro(c.marge)}
                      {c.margePct !== null && (
                        <span className="ml-1 text-xs font-semibold">({pct(c.margePct)})</span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#687771]">Facturé HT</p>
                    <p className="text-lg font-bold text-[#0F172A]">{euro(c.caNetHt)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#687771]">Coûts</p>
                    <p className="text-lg font-bold text-[#0F172A]">{euro(c.coutTotal)}</p>
                    <p className="text-xs text-[#687771]">
                      dépenses {euro(c.coutDepenses)} · main-d&apos;œuvre {euro(c.coutMainOeuvre)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#687771]">Encaissé / reste (TTC)</p>
                    <p className="text-lg font-bold text-[#0F172A]">
                      {euro(c.encaisse)} <span className="text-sm font-medium text-[#687771]">/ {euro(c.resteAEncaisser)}</span>
                    </p>
                  </div>
                </div>

                {c.consommationPct !== null && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Barre
                      libelle={`Budget consommé (${euro(c.coutTotal)} sur ${euro(c.budget)})`}
                      valeur={c.consommationPct}
                      couleur={c.consommationPct > 100 ? "bg-rose-500" : c.consommationPct >= 80 ? "bg-amber-500" : "bg-emerald-500"}
                    />
                    <Barre libelle="Avancement du chantier" valeur={c.avancement} couleur="bg-slate-500" />
                  </div>
                )}

                {c.devisEnAttenteHt > 0 && (
                  <p className="mt-3 text-xs text-[#687771]">
                    {euro(c.devisEnAttenteHt)} HT de devis en attente de réponse sur ce chantier.
                  </p>
                )}

                {c.alertes.length > 0 && (
                  <ul className="mt-4 space-y-2" aria-label="Alertes">
                    {c.alertes.map((a, i) => (
                      <li
                        key={i}
                        className={`rounded-xl border px-3 py-2 text-sm ${
                          a.niveau === "danger"
                            ? "border-rose-200 bg-rose-50 text-rose-800"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {a.message}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
