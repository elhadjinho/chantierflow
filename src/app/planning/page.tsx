"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";

type Chantier = {
    id:string;
    nom: string;
    clientNom: string;
    adresse: string;
    dateDebut: string;
    dateFin:string;
    budget: number;
    avancement: number;
    statut: string;

};

const COULEURS_STATUT: Record<string, { bg: string; text: string; bord: string}> = {
    "A planifier": {bg: "#EBF0E8", text: "#2C4A3E", bord: "#B8D0B7"},
    "En cours":    { bg: "#D4EDDA", text: "#155724", bord: "#71C98D" },
    "En pause":    { bg: "#FFF3CD", text: "#856404", bord: "#FFD966" },
    "Terminer":    { bg: "#D1ECF1", text: "#0C5460", bord: "#7DD3DA" },
    "Annuler":     { bg: "#F8D7DA", text: "#721C24", bord: "#F5A5AB" },
};

const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MOIS_NOMS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

function dateISO(d:Date): string {
    return d.toISOString().slice(0,10);
}

function premierJourMois(annee: number, mois: number): Date {
    return new Date(annee,mois,1);
}
function dernierJourMois(annee: number, mois: number): Date {
  return new Date(annee, mois + 1, 0);
}

// Lundi de la semaine contenant cette date
function lundiDeSemaine(d: Date): Date {
  const clone = new Date(d);
  const jour = clone.getDay();
  const diff = jour === 0 ? -6 : 1 - jour;
  clone.setDate(clone.getDate() + diff);
  return clone;
}

async function appelApi<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  const json = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error((json as { error?: string }).error ?? "Erreur.");
  return json;
}

export default function PlanningPage() {
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [charge, setCharge]       = useState(false);
  const [erreur, setErreur]       = useState("");
  const [vue, setVue]             = useState<"calendrier" | "gantt" | "liste">("calendrier");

  // ✅ FIX : lazy init — new Date() s'exécute uniquement côté client, pas au prerender
  const [annee, setAnnee]             = useState<number>(() => new Date().getFullYear());
  const [mois, setMois]               = useState<number>(() => new Date().getMonth());
  const [aujourdHui, setAujourdHui]   = useState<Date>(() => new Date());
  // ✅ FIX : synchronise aujourdHui après hydratation (évite le mismatch SSR/client)
  useEffect(() => {
    setAujourdHui(new Date());
  }, [])

  useEffect(() => {
    appelApi<{ chantiers: Chantier[] }>("/api/chantiers")
      .then(({ chantiers: liste }) => setChantiers(liste))
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setCharge(true));
  }, []);

  function moisPrecedent() {
    if (mois === 0) { setMois(11); setAnnee(a => a - 1); }
    else setMois(m => m - 1);
  }

  function moisSuivant() {
    if (mois === 11) { setMois(0); setAnnee(a => a + 1); }
    else setMois(m => m + 1);
  }
    function allerAujourdhui() {
    const now = new Date();
    setAnnee(now.getFullYear());
    setMois(now.getMonth());
  }


  // Chantiers avec dates valides
  const chantiersAvecDates = useMemo(() =>
    chantiers.filter(c => c.dateDebut && c.dateFin && c.dateFin >= c.dateDebut),
    [chantiers]
  );

  // Chantiers du mois affiché
  const chantiersduMois = useMemo(() => {
    const debut = dateISO(premierJourMois(annee, mois));
    const fin   = dateISO(dernierJourMois(annee, mois));
    return chantiersAvecDates.filter(c =>
      c.dateDebut <= fin && c.dateFin >= debut
    );
  }, [chantiersAvecDates, annee, mois]);

  // Construction du calendrier mensuel
  const semaines = useMemo(() => {
    const premier = premierJourMois(annee, mois);
    const dernier = dernierJourMois(annee, mois);
    const lundi   = lundiDeSemaine(premier);

    const jours: Date[] = [];
    const curseur = new Date(lundi);
    while (curseur <= dernier || jours.length % 7 !== 0) {
      jours.push(new Date(curseur));
      curseur.setDate(curseur.getDate() + 1);
      if (jours.length > 42) break;
    }

    const result: Date[][] = [];
    for (let i = 0; i < jours.length; i += 7) {
      result.push(jours.slice(i, i + 7));
    }
    return result;
  }, [annee, mois]);

  // Chantiers actifs un jour donné
  function chantiersJour(jour: Date): Chantier[] {
    const iso = dateISO(jour);
    return chantiersduMois.filter(c => c.dateDebut <= iso && c.dateFin >= iso);
  }

  const euro = (n: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  // Vue Gantt : jours du mois
  const joursGantt = useMemo(() => {
    const jours: Date[] = [];
    const curseur = new Date(premierJourMois(annee, mois));
    const fin = dernierJourMois(annee, mois);
    while (curseur <= fin) {
      jours.push(new Date(curseur));
      curseur.setDate(curseur.getDate() + 1);
    }
    return jours;
  }, [annee, mois]);

  const nbJours = joursGantt.length;

  function positionGantt(chantier: Chantier): { debut: number; largeur: number } {
    const premierISO = dateISO(premierJourMois(annee, mois));
    const dernierISO = dateISO(dernierJourMois(annee, mois));

    const debutEffectif = chantier.dateDebut < premierISO ? premierISO : chantier.dateDebut;
    const finEffective  = chantier.dateFin   > dernierISO ? dernierISO : chantier.dateFin;

    const indexDebut = joursGantt.findIndex(j => dateISO(j) === debutEffectif);
    const indexFin   = joursGantt.findIndex(j => dateISO(j) === finEffective);

    const debut   = (indexDebut / nbJours) * 100;
    const largeur = ((indexFin - indexDebut + 1) / nbJours) * 100;

    return { debut: Math.max(0, debut), largeur: Math.max(1, largeur) };
  }
  const aujourdHuiISO = dateISO(aujourdHui);
  if (!charge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F0]">
        <p className="text-sm text-[#687771]">Chargement du planning…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F0] p-4 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* En-tête */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#1A2E28]">Planning</h1>
            <p className="mt-1 text-sm text-[#5A6E65]">
              {chantiersAvecDates.length} chantier{chantiersAvecDates.length > 1 ? "s" : ""} avec dates planifiées
            </p>
          </div>
          <Link
            href="/chantiers"
            className="rounded-xl border border-[#DCE3DA] bg-white px-4 py-2.5 text-sm font-semibold text-[#304D45] hover:bg-[#EBF0E8]"
          >
            + Nouveau chantier
          </Link>
        </div>

        {erreur && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreur}
          </div>
        )}

        {/* Contrôles */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Navigation mois */}
          <div className="flex items-center gap-3">
            <button
              onClick={moisPrecedent}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE3DA] bg-white text-[#304D45] hover:bg-[#EBF0E8]"
            >
              ‹
            </button>
            <span className="min-w-[160px] text-center text-base font-bold text-[#1A2E28]">
              {MOIS_NOMS[mois]} {annee}
            </span>
            <button
              onClick={moisSuivant}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE3DA] bg-white text-[#304D45] hover:bg-[#EBF0E8]"
            >
              ›
            </button>
            <button
              onClick={allerAujourdhui}
              className="rounded-xl border border-[#DCE3DA] bg-white px-4 py-2 text-sm font-medium text-[#304D45] hover:bg-[#EBF0E8]"
            >
              Aujourd'hui
            </button>
          </div>

          {/* Sélecteur de vue */}
          <div className="flex rounded-xl border border-[#DCE3DA] bg-white p-1 gap-1">
            {(["calendrier", "gantt", "liste"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setVue(v)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize transition ${
                  vue === v
                    ? "bg-[#173D3A] text-white"
                    : "text-[#5A6E65] hover:bg-[#EBF0E8]"
                }`}
              >
                {v === "calendrier" ? "📅 Calendrier" : v === "gantt" ? "📊 Gantt" : "📋 Liste"}
              </button>
            ))}
          </div>
        </div>

        {/* ==================== VUE CALENDRIER ==================== */}
        {vue === "calendrier" && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white overflow-hidden">
            {/* En-têtes jours */}
            <div className="grid grid-cols-7 border-b border-[#E6E8DF]">
              {JOURS.map((j) => (
                <div
                  key={j}
                  className="py-3 text-center text-xs font-bold uppercase tracking-wider text-[#9AA8A2]"
                >
                  {j}
                </div>
              ))}
            </div>

            {/* Semaines */}
            {semaines.map((semaine, si) => (
              <div key={si} className="grid grid-cols-7 border-b border-[#E6E8DF] last:border-0">
                {semaine.map((jour, ji) => {
                  const estMoisCourant = jour.getMonth() === mois;
                  const estAujourdhui   = dateISO(jour) === aujourdHuiISO;
                  const chantiersDuJour = chantiersJour(jour);

                  return (
                    <div
                      key={ji}
                      className={`min-h-[100px] border-r border-[#E6E8DF] p-2 last:border-0 ${
                        !estMoisCourant ? "bg-[#FAFAF8]" : ""
                      }`}
                    >
                      <div className="mb-1 flex justify-end">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                            estAujourdhui
                              ? "bg-[#173D3A] text-white"
                              : estMoisCourant
                              ? "text-[#1A2E28]"
                              : "text-[#C0C8C4]"
                          }`}
                        >
                          {jour.getDate()}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {chantiersDuJour.slice(0, 3).map((c) => {
                          const couleur = COULEURS_STATUT[c.statut] ?? COULEURS_STATUT["A planifier"];
                          const isDebut = dateISO(jour) === c.dateDebut;
                          const isFin   = dateISO(jour) === c.dateFin;
                          return (
                            <div
                              key={c.id}
                              title={`${c.nom} · ${c.clientNom}`}
                              className="truncate rounded px-1.5 py-0.5 text-xs font-medium"
                              style={{
                                background: couleur.bg,
                                color:      couleur.text,
                                borderLeft: isDebut ? `3px solid ${couleur.bord}` : undefined,
                                opacity:    isFin ? 0.75 : 1,
                              }}
                            >
                              {isDebut ? "▶ " : ""}{c.nom}
                            </div>
                          );
                        })}
                        {chantiersDuJour.length > 3 && (
                          <div className="text-xs text-[#9AA8A2] pl-1">
                            +{chantiersDuJour.length - 3} autre{chantiersDuJour.length - 3 > 1 ? "s" : ""}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* ==================== VUE GANTT ==================== */}
        {vue === "gantt" && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white overflow-hidden">
            {chantiersduMois.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#687771]">
                Aucun chantier planifié sur {MOIS_NOMS[mois]} {annee}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px]">
                  <thead>
                    <tr className="border-b border-[#E6E8DF] bg-[#F4F6F0]">
                      <th className="w-48 px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-[#9AA8A2]">
                        Chantier
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-[#9AA8A2]">
                        {MOIS_NOMS[mois]} {annee}
                        <div className="mt-1 flex">
                          {joursGantt.filter((_, i) => i % 5 === 0 || i === 0).map((j) => (
                            <span
                              key={dateISO(j)}
                              className="text-xs text-[#9AA8A2]"
                              style={{ width: `${(5 / nbJours) * 100}%`, minWidth: 20 }}
                            >
                              {j.getDate()}
                            </span>
                          ))}
                        </div>
                      </th>
                      <th className="w-24 px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-[#9AA8A2]">
                        Avancement
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2ED]">
                    {chantiersduMois.map((c) => {
                      const couleur = COULEURS_STATUT[c.statut] ?? COULEURS_STATUT["A planifier"];
                      const { debut, largeur } = positionGantt(c);
                      const estMoisActuel = annee === aujourdHui.getFullYear() && mois === aujourdHui.getMonth();
                      const posAujourdhui = estMoisActuel
                        ? ((aujourdHui.getDate() - 1) / nbJours) * 100
                        : null;

                      return (
                        <tr key={c.id} className="hover:bg-[#FAFAF8]">
                          <td className="px-4 py-3">
                            <p className="truncate text-sm font-semibold text-[#1A2E28]">{c.nom}</p>
                            <p className="truncate text-xs text-[#9AA8A2]">{c.clientNom}</p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="relative h-8 rounded-lg bg-[#F0F2ED]">
                              {/* Ligne aujourd'hui */}
                              {posAujourdhui !== null && (
                                <div
                                  className="absolute top-0 bottom-0 w-px bg-rose-400 z-10"
                                  style={{ left: `${posAujourdhui}%` }}
                                />
                              )}
                              {/* Barre chantier */}
                              <div
                                className="absolute top-1 bottom-1 rounded-md flex items-center px-2 text-xs font-semibold truncate"
                                style={{
                                  left:       `${debut}%`,
                                  width:      `${largeur}%`,
                                  background: couleur.bg,
                                  color:      couleur.text,
                                  border:     `1px solid ${couleur.bord}`,
                                }}
                              >
                                {largeur > 10 ? c.nom : ""}
                              </div>
                            </div>
                            <div className="mt-1 flex justify-between text-xs text-[#9AA8A2]">
                              <span>{new Date(c.dateDebut).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</span>
                              <span>{new Date(c.dateFin).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="text-sm font-bold text-[#1A2E28]">{c.avancement} %</span>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#E6E8DF]">
                              <div
                                className="h-full rounded-full bg-[#173D3A]"
                                style={{ width: `${c.avancement}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================== VUE LISTE ==================== */}
        {vue === "liste" && (
          <div className="space-y-3">
            {chantiersAvecDates.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-12 text-center text-sm text-[#687771]">
                Aucun chantier avec des dates planifiées.{" "}
                <Link href="/chantiers" className="text-[#173D3A] underline">
                  Ajouter des dates
                </Link>
              </div>
            ) : (
              [...chantiersAvecDates]
                .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut))
                .map((c) => {
                  const couleur  = COULEURS_STATUT[c.statut] ?? COULEURS_STATUT["A planifier"];
                  const dateD    = new Date(c.dateDebut);
                  const dateF    = new Date(c.dateFin);
                  const nbJoursC = Math.ceil((dateF.getTime() - dateD.getTime()) / 86400000) + 1;
                  const maintenant = new Date();
                  const enRetard   = c.statut === "En cours" && dateF < maintenant && c.avancement < 100;

                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-[#E6E8DF] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-[#1A2E28]">{c.nom}</h3>
                            <span
                              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                              style={{ background: couleur.bg, color: couleur.text }}
                            >
                              {c.statut}
                            </span>
                            {enRetard && (
                              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                                ⚠️ En retard
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-[#5A6E65]">
                            {c.clientNom}{c.adresse ? ` · ${c.adresse}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-[#1A2E28]">{euro(c.budget)}</p>
                          <p className="text-xs text-[#9AA8A2]">budget</p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <div>
                          <p className="text-xs text-[#9AA8A2]">Début</p>
                          <p className="text-sm font-semibold text-[#1A2E28]">
                            {dateD.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#9AA8A2]">Fin prévue</p>
                          <p className={`text-sm font-semibold ${enRetard ? "text-rose-600" : "text-[#1A2E28]"}`}>
                            {dateF.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#9AA8A2]">Durée</p>
                          <p className="text-sm font-semibold text-[#1A2E28]">
                            {nbJoursC} jour{nbJoursC > 1 ? "s" : ""}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#9AA8A2]">Avancement</p>
                          <p className="text-sm font-semibold text-[#1A2E28]">{c.avancement} %</p>
                        </div>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E6E8DF]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width:      `${c.avancement}%`,
                            background: couleur.bord,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}

        {/* Légende */}
        <div className="flex flex-wrap gap-3">
          {Object.entries(COULEURS_STATUT).map(([statut, couleur]) => (
            <div key={statut} className="flex items-center gap-1.5">
              <div
                className="h-3 w-3 rounded-sm"
                style={{ background: couleur.bg, border: `1px solid ${couleur.bord}` }}
              />
              <span className="text-xs text-[#687771]">{statut}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-px bg-rose-400" />
            <span className="text-xs text-[#687771]">Aujourd'hui (Gantt)</span>
          </div>
        </div>

        {/* Chantiers sans dates */}
        {chantiers.filter(c => !c.dateDebut || !c.dateFin).length > 0 && (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5">
            <p className="text-sm font-semibold text-[#1A2E28]">
              ⚠️ {chantiers.filter(c => !c.dateDebut || !c.dateFin).length} chantier{chantiers.filter(c => !c.dateDebut || !c.dateFin).length > 1 ? "s" : ""} sans dates planifiées
            </p>
            <ul className="mt-3 space-y-1">
              {chantiers
                .filter(c => !c.dateDebut || !c.dateFin)
                .slice(0, 5)
                .map(c => (
                  <li key={c.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[#5A6E65]">{c.nom} · {c.clientNom}</span>
                    <Link
                      href="/chantiers"
                      className="text-xs text-[#173D3A] underline hover:no-underline"
                    >
                      Ajouter les dates
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        )}

      </div>
    </div>
  );
}