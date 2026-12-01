
"use client";

import { useEffect, useMemo, useState } from "react";

type LigneDevis = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
};

type Facture = {
  id: string;
  numero: string;
  devisId: string;
  devisNumero: string;
  clientId: number;
  clientNom: string;
  date: string;
  montant: number;
  statut: "À payer" | "Payée" | "En retard";
  lignes: LigneDevis[];
};

type Paiement = {
  id: string;
  factureId: string;
  factureNumero: string;
  clientNom: string;
  montant: number;
  date: string;
  mode: "Virement" | "Espèces" | "Chèque" | "Carte bancaire" | "Autre";
  reference: string;
};

type Depense = {
  id: string;
  chantierId: string;
  chantierNom: string;
  description: string;
  categorie:
    | "Matériaux"
    | "Main-d’œuvre"
    | "Transport"
    | "Location de matériel"
    | "Sous-traitance"
    | "Autre";
  fournisseur: string;
  montant: number;
  date: string;
  reference: string;
};

type Chantier = {
  id: string;
  nom: string;
  clientNom?: string;
  budget: number;
  statut: string;
  avancement: number;
  dateDebut?: string;
  dateFin?: string;
};

type MoisRapport = {
  cle: string;
  libelle: string;
  encaissements: number;
  depenses: number;
  resultat: number;
};


const euros = (montant: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(montant);

const nombre = (valeur: number) =>
  new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(valeur);

const montantValide = (valeur: unknown): number => {
  const resultat = Number(valeur);
  return Number.isFinite(resultat) ? resultat : 0;
};

const carte =
  "rounded-2xl border border-[#e7e6de] bg-white p-5 shadow-sm";

const bouton =
  "rounded-xl border border-[#deded5] bg-white px-4 py-2.5 text-sm font-medium text-[#344b45] transition hover:bg-[#f4f4ee]";

// Lit une liste depuis l'API ; renvoie null si la requête échoue.
async function lireApi<T>(url: string, champ: string): Promise<T[] | null> {
  try {
    const reponse = await fetch(url, { cache: "no-store" });
    if (!reponse.ok) return null;

    const contenu = (await reponse.json()) as Record<string, unknown>;
    const liste = contenu[champ];

    return Array.isArray(liste) ? (liste as T[]) : null;
  } catch {
    return null;
  }
}

function normaliserStatut(statut: unknown): Facture["statut"] {
  const valeur = String(statut ?? "").trim();

  if (valeur === "Payée") {
    return "Payée";
  }

  if (valeur === "À payer") {
    return "À payer";
  }

  if (valeur === "En retard") return "En retard";

  return "À payer";
}

export default function RapportsPage() {
  const [factures, setFactures] = useState<Facture[]>([]);
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [depenses, setDepenses] = useState<Depense[]>([]);
  const [chantiers, setChantiers] = useState<Chantier[]>([]);

  const [dateReference, setDateReference] = useState<Date | null>(null);
  const [ anneeSelectionnee, setAnneeSelectionnee] = useState<number>(2026)
  const [charge, setCharge] = useState(false);
  const [periode, setPeriode] = useState<"3" | "6" | "12">("6");
  const [onglet, setOnglet] = useState<"finances" | "chantiers">("finances");
  const [exportEnCours, setExportEnCours] = useState(false);
  //const anneeSelectionnee = dateReference?.getFullYear() ?? new Date().getFullYear();

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [facturesApi, paiementsApi, depensesApi, chantiersApi] =
          await Promise.all([
            lireApi<Facture>("/api/factures", "factures"),
            lireApi<Paiement>("/api/paiements", "paiements"),
            lireApi<Depense>("/api/depenses", "depenses"),
            lireApi<Chantier>("/api/chantiers", "chantiers"),
          ]);

        if (!actif) return;

        //setDateReference(new Date());
        const maintenant = new Date();
        setDateReference(maintenant);
        setAnneeSelectionnee(maintenant.getFullYear());

        setFactures(
          (facturesApi ?? []).map((facture) => ({
            ...facture,
            statut: normaliserStatut(facture.statut),
            montant: montantValide(facture.montant),
            lignes: Array.isArray(facture.lignes) ? facture.lignes : [],
          }))
        );

        setPaiements(
          (paiementsApi ?? []).map((paiement) => ({
            ...paiement,
            montant: montantValide(paiement.montant),
            date: String(paiement.date ?? ""),
          }))
        );

        setDepenses(
          (depensesApi ?? []).map((depense) => ({
            ...depense,
            montant: montantValide(depense.montant),
            date: String(depense.date ?? ""),
            categorie: depense.categorie || "Autre",
          }))
        );

        setChantiers(
          (chantiersApi ?? []).map((chantier) => ({
            ...chantier,
            budget: montantValide(chantier.budget),
          }))
        );
      } catch (error) {
        console.error("Erreur lors du chargement des rapports :", error);
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();

    return () => {
      actif = false;
    };
  }, []);

  async function exporterFEC(annee: number){
    if (exportEnCours) return;
    setExportEnCours(true);
    try {
      const reponse = await fetch(`/api/export/fec?annee=${annee}`,{
        cache: "no-store",
      });

      if(!reponse.ok){
        const json = await reponse.json() as { error?: string};
        throw new Error(json.error ?? "Erreur d'export.");
      }
      const blob = await reponse.blob();
      const nomFichier = reponse.headers
        .get("Content-Disposition")
        ?.match(/filename="([^"]+)"/)?.[1] ?? `FEC${annee}.txt`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomFichier;
      a.click();
      URL.revokeObjectURL(url);
    }catch(error){
      alert(error instanceof Error ? error.message : "Erreur d'export FEC.");
    } finally{
      setExportEnCours(false);
    }
  }
  const [excelEnCours, setExcelEnCours] = useState(false);

  async function exporterExcel(annee: number) {
    if (excelEnCours) return;
      setExcelEnCours(true);

    try {
      const reponse = await fetch(`/api/export/excel?annee=${annee}`, {
        cache: "no-store",
      });

      if (!reponse.ok) {
        const json = await reponse.json() as { error?: string };
        throw new Error(json.error ?? "Erreur d'export.");
      }

      const blob = await reponse.blob();
      const nomFichier =
        reponse.headers
          .get("Content-Disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? `Enit-${annee}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nomFichier;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Erreur d'export Excel.");
    } finally {
      setExcelEnCours(false);
    }
  }

  const debutPeriode = useMemo(() => {
    if (!dateReference) return null;

    const debut = new Date(dateReference);
    debut.setDate(1);
    debut.setHours(12, 0, 0, 0);
    debut.setMonth(debut.getMonth() - (Number(periode) - 1));

    return debut;
  }, [dateReference, periode]);

  const mois = useMemo<MoisRapport[]>(() => {
    if (!dateReference || !debutPeriode) return [];

    const resultat: MoisRapport[] = [];

    for (let index = 0; index < Number(periode); index++) {
      const date = new Date(debutPeriode);
      date.setMonth(debutPeriode.getMonth() + index);

      const annee = date.getFullYear();
      const numeroMois = String(date.getMonth() + 1).padStart(2, "0");
      const cle = `${annee}-${numeroMois}`;

      const libelle = date.toLocaleDateString("fr-FR", {
        month: "short",
        year: "2-digit",
      });

      const encaissements = paiements
        .filter((paiement) => paiement.date?.slice(0, 7) === cle)
        .reduce(
          (total, paiement) => total + montantValide(paiement.montant),
          0
        );

      const depensesMois = depenses
        .filter((depense) => depense.date?.slice(0, 7) === cle)
        .reduce(
          (total, depense) => total + montantValide(depense.montant),
          0
        );

      resultat.push({
        cle,
        libelle,
        encaissements,
        depenses: depensesMois,
        resultat: encaissements - depensesMois,
      });
    }

    return resultat;
  }, [dateReference, debutPeriode, periode, paiements, depenses]);

  const statistiques = useMemo(() => {
    const totalFactures = factures.reduce(
      (total, facture) => total + montantValide(facture.montant),
      0
    );

    const totalEncaisse = paiements.reduce(
      (total, paiement) => total + montantValide(paiement.montant),
      0
    );

    const totalDepenses = depenses.reduce(
      (total, depense) => total + montantValide(depense.montant),
      0
    );

    const facturesPayees = factures.filter(
      (facture) => facture.statut === "Payée"
    );

    const facturesEnAttente = factures.filter(
      (facture) => facture.statut === "À payer"
    );

    const facturesEnRetard = factures.filter(
      (facture) => facture.statut === "En retard"
    );

    const montantEnAttente = facturesEnAttente.reduce(
      (total, facture) => total + montantValide(facture.montant),
      0
    );

    const montantEnRetard = facturesEnRetard.reduce(
      (total, facture) => total + montantValide(facture.montant),
      0
    );

    const budgetTotal = chantiers.reduce(
      (total, chantier) => total + montantValide(chantier.budget),
      0
    );

    const resultat = totalEncaisse - totalDepenses;

    return {
      totalFactures,
      totalEncaisse,
      totalDepenses,
      resultat,
      montantEnAttente,
      montantEnRetard,
      nombreFactures: factures.length,
      nombreFacturesPayees: facturesPayees.length,
      nombreFacturesEnAttente: facturesEnAttente.length,
      nombreFacturesEnRetard: facturesEnRetard.length,
      budgetTotal,
      nombreChantiers: chantiers.length,
    };
  }, [factures, paiements, depenses, chantiers]);

  const statistiquesPeriode = useMemo(() => {
    if (!debutPeriode) {
      return {
        encaissements: 0,
        depenses: 0,
        resultat: 0,
      };
    }

    const debut = [
      debutPeriode.getFullYear(),
      String(debutPeriode.getMonth() + 1).padStart(2, "0"),
    ].join("-");

    const encaissements = paiements
      .filter((paiement) => paiement.date?.slice(0, 7) >= debut)
      .reduce(
        (total, paiement) => total + montantValide(paiement.montant),
        0
      );

    const depensesPeriode = depenses
      .filter((depense) => depense.date?.slice(0, 7) >= debut)
      .reduce(
        (total, depense) => total + montantValide(depense.montant),
        0
      );

    return {
      encaissements,
      depenses: depensesPeriode,
      resultat: encaissements - depensesPeriode,
    };
  }, [debutPeriode, paiements, depenses]);

  const depensesParCategorie = useMemo(() => {
    const groupes = new Map<string, number>();

    depenses.forEach((depense) => {
      const categorie = depense.categorie || "Autre";

      groupes.set(
        categorie,
        (groupes.get(categorie) || 0) + montantValide(depense.montant)
      );
    });

    return [...groupes.entries()]
      .map(([categorie, montant]) => ({ categorie, montant }))
      .sort((a, b) => b.montant - a.montant);
  }, [depenses]);

  const depensesParChantier = useMemo(() => {
    return chantiers
      .map((chantier) => {
        const totalDepenses = depenses
          .filter((depense) => depense.chantierId === chantier.id)
          .reduce(
            (total, depense) => total + montantValide(depense.montant),
            0
          );

        const budget = montantValide(chantier.budget);
        const restant = budget - totalDepenses;
        const taux = budget > 0 ? (totalDepenses / budget) * 100 : 0;

        return {
          ...chantier,
          budget,
          totalDepenses,
          restant,
          taux,
        };
      })
      .sort((a, b) => b.totalDepenses - a.totalDepenses);
  }, [chantiers, depenses]);

  const plafondGraphique = Math.max(
    1,
    ...mois.flatMap((item) => [item.encaissements, item.depenses])
  );

  const exporterCSV = () => {
    const lignes = [
      ["Mois", "Encaissements", "Dépenses", "Résultat"],
      ...mois.map((item) => [
        item.libelle,
        String(item.encaissements),
        String(item.depenses),
        String(item.resultat),
      ]),
    ];

    const csv = lignes
      .map((ligne) =>
        ligne
          .map((cellule) => `"${String(cellule).replace(/"/g, '""')}"`)
          .join(";")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const lien = document.createElement("a");

    lien.href = url;
    lien.download = "enit-rapport-financier.csv";
    lien.click();

    URL.revokeObjectURL(url);
  };

  if (!charge) {
    return (
      <main className="min-h-screen bg-[#F7F5EF] p-8 text-[#0F172A]">
        Chargement des rapports...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F5EF] p-4 text-[#243b37] sm:p-7">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="mb-1 text-sm font-semibold uppercase tracking-[0.15em] text-[#789087]">
              Pilotage de l&apos;activité
            </p>

            <h1 className="text-3xl font-bold tracking-tight text-[#0F172A]">
              Rapports & analyses
            </h1>

            <p className="mt-2 text-sm text-[#718078]">
              Suivez les encaissements, les dépenses et la rentabilité de vos
              chantiers.
            </p>
          </div>

          <button onClick={exporterCSV} className={bouton}>
            ↓ Exporter le rapport CSV
          </button>

        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setOnglet("finances")}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${
                onglet === "finances"
                  ? "bg-[#0F172A] text-white"
                  : "border border-[#deded5] bg-white text-[#52675d]"
              }`}
            >
              Rapport financier
            </button>

            <button
              onClick={() => setOnglet("chantiers")}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${
                onglet === "chantiers"
                  ? "bg-[#0F172A] text-white"
                  : "border border-[#deded5] bg-white text-[#52675d]"
              }`}
            >
              Analyse des chantiers
            </button>
            <button
              onClick={() => void exporterFEC(anneeSelectionnee)}
              disabled={exportEnCours}
              className="flex items-center gap-2 rounded-xl border border-[#DCE3DA] bg-white px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                {exportEnCours ? "Export...":"📊 Export FEC" }
              </button>
              <button
                onClick={() => void exporterExcel(anneeSelectionnee)}
                disabled={excelEnCours}
                className="flex items-center gap-2 rounded-xl border border-[#DCE3DA] bg-white px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                {excelEnCours ? "Export?" : "?? Export Excel"}
              </button>
          </div>

          <label className="flex items-center gap-2 text-sm text-[#61756a]">
            Période :
            <select
              className="rounded-xl border border-[#deded5] bg-white px-3 py-2.5 font-medium text-[#29443d] outline-none"
              value={periode}
              onChange={(event) =>
                setPeriode(event.target.value as "3" | "6" | "12")
              }
            >
              <option value="3">3 derniers mois</option>
              <option value="6">6 derniers mois</option>
              <option value="12">12 derniers mois</option>
            </select>
          </label>
        </div>

        {onglet === "finances" ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className={carte}>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-[#718078]">Total facturé</p>
                  <span className="rounded-lg bg-[#F1F5F9] px-2 py-1 text-[#315b4e]">
                    ▤
                  </span>
                </div>
                <p className="mt-4 text-2xl font-bold text-[#0F172A]">
                  {euros(statistiques.totalFactures)}
                </p>
                <p className="mt-2 text-xs text-[#8a958e]">
                  {statistiques.nombreFactures} facture(s) enregistrée(s)
                </p>
              </div>

              <div className={carte}>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-[#718078]">Total encaissé</p>
                  <span className="rounded-lg bg-green-50 px-2 py-1 text-green-700">
                    €
                  </span>
                </div>
                <p className="mt-4 text-2xl font-bold text-[#267653]">
                  {euros(statistiques.totalEncaisse)}
                </p>
                <p className="mt-2 text-xs text-[#8a958e]">
                  {statistiques.nombreFacturesPayees} facture(s) marquée(s)
                  payée(s)
                </p>
              </div>

              <div className={carte}>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-[#718078]">Dépenses totales</p>
                  <span className="rounded-lg bg-orange-50 px-2 py-1 text-[#b56c42]">
                    ↘
                  </span>
                </div>
                <p className="mt-4 text-2xl font-bold text-[#b56c42]">
                  {euros(statistiques.totalDepenses)}
                </p>
                <p className="mt-2 text-xs text-[#8a958e]">
                  {depenses.length} dépense(s) enregistrée(s)
                </p>
              </div>

              <div className={carte}>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-[#718078]">
                    Résultat de trésorerie
                  </p>
                  <span className="rounded-lg bg-[#f2eee4] px-2 py-1 text-[#8b7042]">
                    ◈
                  </span>
                </div>
                <p
                  className={`mt-4 text-2xl font-bold ${
                    statistiques.resultat >= 0
                      ? "text-[#267653]"
                      : "text-red-600"
                  }`}
                >
                  {euros(statistiques.resultat)}
                </p>
                <p className="mt-2 text-xs text-[#8a958e]">
                  Encaissé moins dépenses enregistrées
                </p>
              </div>
            </section>

            <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
              <div className={carte}>
                <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">
                      Évolution financière
                    </h2>
                    <p className="mt-1 text-sm text-[#819087]">
                      Encaissements comparés aux dépenses par mois
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-[#6d7d73]">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#315e50]" />
                      Encaissements
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#d49a70]" />
                      Dépenses
                    </span>
                  </div>
                </div>

                {mois.length > 0 ? (
                  <div className="space-y-5">
                    {mois.map((item) => (
                      <div key={item.cle}>
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <span className="w-16 text-sm font-medium capitalize text-[#607269]">
                            {item.libelle}
                          </span>

                          <div className="flex flex-1 justify-end gap-3 text-xs">
                            <span className="font-semibold text-[#315e50]">
                              {euros(item.encaissements)}
                            </span>
                            <span className="font-semibold text-[#b87950]">
                              {euros(item.depenses)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="h-3 overflow-hidden rounded-full bg-[#f0f0e9]">
                            <div
                              className="h-full rounded-full bg-[#315e50] transition-all"
                              style={{
                                width: `${
                                  (item.encaissements / plafondGraphique) * 100
                                }%`,
                              }}
                            />
                          </div>

                          <div className="h-3 overflow-hidden rounded-full bg-[#f0f0e9]">
                            <div
                              className="h-full rounded-full bg-[#d49a70] transition-all"
                              style={{
                                width: `${
                                  (item.depenses / plafondGraphique) * 100
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-12 text-center text-sm text-[#819087]">
                    Les données mensuelles apparaîtront ici.
                  </p>
                )}
              </div>

              <div className={carte}>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Situation des factures
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Répartition selon leur statut
                </p>

                <div className="mt-6 space-y-5">
                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-[#5f7168]">Payées</span>
                      <span className="font-semibold text-[#267653]">
                        {statistiques.nombreFacturesPayees}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#f0f0e9]">
                      <div
                        className="h-full rounded-full bg-[#4c9470]"
                        style={{
                          width: `${
                            statistiques.nombreFactures > 0
                              ? (statistiques.nombreFacturesPayees /
                                  statistiques.nombreFactures) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-[#5f7168]">À payer</span>
                      <span className="font-semibold text-[#b87950]">
                        {statistiques.nombreFacturesEnAttente}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#f0f0e9]">
                      <div
                        className="h-full rounded-full bg-[#d49a70]"
                        style={{
                          width: `${
                            statistiques.nombreFactures > 0
                              ? (statistiques.nombreFacturesEnAttente /
                                  statistiques.nombreFactures) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-[#5f7168]">En retard</span>
                      <span className="font-semibold text-red-600">
                        {statistiques.nombreFacturesEnRetard}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#f0f0e9]">
                      <div
                        className="h-full rounded-full bg-red-500"
                        style={{
                          width: `${
                            statistiques.nombreFactures > 0
                              ? (statistiques.nombreFacturesEnRetard /
                                  statistiques.nombreFactures) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-7 space-y-3 border-t border-[#ecebe4] pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-[#718078]">
                      Montant à recevoir
                    </span>
                    <span className="font-bold text-[#b87950]">
                      {euros(statistiques.montantEnAttente)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-[#718078]">
                      Montant en retard
                    </span>
                    <span className="font-bold text-red-600">
                      {euros(statistiques.montantEnRetard)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid gap-6 xl:grid-cols-2">
              <div className={carte}>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Dépenses par catégorie
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Répartition de toutes les dépenses enregistrées
                </p>

                <div className="mt-5 space-y-4">
                  {depensesParCategorie.map((item) => {
                    const part =
                      statistiques.totalDepenses > 0
                        ? (item.montant / statistiques.totalDepenses) * 100
                        : 0;

                    return (
                      <div key={item.categorie}>
                        <div className="mb-2 flex justify-between gap-3 text-sm">
                          <span className="text-[#53675c]">
                            {item.categorie}
                          </span>
                          <span className="font-semibold text-[#29443d]">
                            {euros(item.montant)}
                          </span>
                        </div>

                        <div className="h-2.5 overflow-hidden rounded-full bg-[#f0f0e9]">
                          <div
                            className="h-full rounded-full bg-[#789b84]"
                            style={{ width: `${part}%` }}
                          />
                        </div>

                        <p className="mt-1 text-right text-xs text-[#929b94]">
                          {nombre(part)} %
                        </p>
                      </div>
                    );
                  })}

                  {depensesParCategorie.length === 0 && (
                    <p className="py-8 text-center text-sm text-[#819087]">
                      Aucune dépense enregistrée.
                    </p>
                  )}
                </div>
              </div>

              <div className={carte}>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Résultat de la période
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Synthèse sur les {periode} derniers mois
                </p>

                <div className="mt-6 space-y-5">
                  <div className="rounded-xl bg-[#f2f5ef] p-4">
                    <p className="text-sm text-[#718078]">
                      Encaissements de la période
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#267653]">
                      {euros(statistiquesPeriode.encaissements)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#fbf1e9] p-4">
                    <p className="text-sm text-[#8b745f]">
                      Dépenses de la période
                    </p>
                    <p className="mt-2 text-xl font-bold text-[#b87950]">
                      {euros(statistiquesPeriode.depenses)}
                    </p>
                  </div>

                  <div className="border-t border-[#ecebe4] pt-4">
                    <p className="text-sm text-[#718078]">
                      Résultat net de trésorerie
                    </p>
                    <p
                      className={`mt-2 text-2xl font-bold ${
                        statistiquesPeriode.resultat >= 0
                          ? "text-[#267653]"
                          : "text-red-600"
                      }`}
                    >
                      {euros(statistiquesPeriode.resultat)}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div className={carte}>
                <p className="text-sm text-[#718078]">Chantiers enregistrés</p>
                <p className="mt-3 text-3xl font-bold text-[#0F172A]">
                  {statistiques.nombreChantiers}
                </p>
              </div>

              <div className={carte}>
                <p className="text-sm text-[#718078]">Budget global</p>
                <p className="mt-3 text-2xl font-bold text-[#0F172A]">
                  {euros(statistiques.budgetTotal)}
                </p>
              </div>

              <div className={carte}>
                <p className="text-sm text-[#718078]">
                  Dépenses de tous les chantiers
                </p>
                <p className="mt-3 text-2xl font-bold text-[#b87950]">
                  {euros(statistiques.totalDepenses)}
                </p>
              </div>
            </section>

            <section className={carte}>
              <div className="mb-5">
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Budget et dépenses par chantier
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Comparez les dépenses engagées au budget prévisionnel.
                </p>
              </div>

              {depensesParChantier.length > 0 ? (
                <div className="space-y-6">
                  {depensesParChantier.map((chantier) => {
                    const depassement =
                      chantier.totalDepenses > chantier.budget;

                    return (
                      <div
                        key={chantier.id}
                        className="rounded-xl border border-[#eeede6] p-4"
                      >
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div>
                            <h3 className="font-bold text-[#29443d]">
                              {chantier.nom}
                            </h3>
                            <p className="mt-1 text-xs text-[#89948c]">
                              {chantier.clientNom || "Client non renseigné"}
                              {" · "}
                              {chantier.statut || "Statut non renseigné"}
                            </p>
                          </div>

                          <span
                            className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
                              depassement
                                ? "bg-red-50 text-red-700"
                                : chantier.taux >= 80
                                ? "bg-orange-50 text-orange-700"
                                : "bg-green-50 text-green-700"
                            }`}
                          >
                            {depassement
                              ? "Budget dépassé"
                              : chantier.taux >= 80
                              ? "Budget presque atteint"
                              : "Dans le budget"}
                          </span>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-3">
                          <div>
                            <p className="text-xs text-[#89948c]">Budget</p>
                            <p className="mt-1 font-semibold text-[#29443d]">
                              {euros(chantier.budget)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-[#89948c]">
                              Dépenses engagées
                            </p>
                            <p className="mt-1 font-semibold text-[#b87950]">
                              {euros(chantier.totalDepenses)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-[#89948c]">
                              {depassement
                                ? "Dépassement"
                                : "Budget restant"}
                            </p>
                            <p
                              className={`mt-1 font-semibold ${
                                depassement ? "text-red-600" : "text-[#267653]"
                              }`}
                            >
                              {euros(Math.abs(chantier.restant))}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4">
                          <div className="mb-2 flex justify-between text-xs text-[#718078]">
                            <span>Consommation du budget</span>
                            <span>{nombre(chantier.taux)} %</span>
                          </div>

                          <div className="h-3 overflow-hidden rounded-full bg-[#f0f0e9]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                depassement
                                  ? "bg-red-500"
                                  : chantier.taux >= 80
                                  ? "bg-[#d49a70]"
                                  : "bg-[#789b84]"
                              }`}
                              style={{
                                width: `${Math.min(chantier.taux, 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center">
                  <p className="font-semibold text-[#456056]">
                    Aucun chantier enregistré
                  </p>
                  <p className="mt-1 text-sm text-[#89948c]">
                    Les analyses apparaîtront après la création de tes
                    chantiers.
                  </p>
                </div>
              )}
            </section>
          </>
        )}

        <footer className="rounded-xl border border-[#e7e6de] bg-white/70 p-4 text-xs leading-5 text-[#829087]">
          <strong className="text-[#52675d]">À savoir :</strong> les montants
          encaissés proviennent des paiements enregistrés. Les dépenses
          proviennent de la page Dépenses. Les résultats affichés correspondent
          à une synthèse de trésorerie et ne constituent pas une comptabilité
          certifiée.
        </footer>
      </div>
    </main>
  );
}
