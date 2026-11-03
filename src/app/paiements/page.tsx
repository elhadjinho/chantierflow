
"use client";

import { useEffect, useMemo, useState } from "react";

type StatutFacture = "À payer" | "Payée" | "En retard";

type Facture = {
  id: string;
  numero: string;
  devisId: string;
  devisNumero: string;
  clientId: string;
  clientNom: string;
  date: string;
  montant: number;
  statut: StatutFacture;
  lignes: {
    id: number;
    designation: string;
    quantite: number;
    prixUnitaire: number;
  }[];
};

type ModePaiement =
  | "Virement"
  | "Espèces"
  | "Chèque"
  | "Carte bancaire"
  | "Autre";

type Paiement = {
  id: string;
  factureId: string;
  factureNumero: string;
  clientNom: string;
  montant: number;
  date: string;
  mode: ModePaiement;
  reference: string;
};

type FactureAvecSolde = Facture & {
  paye: number;
  reste: number;
};

const EVENEMENT_MAJ = "chantierflow-data-updated";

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


const MODES: ModePaiement[] = [
  "Virement",
  "Espèces",
  "Chèque",
  "Carte bancaire",
  "Autre",
];

const euros = (montant: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(Number.isFinite(montant) ? montant : 0);

function nombreValide(valeur: unknown): number {
  const nombre = Number(valeur);
  return Number.isFinite(nombre) ? nombre : 0;
}

function dateDuJour(): string {
  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");

  return `${annee}-${mois}-${jour}`;
}

function dateLisible(date: string): string {
  if (!date) return "—";

  const [annee, mois, jour] = date.split("-");

  if (!annee || !mois || !jour) return date;

  return `${jour}/${mois}/${annee}`;
}

function normaliserStatut(statut: unknown): StatutFacture {
  const valeur = String(statut ?? "").trim();

  if (valeur === "Payée") {
    return "Payée";
  }

  if (valeur === "En retard") {
    return "En retard";
  }

  return "À payer";
}

function normaliserMode(mode: unknown): ModePaiement {
  const valeur = String(mode ?? "").trim();

  if (valeur === "Espèces") {
    return "Espèces";
  }

  if (valeur === "Chèque") {
    return "Chèque";
  }

  if (MODES.includes(valeur as ModePaiement)) {
    return valeur as ModePaiement;
  }

  return "Autre";
}

function normaliserFacture(
  facture: Record<string, unknown>,
  index: number
): Facture {
  const lignesBrutes = Array.isArray(facture.lignes)
    ? facture.lignes
    : [];

  return {
    id: String(
      facture.id ??
        facture.numero ??
        `FACTURE-SANS-ID-${index}`
    ),
    numero: String(facture.numero ?? `FAC-${index + 1}`),
    devisId: String(facture.devisId ?? ""),
    devisNumero: String(facture.devisNumero ?? ""),
    clientId: String(facture.clientId ?? ""),
    clientNom: String(facture.clientNom ?? "Client inconnu"),
    date: String(facture.date ?? ""),
    montant: Math.max(0, nombreValide(facture.montant)),
    statut: normaliserStatut(facture.statut),
    lignes: lignesBrutes.map((element, ligneIndex) => {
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
    }),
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
    clientNom: String(paiement.clientNom ?? "Client inconnu"),
    montant: nombreValide(paiement.montant),
    date: String(paiement.date ?? ""),
    mode: normaliserMode(paiement.mode),
    reference: String(paiement.reference ?? ""),
  };
}

const inputClass =
  "mt-2 w-full rounded-xl border border-[#dce5df] bg-white px-4 py-3 text-sm text-[#173d3a] outline-none transition placeholder:text-[#98a8a0] focus:border-[#477c69] focus:ring-4 focus:ring-[#477c69]/10";

const labelClass = "block text-sm font-semibold text-[#344f48]";

export default function PaiementsPage() {
  const [factures, setFactures] = useState<Facture[]>([]);
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [charge, setCharge] = useState(false);

  const [date, setDate] = useState("");
  const [factureId, setFactureId] = useState("");
  const [montant, setMontant] = useState("");
  const [mode, setMode] = useState<ModePaiement>("Virement");
  const [reference, setReference] = useState("");
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState("Tous");

  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);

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
      } catch (error) {
        console.error("Erreur de chargement des données :", error);
        if (actif) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Impossible de charger les factures ou les paiements."
          );
          setErreur(true);
        }
      } finally {
        if (actif) setCharge(true);
      }
    }

    void chargerDonnees();
    setDate(dateDuJour());

    return () => {
      actif = false;
    };
  }, []);

  const facturesAvecSolde = useMemo<FactureAvecSolde[]>(() => {
    return factures.map((facture) => {
      const paye = paiements
        .filter(
          (paiement) =>
            paiement.factureId === facture.id &&
            Number.isFinite(paiement.montant) &&
            paiement.montant > 0
        )
        .reduce(
          (total, paiement) => total + paiement.montant,
          0
        );

      return {
        ...facture,
        paye,
        reste: Math.max(0, facture.montant - paye),
      };
    });
  }, [factures, paiements]);

  const facturesParId = useMemo(
    () => new Map(factures.map((facture) => [facture.id, facture])),
    [factures]
  );

  const totalFacture = factures.reduce(
    (total, facture) => total + facture.montant,
    0
  );

  // Seuls les paiements valides et rattachés à une facture
  // sont comptabilisés comme encaissements.
  const paiementsRattaches = paiements.filter(
    (paiement) =>
      facturesParId.has(paiement.factureId) &&
      Number.isFinite(paiement.montant) &&
      paiement.montant > 0
  );

  const totalEncaisse = paiementsRattaches.reduce(
    (total, paiement) => total + paiement.montant,
    0
  );

  const totalRestant = facturesAvecSolde.reduce(
    (total, facture) => total + facture.reste,
    0
  );

  const facturesImpayees = facturesAvecSolde.filter(
    (facture) => facture.reste > 0.001
  ).length;

  const paiementsOrphelins = paiements.filter(
    (paiement) => !facturesParId.has(paiement.factureId)
  );

  const paiementsFiltres = useMemo(() => {
    return paiements
      .filter((paiement) => {
        const texte = recherche.toLowerCase().trim();

        const correspondRecherche =
          paiement.factureNumero.toLowerCase().includes(texte) ||
          paiement.clientNom.toLowerCase().includes(texte) ||
          paiement.reference.toLowerCase().includes(texte);

        const correspondFiltre =
          filtre === "Tous" || paiement.mode === filtre;

        return correspondRecherche && correspondFiltre;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [paiements, recherche, filtre]);

  const factureSelectionnee = facturesAvecSolde.find(
    (facture) => facture.id === factureId
  );

  function afficherMessage(texte: string, estErreur = false) {
    setMessage(texte);
    setErreur(estErreur);
  }

  function enregistrerPaiement() {
    setMessage("");

    const facture = factures.find((item) => item.id === factureId);
    const valeurSaisie = Number(montant);

    if (!facture) {
      afficherMessage(
        "Sélectionnez une facture avant de continuer.",
        true
      );
      return;
    }

    if (!date) {
      afficherMessage("Choisissez une date de paiement.", true);
      return;
    }

    if (!Number.isFinite(valeurSaisie) || valeurSaisie <= 0) {
      afficherMessage(
        "Saisissez un montant supérieur à zéro.",
        true
      );
      return;
    }

    const valeur = Math.round(valeurSaisie * 100) / 100;

    if (valeur <= 0) {
      afficherMessage(
        "Le montant doit être d'au moins un centime.",
        true
      );
      return;
    }

    const dejaPaye = paiements
      .filter(
        (paiement) =>
          paiement.factureId === facture.id &&
          Number.isFinite(paiement.montant) &&
          paiement.montant > 0
      )
      .reduce(
        (total, paiement) => total + paiement.montant,
        0
      );

    const reste = Math.max(0, facture.montant - dejaPaye);

    if (reste <= 0.001) {
      afficherMessage(
        "Cette facture est déjà intégralement réglée.",
        true
      );
      return;
    }

    if (valeur > reste + 0.001) {
      afficherMessage(
        `Le montant dépasse le solde restant de ${euros(reste)}.`,
        true
      );
      return;
    }

    if (enregistrement) return;
    setEnregistrement(true);

    appelApi<{ paiement: Record<string, unknown> }>("/api/paiements", {
      method: "POST",
      body: JSON.stringify({
        factureId: facture.id,
        montant: valeur,
        date,
        mode,
        reference: reference.trim(),
      }),
    })
      .then(async () => {
        // On recharge pour récupérer le statut de facture calculé par la base.
        const [resFactures, resPaiements] = await Promise.all([
          appelApi<{ factures: Record<string, unknown>[] }>("/api/factures"),
          appelApi<{ paiements: Record<string, unknown>[] }>("/api/paiements"),
        ]);

        setFactures(resFactures.factures.map(normaliserFacture));
        setPaiements(resPaiements.paiements.map(normaliserPaiement));

        setMontant("");
        setReference("");
        setDate(dateDuJour());
        setFactureId("");

        afficherMessage("Paiement enregistré avec succès.");

        // Informe les autres pages ouvertes dans le même onglet.
        window.dispatchEvent(new Event(EVENEMENT_MAJ));
      })
      .catch((error: unknown) => {
        console.error("Erreur d'enregistrement :", error);
        afficherMessage(
          error instanceof Error
            ? error.message
            : "Erreur lors de l'enregistrement du paiement.",
          true
        );
      })
      .finally(() => setEnregistrement(false));
  }

  function statutFacture(facture: FactureAvecSolde) {
    if (facture.reste <= 0.001) {
      return {
        texte: "Réglée",
        classe: "bg-[#e4f2e7] text-[#287247]",
      };
    }

    if (facture.statut === "En retard") {
      return {
        texte: "En retard",
        classe: "bg-[#fae8e4] text-[#a94332]",
      };
    }

    if (facture.paye > 0) {
      return {
        texte: "Paiement partiel",
        classe: "bg-[#e4edf8] text-[#315f91]",
      };
    }

    return {
      texte: "À payer",
      classe: "bg-[#f8edda] text-[#94631f]",
    };
  }

  if (!charge) {
    return (
      <main className="min-h-[60vh] bg-[#f7f5ef] p-6 text-[#173d3a] sm:p-10">
        <div className="mx-auto max-w-7xl animate-pulse space-y-5">
          <div className="h-8 w-64 rounded-lg bg-[#e4e9e1]" />
          <div className="h-4 w-96 max-w-full rounded bg-[#e4e9e1]" />
          <div className="grid gap-4 md:grid-cols-3">
            <div className="h-32 rounded-2xl bg-white" />
            <div className="h-32 rounded-2xl bg-white" />
            <div className="h-32 rounded-2xl bg-white" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-4 py-7 text-[#173d3a] sm:px-7 sm:py-9 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* En-tête */}
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#dce7dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#477c69]">
              <span className="h-2 w-2 rounded-full bg-[#6f9d79]" />
              GESTION FINANCIÈRE
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-[#173d3a] sm:text-4xl">
              Paiements
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#708078] sm:text-base">
              Suivez vos encaissements, enregistrez les règlements de vos clients
              et gardez une vue claire sur les factures restantes.
            </p>
          </div>

          <a
            href="/factures"
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-[#dce5df] bg-white px-4 py-3 text-sm font-semibold text-[#31584d] shadow-sm transition hover:border-[#9ab9a5] hover:bg-[#f2f7f1] sm:self-auto"
          >
            <span aria-hidden="true">▤</span>
            Consulter les factures
          </a>
        </header>

        {/* Message d'information ou d'erreur */}
        {message && (
          <div
            role={erreur ? "alert" : "status"}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
              erreur
                ? "border-[#f0d0c8] bg-[#fff1ed] text-[#a94332]"
                : "border-[#d0e6d5] bg-[#edf7ef] text-[#287247]"
            }`}
          >
            <span className="font-bold" aria-hidden="true">
              {erreur ? "!" : "✓"}
            </span>
            <p>{message}</p>
            <button
              type="button"
              onClick={() => setMessage("")}
              className="ml-auto rounded px-2 font-semibold opacity-70 hover:opacity-100"
              aria-label="Fermer le message"
            >
              ×
            </button>
          </div>
        )}

        {/* Indicateurs financiers */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <article className="relative overflow-hidden rounded-2xl border border-[#e4e9e1] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#708078]">
                  Total facturé
                </p>
                <p className="mt-3 text-2xl font-bold tracking-tight text-[#173d3a] sm:text-3xl">
                  {euros(totalFacture)}
                </p>
                <p className="mt-2 text-xs text-[#87948d]">
                  {factures.length} facture(s) enregistrée(s)
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e9f0e7] text-xl text-[#315f4e]">
                ▤
              </div>
            </div>
            <div className="absolute bottom-0 left-0 h-1 w-full bg-[#b8d0b7]" />
          </article>

          <article className="relative overflow-hidden rounded-2xl border border-[#e4e9e1] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#708078]">
                  Total encaissé
                </p>
                <p className="mt-3 text-2xl font-bold tracking-tight text-[#287247] sm:text-3xl">
                  {euros(totalEncaisse)}
                </p>
                <p className="mt-2 text-xs text-[#87948d]">
                  {paiementsRattaches.length} règlement(s) associé(s)
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e4f2e7] text-xl text-[#287247]">
                ✓
              </div>
            </div>
            <div className="absolute bottom-0 left-0 h-1 w-full bg-[#76a985]" />
          </article>

          <article className="relative overflow-hidden rounded-2xl border border-[#e4e9e1] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#708078]">
                  Reste à encaisser
                </p>
                <p className="mt-3 text-2xl font-bold tracking-tight text-[#b46b35] sm:text-3xl">
                  {euros(totalRestant)}
                </p>
                <p className="mt-2 text-xs text-[#87948d]">
                  {facturesImpayees} facture(s) non réglée(s)
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#f8edda] text-xl text-[#b46b35]">
                €
              </div>
            </div>
            <div className="absolute bottom-0 left-0 h-1 w-full bg-[#d6a16e]" />
          </article>
        </section>

        {paiementsOrphelins.length > 0 && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            Attention : {paiementsOrphelins.length} ancien(s) paiement(s) ne
            correspondent à aucune facture par leur identifiant. Ils restent
            dans l'historique, mais ne sont pas comptabilisés dans les soldes.
          </div>
        )}

        {/* Formulaire de paiement */}
        <section className="overflow-hidden rounded-2xl border border-[#e2e8e0] bg-white shadow-[0_4px_18px_rgba(23,61,58,0.04)]">
          <div className="flex flex-col gap-3 border-b border-[#e9eee7] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#173d3a] text-lg text-white">
                +
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#173d3a]">
                  Enregistrer un paiement
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Saisissez les informations du règlement reçu.
                </p>
              </div>
            </div>

            <span className="self-start rounded-full bg-[#edf3eb] px-3 py-1.5 text-xs font-semibold text-[#477c69] sm:self-auto">
              Paiement client
            </span>
          </div>

          <div className="p-5 sm:p-7">
            {factures.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#d8e2d7] bg-[#f7f8f3] p-7 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8efe5] text-xl text-[#477c69]">
                  ▤
                </div>
                <h3 className="mt-4 font-bold text-[#173d3a]">
                  Aucune facture disponible
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#708078]">
                  Créez un devis, puis acceptez-le dans la rubrique Devis pour
                  générer automatiquement une facture.
                </p>
                <a
                  href="/devis"
                  className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#173d3a] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24544d]"
                >
                  Accéder aux devis
                </a>
              </div>
            ) : facturesImpayees === 0 ? (
              <div className="rounded-xl border border-[#d0e6d5] bg-[#f0f7ef] p-5">
                <p className="font-semibold text-[#287247]">
                  ✓ Toutes vos factures sont réglées.
                </p>
                <p className="mt-1 text-sm text-[#63806c]">
                  Vous n&apos;avez aucun solde restant à encaisser.
                </p>
              </div>
            ) : (
              <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label htmlFor="facture-paiement" className={labelClass}>
                    Facture à régler <span className="text-[#c77b51]">*</span>
                  </label>
                  <select
                    id="facture-paiement"
                    value={factureId}
                    onChange={(event) => {
                      setFactureId(event.target.value);
                      setMessage("");
                    }}
                    className={inputClass}
                    required
                  >
                    <option value="">Sélectionner une facture</option>
                    {facturesAvecSolde
                      .filter((facture) => facture.reste > 0.001)
                      .map((facture) => (
                        <option key={facture.id} value={facture.id}>
                          {facture.numero} — {facture.clientNom} —{" "}
                          {euros(facture.reste)}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="montant-paiement" className={labelClass}>
                    Montant reçu (€) <span className="text-[#c77b51]">*</span>
                  </label>
                  <input
                    id="montant-paiement"
                    type="number"
                    min="0.01"
                    max={factureSelectionnee?.reste}
                    step="0.01"
                    value={montant}
                    onChange={(event) => setMontant(event.target.value)}
                    placeholder="Ex. : 250,00"
                    className={inputClass}
                    required
                  />

                  {factureSelectionnee && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[#819087]">
                        Solde :{" "}
                        <span className="font-bold text-[#b46b35]">
                          {euros(factureSelectionnee.reste)}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setMontant(factureSelectionnee.reste.toFixed(2))
                        }
                        className="text-xs font-semibold text-[#477c69] underline-offset-4 hover:underline"
                      >
                        Régler le solde
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="date-paiement" className={labelClass}>
                    Date du paiement <span className="text-[#c77b51]">*</span>
                  </label>
                  <input
                    id="date-paiement"
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className={inputClass}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="mode-paiement" className={labelClass}>
                    Mode de paiement
                  </label>
                  <select
                    id="mode-paiement"
                    value={mode}
                    onChange={(event) =>
                      setMode(event.target.value as ModePaiement)
                    }
                    className={inputClass}
                  >
                    {MODES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="reference-paiement" className={labelClass}>
                    Référence{" "}
                    <span className="font-normal text-[#98a8a0]">
                      (facultatif)
                    </span>
                  </label>
                  <input
                    id="reference-paiement"
                    type="text"
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="Ex. : référence du virement"
                    className={inputClass}
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={enregistrerPaiement}
                    disabled={enregistrement}
                    className="w-full rounded-xl bg-[#173d3a] px-5 py-3.5 disabled:cursor-not-allowed disabled:opacity-60 text-sm font-bold text-white shadow-sm transition hover:bg-[#24544d] focus:outline-none focus:ring-4 focus:ring-[#477c69]/20"
                  >
                    Enregistrer le paiement →
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Situation des factures */}
        <section className="overflow-hidden rounded-2xl border border-[#e2e8e0] bg-white shadow-[0_4px_18px_rgba(23,61,58,0.04)]">
          <div className="flex flex-col gap-2 border-b border-[#e9eee7] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div>
              <h2 className="text-lg font-bold text-[#173d3a]">
                Situation des factures
              </h2>
              <p className="mt-1 text-sm text-[#819087]">
                Visualisez le montant payé et le solde de chaque facture.
              </p>
            </div>
            <span className="self-start rounded-full bg-[#f0f3ed] px-3 py-1.5 text-xs font-semibold text-[#526a5e]">
              {facturesAvecSolde.length} facture(s)
            </span>
          </div>

          {facturesAvecSolde.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#819087]">
              Aucune facture à afficher pour le moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="bg-[#f7f8f3] text-xs uppercase tracking-wide text-[#819087]">
                    <th className="px-5 py-4 font-semibold">Facture / Client</th>
                    <th className="px-5 py-4 font-semibold">Montant</th>
                    <th className="px-5 py-4 font-semibold">Payé</th>
                    <th className="px-5 py-4 font-semibold">Reste</th>
                    <th className="px-5 py-4 font-semibold">Progression</th>
                    <th className="px-5 py-4 font-semibold">Situation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0e9]">
                  {facturesAvecSolde.map((facture) => {
                    const statut = statutFacture(facture);
                    const progression =
                      facture.montant > 0
                        ? Math.min(
                            100,
                            Math.round((facture.paye / facture.montant) * 100)
                          )
                        : 0;

                    return (
                      <tr
                        key={facture.id}
                        className="transition hover:bg-[#fafbf8]"
                      >
                        <td className="px-5 py-4">
                          <p className="font-bold text-[#315f4e]">
                            {facture.numero}
                          </p>
                          <p className="mt-1 text-xs text-[#819087]">
                            {facture.clientNom}
                          </p>
                          <p className="mt-1 text-xs text-[#a0aaa3]">
                            {dateLisible(facture.date)}
                          </p>
                        </td>
                        <td className="px-5 py-4 font-semibold text-[#173d3a]">
                          {euros(facture.montant)}
                        </td>
                        <td className="px-5 py-4 font-semibold text-[#287247]">
                          {euros(facture.paye)}
                        </td>
                        <td className="px-5 py-4 font-semibold text-[#b46b35]">
                          {euros(facture.reste)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-[#e9eee7]">
                              <div
                                className="h-full rounded-full bg-[#6f9d79] transition-all"
                                style={{ width: `${progression}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-[#708078]">
                              {progression}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${statut.classe}`}
                          >
                            {statut.texte}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Historique des paiements */}
        <section className="overflow-hidden rounded-2xl border border-[#e2e8e0] bg-white shadow-[0_4px_18px_rgba(23,61,58,0.04)]">
          <div className="border-b border-[#e9eee7] px-5 py-5 sm:px-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#173d3a]">
                  Historique des paiements
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Retrouvez tous les règlements enregistrés.
                </p>
              </div>
              <span className="self-start rounded-full bg-[#edf3eb] px-3 py-1.5 text-xs font-semibold text-[#477c69]">
                {paiementsFiltres.length} résultat(s)
              </span>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_240px]">
              <div className="relative">
                <span
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#819087]"
                  aria-hidden="true"
                >
                  ⌕
                </span>
                <input
                  type="search"
                  value={recherche}
                  onChange={(event) => setRecherche(event.target.value)}
                  placeholder="Rechercher une facture, un client, une référence..."
                  aria-label="Rechercher un paiement"
                  className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcf9] py-3 pl-10 pr-4 text-sm text-[#173d3a] outline-none transition placeholder:text-[#98a8a0] focus:border-[#477c69] focus:ring-4 focus:ring-[#477c69]/10"
                />
              </div>

              <select
                value={filtre}
                onChange={(event) => setFiltre(event.target.value)}
                aria-label="Filtrer par mode de paiement"
                className="rounded-xl border border-[#dce5df] bg-[#fbfcf9] px-4 py-3 text-sm text-[#31584d] outline-none focus:border-[#477c69] focus:ring-4 focus:ring-[#477c69]/10"
              >
                <option value="Tous">Tous les modes</option>
                {MODES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {paiementsFiltres.length === 0 ? (
            <div className="px-5 py-14 text-center sm:px-7">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf3eb] text-2xl text-[#477c69]">
                ↗
              </div>
              <h3 className="mt-4 font-bold text-[#173d3a]">
                Aucun paiement à afficher
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#819087]">
                {paiements.length === 0
                  ? "Les paiements que vous enregistrerez apparaîtront ici."
                  : "Essayez de modifier votre recherche ou le filtre sélectionné."}
              </p>
              {(recherche || filtre !== "Tous") && (
                <button
                  type="button"
                  onClick={() => {
                    setRecherche("");
                    setFiltre("Tous");
                  }}
                  className="mt-4 text-sm font-semibold text-[#477c69] underline-offset-4 hover:underline"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="bg-[#f7f8f3] text-xs uppercase tracking-wide text-[#819087]">
                    <th className="px-5 py-4 font-semibold">Date</th>
                    <th className="px-5 py-4 font-semibold">Facture</th>
                    <th className="px-5 py-4 font-semibold">Client</th>
                    <th className="px-5 py-4 font-semibold">Mode</th>
                    <th className="px-5 py-4 font-semibold">Référence</th>
                    <th className="px-5 py-4 text-right font-semibold">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0e9]">
                  {paiementsFiltres.map((paiement) => (
                    <tr
                      key={paiement.id}
                      className="transition hover:bg-[#fafbf8]"
                    >
                      <td className="whitespace-nowrap px-5 py-4 text-[#708078]">
                        {dateLisible(paiement.date)}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-bold text-[#315f4e]">
                          {paiement.factureNumero}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#344f48]">
                        {paiement.clientNom}
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-lg bg-[#f0f3ed] px-2.5 py-1.5 text-xs font-medium text-[#526a5e]">
                          {paiement.mode}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#819087]">
                        {paiement.reference || "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-[#287247]">
                        + {euros(paiement.montant)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {paiementsFiltres.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-[#e9eee7] bg-[#fafbf8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <p className="text-xs text-[#819087]">
                Affichage de {paiementsFiltres.length} paiement(s)
              </p>
              <p className="text-sm font-semibold text-[#173d3a]">
                Total affiché :{" "}
                <span className="text-[#287247]">
                  {euros(
                    paiementsFiltres.reduce(
                      (total, paiement) => total + paiement.montant,
                      0
                    )
                  )}
                </span>
              </p>
            </div>
          )}
        </section>

        <footer className="pb-3 text-center text-xs text-[#98a39b]">
          ChantierFlow · Gestion des encaissements
        </footer>
      </div>
    </main>
  );
}
