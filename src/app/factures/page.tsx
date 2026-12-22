
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type LigneDevis = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
};

type StatutFacture = "À payer" | "Payée" | "En retard";
type StatutAffiche = StatutFacture | "Partiellement payée";

type Facture = {
  id: string;
  numero: string;
  devisId: string;
  devisNumero: string;
  clientId: string;
  clientNom: string;
  chantierId: string;
  chantierNom: string;
  date: string;
  montant: number;
  statut: StatutFacture;
  lignes: LigneDevis[];
};

type Paiement = {
  id: string;
  factureId: string;
  factureNumero: string;
  clientNom: string;
  montant: number;
  date: string;
  mode?: string;
  reference?: string;
};

type FactureAvecSolde = Facture & {
  montantPaye: number;
  reste: number;
  statutAffiche: StatutAffiche;
  statutModifiable: StatutFacture;
};

const EVENEMENT_MAJ = "enit-data-updated";

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const reponse = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  const resultat = (await reponse.json().catch(() => ({}))) as T & {
    error?: string;
  };

  if (!reponse.ok) {
    throw new Error(resultat.error || "Une erreur est survenue.");
  }

  return resultat;
}


const euro = (montant: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(Number.isFinite(montant) ? montant : 0);

function nombreValide(valeur: unknown): number {
  const nombre = Number(valeur);
  return Number.isFinite(nombre) ? nombre : 0;
}

function normaliserStatut(statut: unknown): StatutFacture {
  const valeur = String(statut ?? "").trim();

  if (valeur === "Payée") {
    return "Payée";
  }

  if (
    valeur === "En retard" ||
    valeur === "En retard"
  ) {
    return "En retard";
  }

  return "À payer";
}

function normaliserFacture(
  facture: Record<string, unknown>,
  index: number
): Facture {
  const lignesBrutes = Array.isArray(facture.lignes)
    ? facture.lignes
    : [];

  const lignes: LigneDevis[] = lignesBrutes.map(
    (element, ligneIndex) => {
      const ligne =
        element && typeof element === "object"
          ? (element as Record<string, unknown>)
          : {};

      return {
        id: nombreValide(ligne.id) || ligneIndex + 1,
        designation: String(ligne.designation ?? ""),
        quantite: nombreValide(ligne.quantite),
        prixUnitaire: nombreValide(ligne.prixUnitaire),
      };
    }
  );

  const identifiant =
    facture.id ??
    facture.numero ??
    `FACTURE-SANS-ID-${index}`;

  return {
    id: String(identifiant),
    numero: String(facture.numero ?? `FAC-${index + 1}`),
    devisId: String(facture.devisId ?? ""),
    devisNumero: String(facture.devisNumero ?? "—"),
    clientId: String(facture.clientId ?? ""),
    clientNom: String(facture.clientNom ?? "Client inconnu"),
    chantierId: String(facture.chantierId ?? ""),
    chantierNom: String(facture.chantierNom ?? ""),
    date: String(facture.date ?? ""),
    montant: Math.max(0, nombreValide(facture.montant)),
    statut: normaliserStatut(facture.statut),
    lignes,
  };
}

function normaliserPaiement(
  paiement: Record<string, unknown>,
  index: number
): Paiement {
  return {
    id: String(paiement.id ?? `PAIEMENT-SANS-ID-${index}`),
    factureId: String(paiement.factureId ?? ""),
    factureNumero: String(paiement.factureNumero ?? ""),
    clientNom: String(paiement.clientNom ?? ""),
    montant: nombreValide(paiement.montant),
    date: String(paiement.date ?? ""),
    mode: String(paiement.mode ?? ""),
    reference: String(paiement.reference ?? ""),
  };
}

function formaterDate(date: string) {
  if (!date) return "Date non renseignée";

  const morceaux = date.split("-");
  if (morceaux.length !== 3) return date;

  return `${morceaux[2]}/${morceaux[1]}/${morceaux[0]}`;
}

function classesStatut(statut: StatutAffiche) {
  switch (statut) {
    case "Payée":
      return "border border-emerald-200 bg-emerald-50 text-emerald-800";
    case "Partiellement payée":
      return "border border-sky-200 bg-sky-50 text-sky-800";
    case "En retard":
      return "border border-rose-200 bg-rose-50 text-rose-800";
    default:
      return "border border-amber-200 bg-amber-50 text-amber-800";
  }
}

function calculerFactures(
  factures: Facture[],
  paiements: Paiement[]
): FactureAvecSolde[] {
  return factures.map((facture) => {
    const paiementsFacture = paiements.filter(
      (paiement) =>
        paiement.factureId === facture.id &&
        Number.isFinite(paiement.montant) &&
        paiement.montant > 0
    );

    const montantPaye = paiementsFacture.reduce(
      (total, paiement) => total + paiement.montant,
      0
    );

    const reste = Math.max(0, facture.montant - montantPaye);
    const soldee = reste <= 0.001;

    let statutAffiche: StatutAffiche;

    if (soldee) {
      statutAffiche = "Payée";
    } else if (montantPaye > 0) {
      statutAffiche = "Partiellement payée";
    } else if (facture.statut === "En retard") {
      statutAffiche = "En retard";
    } else {
      // Un ancien statut « Payée » sans paiement réel
      // ne doit pas faire croire que la facture est réglée.
      statutAffiche = "À payer";
    }

    return {
      ...facture,
      montantPaye,
      reste,
      statutAffiche,
      statutModifiable:
        facture.statut === "En retard"
          ? "En retard"
          : "À payer",
    };
  });
}

export default function FacturesPage() {
  const [factures, setFactures] = useState<Facture[]>([]);
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("Toutes");
  const [relanceEnCours, setRelanceEnCours] = useState<string | null>(null);
  const [relanceGroupeeEnCours, setRelanceGroupeeEnCours] = useState(false);

  // Lecture des factures et paiements depuis l'API (Supabase).
  useEffect(() => {
    let actif = true;

    async function chargerDonnees() {
      try {
        const [resFactures, resPaiements] = await Promise.all([
          appelApi<{ factures: Record<string, unknown>[] }>("/api/factures"),
          appelApi<{ paiements: Record<string, unknown>[] }>("/api/paiements"),
        ]);

        if (!actif) return;

        setFactures(resFactures.factures.map(normaliserFacture));
        setPaiements(resPaiements.paiements.map(normaliserPaiement));
        setErreur("");
      } catch (error) {
        console.error("Erreur de lecture des données :", error);
        if (actif) {
          setErreur(
            error instanceof Error
              ? error.message
              : "Impossible de charger les factures ou les paiements."
          );
        }
      } finally {
        if (actif) setCharge(true);
      }
    }

    void chargerDonnees();

    // Mise à jour quand un paiement est enregistré depuis une autre page.
    const rafraichir = () => void chargerDonnees();
    window.addEventListener(EVENEMENT_MAJ, rafraichir);
    window.addEventListener("focus", rafraichir);

    return () => {
      actif = false;
      window.removeEventListener(EVENEMENT_MAJ, rafraichir);
      window.removeEventListener("focus", rafraichir);
    };
  }, []);

  const facturesAvecSolde = useMemo(
    () => calculerFactures(factures, paiements),
    [factures, paiements]
  );
  async function envoyerRelance(facture: Facture) {
    if (relanceEnCours) return;

    if (facture.statut === "Payée") {
      alert("Cette facture est déjà réglée.");
      return;
    }

    const emailSaisi = window.prompt(
      `Adresse e-mail du destinataire pour la relance de ${facture.numero} :`,
      "",
    );

    if (emailSaisi === null) return;

    setRelanceEnCours(facture.id);

    try {
      await appelApi("/api/email/relance", {
        method: "POST",
        body: JSON.stringify({
          factureId: facture.id,
          email: emailSaisi.trim() || undefined,
        }),
      });
      alert(`Relance envoyée pour la facture ${facture.numero} ✓`);
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'envoyer la relance.",
      );
    } finally {
      setRelanceEnCours(null);
    }
  }

  async function relancerToutesLesFacturesEnRetard() {
    if (relanceGroupeeEnCours) return;

    const confirme = window.confirm(
      "Envoyer une relance par e-mail à tous les clients ayant une facture en retard (sauf celles déjà relancées il y a moins de 7 jours) ?",
    );
    if (!confirme) return;

    setRelanceGroupeeEnCours(true);
    setErreur("");

    try {
      const { relancees, ignorees } = await appelApi<{
        relancees: number;
        ignorees: number;
      }>("/api/relances", { method: "POST" });

      alert(
        relancees > 0
          ? `${relancees} relance(s) envoyée(s) ✓${ignorees > 0 ? ` (${ignorees} facture(s) ignorée(s) : pas d'e-mail client, ou déjà relancées récemment)` : ""}`
          : "Aucune relance à envoyer pour le moment (factures déjà relancées récemment, ou clients sans e-mail).",
      );
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'envoyer les relances groupées.",
      );
    } finally {
      setRelanceGroupeeEnCours(false);
    }
  }

  async function changerStatut(
    id: string,
    statut: "À payer" | "En retard"
  ) {
    try {
      const { facture } = await appelApi<{ facture: Record<string, unknown> }>(
        `/api/factures/${id}`,
        { method: "PATCH", body: JSON.stringify({ statut }) }
      );

      setFactures((anciennes) =>
        anciennes.map((element, index) =>
          element.id === id ? normaliserFacture(facture, index) : element
        )
      );
      setErreur("");
    } catch (error) {
      console.error("Erreur de sauvegarde :", error);
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'enregistrer le changement de statut."
      );
    }
  }

  async function telechargerPDF(facture: FactureAvecSolde) {
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF();

      const lignes = Array.isArray(facture.lignes)
        ? facture.lignes
        : [];

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(22);
      pdf.text("CHANTIERFLOW", 20, 22);

      pdf.setFontSize(17);
      pdf.text("FACTURE", 20, 36);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(11);
      pdf.text(`Numero : ${facture.numero}`, 20, 50);
      pdf.text(`Devis d'origine : ${facture.devisNumero}`, 20, 58);
      pdf.text(`Client : ${facture.clientNom}`, 20, 66);
      pdf.text(`Date : ${formaterDate(facture.date)}`, 20, 74);
      pdf.text(`Statut : ${facture.statutAffiche}`, 20, 82);

      let y = 100;

      pdf.setFont("helvetica", "bold");
      pdf.text("Prestation", 20, y);
      pdf.text("Qte", 112, y);
      pdf.text("Prix unitaire", 137, y);
      pdf.text("Total", 190, y, { align: "right" });
      pdf.line(20, y + 4, 190, y + 4);

      y += 13;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);

      for (const ligne of lignes) {
        const designation = pdf.splitTextToSize(
          ligne.designation,
          82
        );

        const hauteur = Math.max(10, designation.length * 5);

        if (y + hauteur > 265) {
          pdf.addPage();
          y = 20;
        }

        pdf.text(designation, 20, y);
        pdf.text(String(ligne.quantite), 112, y);
        pdf.text(euro(ligne.prixUnitaire), 137, y);
        pdf.text(
          euro(ligne.quantite * ligne.prixUnitaire),
          190,
          y,
          { align: "right" }
        );

        y += hauteur + 4;
      }

      if (y + 55 > 280) {
        pdf.addPage();
        y = 25;
      }

      pdf.line(20, y, 190, y);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.text(
        `TOTAL FACTURE : ${euro(facture.montant)}`,
        190,
        y + 12,
        { align: "right" }
      );

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
      pdf.text(
        `Montant regle : ${euro(facture.montantPaye)}`,
        20,
        y + 25
      );
      pdf.text(
        `Reste a payer : ${euro(facture.reste)}`,
        20,
        y + 33
      );

      pdf.setFontSize(9);
      pdf.text(
        "Montant hors taxes eventuelles. TVA non calculee.",
        20,
        Math.min(y + 45, 290)
      );

      pdf.save(`${facture.numero}.pdf`);
    } catch (error) {
      console.error("Erreur de génération du PDF :", error);

      window.alert(
        "Impossible de générer le PDF. Vérifiez l'installation de jspdf."
      );
    }
  }

  const facturesFiltrees = useMemo(() => {
    const terme = recherche.toLowerCase().trim();

    return facturesAvecSolde.filter((facture) => {
      const correspondRecherche =
        facture.numero.toLowerCase().includes(terme) ||
        facture.clientNom.toLowerCase().includes(terme) ||
        facture.devisNumero.toLowerCase().includes(terme);

      const correspondStatut =
        filtreStatut === "Toutes" ||
        facture.statutAffiche === filtreStatut;

      return correspondRecherche && correspondStatut;
    });
  }, [facturesAvecSolde, recherche, filtreStatut]);

  const montantTotal = facturesAvecSolde.reduce(
    (somme, facture) => somme + facture.montant,
    0
  );

  const montantAPayer = facturesAvecSolde.reduce(
    (somme, facture) => somme + facture.reste,
    0
  );

  const montantPaye = facturesAvecSolde.reduce(
    (somme, facture) =>
      somme + Math.min(facture.montantPaye, facture.montant),
    0
  );

  const nombreEnRetard = facturesAvecSolde.filter(
    (facture) => facture.statutAffiche === "En retard"
  ).length;

  if (!charge) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] px-4 py-10 text-[#203B38] sm:px-7 lg:px-10">
        <div className="mx-auto max-w-7xl animate-pulse space-y-6">
          <div className="h-8 w-48 rounded-lg bg-[#E5E9E0]" />
          <div className="h-32 rounded-2xl bg-white" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="h-32 rounded-2xl bg-white" />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-white" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] px-4 py-6 text-[#203B38] sm:px-7 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-7xl">
        {/* En-tête */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] transition hover:text-[#0F172A]"
          >
            <span aria-hidden="true">←</span>
            Retour au tableau de bord
          </Link>

          <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D8E3D8] bg-white/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#557269]">
                <span className="h-2 w-2 rounded-full bg-[#71947C]" />
                Gestion financière
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                Mes factures
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-[#687771] sm:text-base">
                Retrouvez vos factures, contrôlez les montants dus
                et suivez les règlements de vos clients.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {nombreEnRetard > 0 && (
                <button
                  type="button"
                  onClick={() => void relancerToutesLesFacturesEnRetard()}
                  disabled={relanceGroupeeEnCours}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#D5DED4] bg-white px-5 py-3 text-sm font-semibold text-[#456057] shadow-sm transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {relanceGroupeeEnCours
                    ? "Envoi en cours…"
                    : `Relancer les ${nombreEnRetard} facture(s) en retard`}
                </button>
              )}

              <Link
                href="/devis"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E293B] focus:outline-none focus:ring-4 focus:ring-[#94A3B8]/60"
              >
                <span className="text-lg" aria-hidden="true">+</span>
                Créer un devis
              </Link>
            </div>
          </div>
        </div>

        {erreur && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {erreur}
          </div>
        )}

        {/* Indicateurs financiers */}
        <section
          aria-label="Résumé des factures"
          className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#718078]">
                Total facturé
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F5F9] text-lg text-[#1E293B]">
                ▤
              </span>
            </div>
            <p className="mt-4 break-words text-2xl font-bold tracking-tight text-[#0F172A]">
              {euro(montantTotal)}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              {factures.length} facture(s) enregistrée(s)
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#718078]">
                Reste à encaisser
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8EDE2] text-lg text-[#A56643]">
                €
              </span>
            </div>
            <p className="mt-4 break-words text-2xl font-bold tracking-tight text-[#A56643]">
              {euro(montantAPayer)}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              Calculé après déduction des paiements
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#718078]">
                Montant réglé
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-lg text-emerald-700">
                ✓
              </span>
            </div>
            <p className="mt-4 break-words text-2xl font-bold tracking-tight text-emerald-700">
              {euro(montantPaye)}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              Paiements associés aux factures
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#718078]">
                Factures en retard
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-lg text-rose-700">
                !
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A]">
              {nombreEnRetard}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              À vérifier en priorité
            </p>
          </div>
        </section>

        {/* Historique */}
        <section className="overflow-hidden rounded-2xl border border-[#E5E7DF] bg-white shadow-[0_4px_20px_rgba(23,61,58,0.04)]">
          <div className="border-b border-[#E9ECE5] px-5 py-5 sm:px-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  Historique des factures
                </h2>
                <p className="mt-1 text-sm text-[#7A8980]">
                  Consultez vos documents et actualisez leur statut.
                </p>
              </div>

              <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#F1F5F9] px-3.5 py-2 text-sm font-semibold text-[#1E293B]">
                <span className="h-2 w-2 rounded-full bg-[#71947C]" />
                {facturesFiltrees.length} résultat(s)
              </span>
            </div>

            <div className="mt-5 flex flex-col gap-3 lg:flex-row">
              <div className="relative min-w-0 flex-1">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#829087]"
                >
                  ⌕
                </span>
                <input
                  type="search"
                  value={recherche}
                  onChange={(event) => setRecherche(event.target.value)}
                  placeholder="Rechercher par numéro, client ou devis..."
                  aria-label="Rechercher une facture"
                  className="min-h-12 w-full rounded-xl border border-[#E0E5DD] bg-[#FCFCFA] py-3 pl-11 pr-4 text-sm text-[#203B38] outline-none transition placeholder:text-[#9AA69E] focus:border-[#71947C] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/25"
                />
              </div>

              <select
                value={filtreStatut}
                onChange={(event) => setFiltreStatut(event.target.value)}
                aria-label="Filtrer les factures par statut"
                className="min-h-12 rounded-xl border border-[#E0E5DD] bg-[#FCFCFA] px-4 py-3 text-sm font-medium text-[#40584F] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/25 lg:min-w-48"
              >
                <option value="Toutes">Tous les statuts</option>
                <option value="À payer">À payer</option>
                <option value="Partiellement payée">Partiellement payée</option>
                <option value="Payée">Payée</option>
                <option value="En retard">En retard</option>
              </select>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#829087]" aria-live="polite">
              <span>{facturesFiltrees.length} résultat(s) sur {factures.length} facture(s)</span>
              {(recherche || filtreStatut !== "Toutes") && (
                <button type="button" onClick={() => { setRecherche(""); setFiltreStatut("Toutes"); }} className="min-h-9 rounded-lg px-3 font-semibold text-[#9A713B] transition hover:bg-[#FAF5EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B55]">
                  Effacer les filtres
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3 px-5 py-4 sm:px-7">
            {facturesFiltrees.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-14 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F5F9] text-3xl text-[#1E293B]">
                  ▤
                </div>

                <h3 className="mt-5 text-lg font-bold text-[#0F172A]">
                  {factures.length === 0
                    ? "Aucune facture pour le moment"
                    : "Aucune facture trouvée"}
                </h3>

                <p className="mt-2 max-w-md text-sm leading-6 text-[#7A8980]">
                  {factures.length === 0
                    ? "Les factures sont créées automatiquement lorsqu'un devis est accepté."
                    : "Essayez une autre recherche ou modifiez le filtre de statut."}
                </p>

                {factures.length === 0 ? (
                  <Link
                    href="/devis"
                    className="mt-5 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
                  >
                    Consulter les devis →
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRecherche("");
                      setFiltreStatut("Toutes");
                    }}
                    className="mt-5 text-sm font-semibold text-[#1E293B] underline underline-offset-4 hover:text-[#0F172A]"
                  >
                    Effacer les filtres
                  </button>
                )}
              </div>
            ) : (
              facturesFiltrees.map((facture) => (
                <article
                  key={facture.id}
                  className="rounded-2xl border border-[#E6EAE2] bg-white p-4 transition duration-200 hover:border-[#C6D7C5] hover:bg-[#FEFFFC] hover:shadow-[0_5px_18px_rgba(23,61,58,0.045)] sm:p-5"
                >
                  <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#F0F3ED] px-2.5 py-1 font-mono text-xs font-bold text-[#1E293B]">
                          {facture.numero}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${classesStatut(facture.statutAffiche)}`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {facture.statutAffiche}
                        </span>
                      </div>

                      <h3 className="mt-3 break-words text-lg font-bold text-[#203B38]">
                        {facture.clientNom}
                      </h3>
                      <h3 className="mt-3 break-words text-lg font-bold text-[#203B38]">
                        {facture.chantierNom && (
                           <span className="text-xs text-[#829087]">🏗️ {facture.chantierNom}</span>
                        )}
                      </h3>


                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#829087] sm:text-sm">
                        <span>Émise le {formaterDate(facture.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Devis d&apos;origine : {facture.devisNumero}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2">
                        {facture.lignes.map((ligne) => (
                          <div
                            key={ligne.id}
                            className="flex flex-wrap items-start justify-between gap-2 text-sm"
                          >
                            <span className="min-w-0 break-words text-[#687771]">
                              {ligne.designation}
                              <span className="ml-2 text-xs text-[#98A39A]">
                                {ligne.quantite} ×{" "}
                                {euro(ligne.prixUnitaire)}
                              </span>
                            </span>

                            <span className="shrink-0 font-medium text-[#40584F]">
                              {euro(
                                ligne.quantite * ligne.prixUnitaire
                              )}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 grid gap-2 rounded-xl bg-[#F8F9F5] p-3 text-sm sm:grid-cols-2">
                        <div>
                          <p className="text-xs text-[#829087]">
                            Déjà réglé
                          </p>
                          <p className="mt-1 font-semibold text-emerald-700">
                            {euro(facture.montantPaye)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#829087]">
                            Solde restant
                          </p>
                          <p className="mt-1 font-semibold text-[#A56643]">
                            {euro(facture.reste)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-[#EDF0EA] pt-4 xl:w-56 xl:shrink-0 xl:items-end xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
                      <div className="xl:text-right">
                        <p className="text-xs font-medium text-[#829087]">
                          Montant de la facture
                        </p>
                        <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">
                          {euro(facture.montant)}
                        </p>
                      </div>

                      {facture.reste > 0.001 ? (
                        <label className="block w-full xl:max-w-52">
                          <span className="mb-1.5 block text-xs font-medium text-[#829087]">
                            Statut de suivi
                          </span>
                          <select
                            aria-label={`Statut de la facture ${facture.numero}`}
                            value={facture.statutModifiable}
                            onChange={(event) =>
                              changerStatut(
                                facture.id,
                                event.target.value as
                                  | "À payer"
                                  | "En retard"
                              )
                            }
                            className="min-h-10 w-full rounded-lg border border-[#DCE3DA] bg-[#FCFCFA] px-3 py-2 text-sm font-medium text-[#334155] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/25"
                          >
                            <option value="À payer">À payer</option>
                            <option value="En retard">En retard</option>
                          </select>
                        </label>
                      ) : (
                        <p className="w-full rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800">
                          Facture réglée intégralement
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => telechargerPDF(facture)}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#1E293B] focus:outline-none focus:ring-4 focus:ring-[#94A3B8]/50"
                      >
                        <span aria-hidden="true">↓</span>
                        Télécharger le PDF
                      </button>

                      {facture.statut !== "Payée" && (
                        <button
                          onClick={() => void envoyerRelance(facture)}
                          disabled={relanceEnCours === facture.id}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#F1F5F9] disabled:opacity-60"
                          >
                            {relanceEnCours === facture.id ? "Envoi…" : "✉️ Relancer"}
                          </button>
                      )}

                      <Link
                        href="/paiements"
                        className="inline-flex min-h-9 w-full items-center justify-center rounded-lg border border-[#DCE3DA] px-3 py-2 text-sm font-semibold text-[#456057] transition hover:bg-[#F2F5EF]"
                      >
                        Voir les paiements →
                      </Link>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          {factures.length > 0 && (
            <div className="flex flex-col justify-between gap-2 border-t border-[#E9ECE5] bg-[#FCFCFA] px-5 py-4 text-xs text-[#829087] sm:flex-row sm:items-center sm:px-7">
              <span>
                {facturesFiltrees.length} résultat(s) affiché(s) sur{" "}
                {factures.length} facture(s)
              </span>
              <span>
                Les règlements sont consultables dans la rubrique Paiements.
              </span>
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-[#8A968D]">
          Enit · Gestion financière simplifiée
        </p>
      </div>
    </div>
  );
}
