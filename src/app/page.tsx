
"use client";

import { useEffect, useMemo, useState } from "react";

const CLES = {
  factures: "chantierflow-factures-v1",
  paiements: "chantierflow-paiements-v1",
  depenses: "chantierflow-depenses-v1",
  chantiers: "chantierflow-chantiers-v1",
  devis: "chantierflow-devis-v1",
  clients: "chantierflow-clients",
};

type Facture = {
  id: string;
  numero: string;
  clientNom: string;
  date: string;
  montant: number;
  statut: string;
};

type Paiement = {
  id: string;
  factureId: string;
  factureNumero: string;
  clientNom: string;
  montant: number;
  date: string;
};

type Depense = {
  id: string;
  chantierId: string;
  chantierNom: string;
  description: string;
  categorie: string;
  fournisseur: string;
  montant: number;
  date: string;
};

type Chantier = {
  id: string;
  nom: string;
  clientNom?: string;
  budget: number;
  avancement: number;
  statut: string;
  dateFin: string;
};

type Donnees = {
  factures: Facture[];
  paiements: Paiement[];
  depenses: Depense[];
  chantiers: Chantier[];
  devis: { id: string; statut: string }[];
  clients: { id: number }[];
};

type MoisRecent = {
  annee: number;
  mois: number;
  label: string;
};

const DONNEES_VIDES: Donnees = {
  factures: [],
  paiements: [],
  depenses: [],
  chantiers: [],
  devis: [],
  clients: [],
};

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

function montantValide(valeur: unknown): number {
  const nombre = Number(valeur);
  return Number.isFinite(nombre) ? Math.max(0, nombre) : 0;
}

function euro(valeur: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(valeur);
}

/**
 * Interprète les dates YYYY-MM-DD comme des dates locales.
 * Évite les décalages de jour liés à l'interprétation UTC.
 */
function lireDateLocale(valeur: string): Date | null {
  if (!valeur) return null;

  const correspondance = valeur.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (correspondance) {
    const annee = Number(correspondance[1]);
    const mois = Number(correspondance[2]);
    const jour = Number(correspondance[3]);

    const date = new Date(annee, mois - 1, jour);

    if (
      date.getFullYear() !== annee ||
      date.getMonth() !== mois - 1 ||
      date.getDate() !== jour
    ) {
      return null;
    }

    return date;
  }

  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateCourte(valeur: string): string {
  const date = lireDateLocale(valeur);

  if (!date) return "—";

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function estMemeMois(
  dateValeur: string,
  annee: number,
  mois: number
): boolean {
  const date = lireDateLocale(dateValeur);

  return (
    date !== null &&
    date.getFullYear() === annee &&
    date.getMonth() === mois
  );
}

/**
 * Ne lit jamais l'heure courante.
 * La date de référence est fournie par l'état initialisé dans useEffect.
 */
function lireMoisRecents(
  nombre: number,
  reference: Date
): MoisRecent[] {
  return Array.from({ length: nombre }, (_, index) => {
    const date = new Date(
      reference.getFullYear(),
      reference.getMonth() - nombre + 1 + index,
      1
    );

    return {
      annee: date.getFullYear(),
      mois: date.getMonth(),
      label: new Intl.DateTimeFormat("fr-FR", {
        month: "short",
      })
        .format(date)
        .replace(".", ""),
    };
  });
}

function CarteIndicateur({
  titre,
  valeur,
  description,
  symbole,
  couleur,
}: {
  titre: string;
  valeur: string;
  description: string;
  symbole: string;
  couleur: string;
}) {
  return (
    <article className="rounded-2xl border border-[#E5E9E1] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#78847D]">{titre}</p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#173D3A] sm:text-3xl">
            {valeur}
          </p>
        </div>
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl"
          style={{ backgroundColor: couleur }}
          aria-hidden="true"
        >
          {symbole}
        </div>
      </div>
      <p className="mt-4 text-xs leading-5 text-[#78847D]">{description}</p>
    </article>
  );
}

function CarteGraphique({
  titre,
  description,
  children,
}: {
  titre: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#E5E9E1] bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-base font-bold text-[#173D3A]">{titre}</h2>
        <p className="mt-1 text-sm text-[#78847D]">{description}</p>
      </div>
      {children}
    </section>
  );
}

function GraphiqueBarres({
  donnees,
}: {
  donnees: {
    label: string;
    factures: number;
    paiements: number;
    depenses: number;
  }[];
}) {
  const maximum = Math.max(
    1,
    ...donnees.flatMap((d) => [d.factures, d.paiements, d.depenses])
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#78847D]">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#173D3A]" />
          Facturé
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#B8D0B7]" />
          Encaissé
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#C77B51]" />
          Dépenses
        </span>
      </div>

      <div className="flex h-56 items-end gap-2 sm:gap-4">
        {donnees.map((d, indexDonnee) => (
          <div
            key={`${d.label}-${indexDonnee}`}
            className="flex h-full min-w-0 flex-1 flex-col justify-end"
          >
            <div className="flex h-full items-end justify-center gap-1 border-b border-[#E5E9E1] pb-0.5">
              {[
                { valeur: d.factures, couleur: "#173D3A" },
                { valeur: d.paiements, couleur: "#B8D0B7" },
                { valeur: d.depenses, couleur: "#C77B51" },
              ].map((barre, index) => (
                <div
                  key={index}
                  title={`${d.label} : ${euro(barre.valeur)}`}
                  className="w-full max-w-5 rounded-t-sm transition-all"
                  style={{
                    height: `${Math.max(
                      barre.valeur > 0 ? 2 : 0,
                      (barre.valeur / maximum) * 100
                    )}%`,
                    backgroundColor: barre.couleur,
                  }}
                />
              ))}
            </div>
            <p className="mt-2 text-center text-[10px] capitalize text-[#78847D] sm:text-xs">
              {d.label}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-4 text-xs text-[#78847D]">
        Montants par mois, selon les dates enregistrées dans l’application.
      </p>
    </div>
  );
}

function GraphiqueAvancement({
  chantiers,
}: {
  chantiers: Chantier[];
}) {
  const actifs = chantiers
    .filter((c) => !["Terminé", "Annulé"].includes(c.statut))
    .slice(0, 6);

  if (actifs.length === 0) {
    return (
      <p className="rounded-xl bg-[#F7F5EF] p-5 text-sm text-[#78847D]">
        Aucun chantier actif pour le moment. Crée un chantier pour suivre son
        avancement ici.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {actifs.map((chantier) => {
        const avancement = Math.min(
          100,
          Math.max(0, montantValide(chantier.avancement))
        );

        return (
          <div key={chantier.id}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="truncate text-sm font-semibold text-[#273A36]">
                {chantier.nom}
              </p>
              <span className="shrink-0 text-sm font-bold text-[#173D3A]">
                {avancement}%
              </span>
            </div>

            <div
              className="h-2.5 overflow-hidden rounded-full bg-[#EDF0EA]"
              role="progressbar"
              aria-valuenow={avancement}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Avancement de ${chantier.nom}`}
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${avancement}%`,
                  backgroundColor: avancement >= 80 ? "#C77B51" : "#173D3A",
                }}
              />
            </div>

            <p className="mt-1.5 text-xs text-[#78847D]">
              Budget : {euro(montantValide(chantier.budget))}
              {chantier.dateFin
                ? ` · Fin prévue le ${dateCourte(chantier.dateFin)}`
                : ""}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  const [donnees, setDonnees] = useState<Donnees>(DONNEES_VIDES);
  const [charge, setCharge] = useState(false);
  const [dateActuelle, setDateActuelle] = useState<Date | null>(null);

  useEffect(() => {
    let actif = true;

    async function chargerDonnees() {
      const [factures, paiements, depenses, chantiers, devis, clients] =
        await Promise.all([
          lireApi<Facture>("/api/factures", "factures"),
          lireApi<Paiement>("/api/paiements", "paiements"),
          lireApi<Depense>("/api/depenses", "depenses"),
          lireApi<Chantier>("/api/chantiers", "chantiers"),
          lireApi<{ id: string; statut: string }>("/api/devis", "devis"),
          lireApi<{ id: string }>("/api/clients", "clients"),
        ]);

      if (!actif) return;

      // En cas d'échec d'une requête, on garde les données déjà affichées.
      //setDonnees((precedentes) => ({
        //factures: factures ?? precedentes.factures,
        //paiements: paiements ?? precedentes.paiements,
        //depenses: depenses ?? precedentes.depenses,
        //chantiers: chantiers ?? precedentes.chantiers,
        //devis: devis ?? precedentes.devis,
        //clients: clients ?? precedentes.clients,
      //}));

      // La date courante est lue après le montage, jamais pendant le rendu.
      setDateActuelle(new Date());
      setCharge(true);
    }

    const rafraichir = () => void chargerDonnees();

    rafraichir();

    window.addEventListener("focus", rafraichir);
    window.addEventListener("chantierflow-data-updated", rafraichir);

    return () => {
      actif = false;
      window.removeEventListener("focus", rafraichir);
      window.removeEventListener("chantierflow-data-updated", rafraichir);
    };
  }, []);

  const calculs = useMemo(() => {
    const factures = donnees.factures;
    const paiements = donnees.paiements;
    const depenses = donnees.depenses;
    const chantiers = donnees.chantiers;

    const totalFacture = factures.reduce(
      (somme, facture) => somme + montantValide(facture.montant),
      0
    );

    const totalEncaisse = paiements.reduce(
      (somme, paiement) => somme + montantValide(paiement.montant),
      0
    );

    const totalDepenses = depenses.reduce(
      (somme, depense) => somme + montantValide(depense.montant),
      0
    );

    const resteAEncaisser = Math.max(0, totalFacture - totalEncaisse);

    const budgetActif = chantiers
      .filter((c) => !["Annulé", "Terminé"].includes(c.statut))
      .reduce((somme, c) => somme + montantValide(c.budget), 0);

    const depensesParChantier = chantiers.map((chantier) => {
      const depense = depenses
        .filter((d) => d.chantierId === chantier.id)
        .reduce((somme, d) => somme + montantValide(d.montant), 0);

      const budget = montantValide(chantier.budget);

      return {
        ...chantier,
        depensesCalculees: depense,
        budgetCalcule: budget,
        tauxDepense: budget > 0 ? (depense / budget) * 100 : 0,
      };
    });

    // Aucun calcul de date courante si la date n'est pas encore disponible.
    const mois = dateActuelle
      ? lireMoisRecents(6, dateActuelle).map((m) => ({
          ...m,
          factures: factures
            .filter((f) => estMemeMois(f.date, m.annee, m.mois))
            .reduce((s, f) => s + montantValide(f.montant), 0),
          paiements: paiements
            .filter((p) => estMemeMois(p.date, m.annee, m.mois))
            .reduce((s, p) => s + montantValide(p.montant), 0),
          depenses: depenses
            .filter((d) => estMemeMois(d.date, m.annee, m.mois))
            .reduce((s, d) => s + montantValide(d.montant), 0),
        }))
      : [];

    const facturesMois = dateActuelle
      ? factures
          .filter((f) =>
            estMemeMois(
              f.date,
              dateActuelle.getFullYear(),
              dateActuelle.getMonth()
            )
          )
          .reduce((s, f) => s + montantValide(f.montant), 0)
      : 0;

    const paiementsMois = dateActuelle
      ? paiements
          .filter((p) =>
            estMemeMois(
              p.date,
              dateActuelle.getFullYear(),
              dateActuelle.getMonth()
            )
          )
          .reduce((s, p) => s + montantValide(p.montant), 0)
      : 0;

    const depensesMois = dateActuelle
      ? depenses
          .filter((d) =>
            estMemeMois(
              d.date,
              dateActuelle.getFullYear(),
              dateActuelle.getMonth()
            )
          )
          .reduce((s, d) => s + montantValide(d.montant), 0)
      : 0;

    const facturesImpayees = factures.filter(
      (f) => !["Payée", "Payé", "Annulée", "Annulé"].includes(f.statut)
    );

    const facturesEnRetard = factures.filter(
      (f) => f.statut === "En retard"
    );

    const chantiersActifs = chantiers.filter((c) =>
      ["En cours", "En pause", "À planifier"].includes(c.statut)
    );

    const alertesBudget = depensesParChantier.filter(
      (c) =>
        c.budgetCalcule > 0 &&
        c.tauxDepense >= 80 &&
        !["Annulé", "Terminé"].includes(c.statut)
    );

    const activite = [
      ...factures.map((f) => ({
        id: `f-${f.id}`,
        date: f.date,
        titre: `Facture ${f.numero}`,
        detail: f.clientNom || "Client",
        montant: montantValide(f.montant),
        type: "Facture",
      })),
      ...paiements.map((p) => ({
        id: `p-${p.id}`,
        date: p.date,
        titre: `Paiement ${p.factureNumero || ""}`.trim(),
        detail: p.clientNom || "Client",
        montant: montantValide(p.montant),
        type: "Paiement",
      })),
      ...depenses.map((d) => ({
        id: `d-${d.id}`,
        date: d.date,
        titre: d.description || "Dépense",
        detail: d.chantierNom || d.fournisseur || d.categorie || "Chantier",
        montant: montantValide(d.montant),
        type: "Dépense",
      })),
    ]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .slice(0, 6);

    return {
      totalFacture,
      totalEncaisse,
      totalDepenses,
      resteAEncaisser,
      budgetActif,
      mois,
      facturesMois,
      paiementsMois,
      depensesMois,
      facturesImpayees,
      facturesEnRetard,
      chantiersActifs,
      depensesParChantier,
      alertesBudget,
      activite,
    };
  }, [donnees, dateActuelle]);

  const dateAffichee = dateActuelle
    ? new Intl.DateTimeFormat("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(dateActuelle)
    : "";

  const tauxEncaissement =
    calculs.totalFacture > 0
      ? Math.min(100, (calculs.totalEncaisse / calculs.totalFacture) * 100)
      : 0;

  const resultatSimple = calculs.totalEncaisse - calculs.totalDepenses;

  if (!charge) {
    return (
      <main className="min-h-screen bg-[#F7F5EF] p-6">
        <div className="mx-auto max-w-7xl animate-pulse space-y-5">
          <div className="h-10 w-64 rounded-xl bg-[#E5E9E1]" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-36 rounded-2xl bg-white" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F5EF] px-4 py-6 text-[#273A36] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#78847D]">
              ChantierFlow · Pilotage
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#173D3A] sm:text-4xl">
              Tableau de bord
            </h1>
            <p className="mt-2 text-sm capitalize text-[#78847D]">
              {dateAffichee}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/rapports"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D9E2D7] bg-white px-4 py-2.5 text-sm font-semibold text-[#173D3A] transition hover:bg-[#EEF3EC]"
            >
              Voir les rapports ↗
            </a>
            <a
              href="/chantiers"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#173D3A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#24544D]"
            >
              + Nouveau chantier
            </a>
          </div>
        </header>

        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#173D3A]">
              Vue financière
            </h2>
            <span className="rounded-full bg-[#E8EEE5] px-3 py-1 text-xs font-semibold text-[#173D3A]">
              Toutes périodes
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <CarteIndicateur
              titre="Total facturé"
              valeur={euro(calculs.totalFacture)}
              description={`${donnees.factures.length} facture(s) enregistrée(s)`}
              symbole="↗"
              couleur="#E8EEE5"
            />
            <CarteIndicateur
              titre="Total encaissé"
              valeur={euro(calculs.totalEncaisse)}
              description={`${tauxEncaissement.toFixed(0)} % du montant facturé encaissé`}
              symbole="€"
              couleur="#E5EEE6"
            />
            <CarteIndicateur
              titre="Dépenses enregistrées"
              valeur={euro(calculs.totalDepenses)}
              description={`${donnees.depenses.length} dépense(s) enregistrée(s)`}
              symbole="↘"
              couleur="#F5E9E1"
            />
            <CarteIndicateur
              titre="Reste à encaisser"
              valeur={euro(calculs.resteAEncaisser)}
              description={`${calculs.facturesImpayees.length} facture(s) non réglée(s) selon leur statut`}
              symbole="◷"
              couleur="#F5E9E1"
            />
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-[#173D3A] p-5 text-white sm:col-span-2">
            <p className="text-sm text-white/70">
              Solde de trésorerie simplifié
            </p>
            <p className="mt-3 text-3xl font-bold">
              {euro(resultatSimple)}
            </p>
            <p className="mt-2 text-xs leading-5 text-white/70">
              Encaissements enregistrés moins dépenses enregistrées. Ce montant
              ne représente pas un solde bancaire réel.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E9E1] bg-white p-5">
            <p className="text-sm text-[#78847D]">Facturé ce mois-ci</p>
            <p className="mt-3 text-2xl font-bold text-[#173D3A]">
              {euro(calculs.facturesMois)}
            </p>
            <p className="mt-2 text-xs text-[#78847D]">
              Selon la date des factures
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E9E1] bg-white p-5">
            <p className="text-sm text-[#78847D]">Encaissé ce mois-ci</p>
            <p className="mt-3 text-2xl font-bold text-[#173D3A]">
              {euro(calculs.paiementsMois)}
            </p>
            <p className="mt-2 text-xs text-[#78847D]">
              Selon la date des paiements
            </p>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <CarteGraphique
            titre="Performance financière"
            description="Comparaison des factures, encaissements et dépenses sur 6 mois."
          >
            <GraphiqueBarres
              donnees={calculs.mois.map((m) => ({
                label: m.label,
                factures: m.factures,
                paiements: m.paiements,
                depenses: m.depenses,
              }))}
            />
          </CarteGraphique>

          <CarteGraphique
            titre="Suivi des chantiers"
            description={`${calculs.chantiersActifs.length} chantier(s) à planifier, en cours ou en pause.`}
          >
            <GraphiqueAvancement chantiers={donnees.chantiers} />
            <a
              href="/chantiers"
              className="mt-5 inline-flex text-sm font-semibold text-[#173D3A] hover:underline"
            >
              Gérer les chantiers →
            </a>
          </CarteGraphique>
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <CarteGraphique
            titre="Budget des chantiers"
            description="Dépenses cumulées comparées au budget prévu pour chaque chantier."
          >
            {calculs.depensesParChantier.length === 0 ? (
              <p className="rounded-xl bg-[#F7F5EF] p-5 text-sm text-[#78847D]">
                Aucun chantier enregistré. Les comparaisons budgétaires
                apparaîtront après la création de tes chantiers.
              </p>
            ) : (
              <div className="space-y-5">
                {calculs.depensesParChantier.slice(0, 6).map((chantier) => {
                  const taux =
                    chantier.budgetCalcule > 0
                      ? Math.min(100, chantier.tauxDepense)
                      : 0;

                  const depasse =
                    chantier.budgetCalcule > 0 &&
                    chantier.depensesCalculees > chantier.budgetCalcule;

                  return (
                    <div key={chantier.id}>
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#273A36]">
                            {chantier.nom}
                          </p>
                          <p className="mt-1 text-xs text-[#78847D]">
                            {euro(chantier.depensesCalculees)} dépensés sur{" "}
                            {euro(chantier.budgetCalcule)}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                            depasse
                              ? "bg-red-100 text-red-700"
                              : taux >= 80
                                ? "bg-orange-100 text-orange-800"
                                : "bg-[#E8EEE5] text-[#173D3A]"
                          }`}
                        >
                          {chantier.budgetCalcule > 0
                            ? `${chantier.tauxDepense.toFixed(0)} %`
                            : "Budget non défini"}
                        </span>
                      </div>

                      <div className="h-2.5 overflow-hidden rounded-full bg-[#EDF0EA]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${taux}%`,
                            backgroundColor: depasse
                              ? "#B91C1C"
                              : taux >= 80
                                ? "#C77B51"
                                : "#173D3A",
                          }}
                        />
                      </div>

                      {depasse && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          Budget dépassé de{" "}
                          {euro(
                            chantier.depensesCalculees -
                              chantier.budgetCalcule
                          )}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CarteGraphique>

          <CarteGraphique
            titre="Activité récente"
            description="Dernières factures, paiements et dépenses enregistrés."
          >
            {calculs.activite.length === 0 ? (
              <div className="rounded-xl bg-[#F7F5EF] p-5">
                <p className="text-sm font-semibold text-[#173D3A]">
                  Pas encore d’activité
                </p>
                <p className="mt-1 text-sm text-[#78847D]">
                  Les opérations apparaîtront ici dès leur enregistrement.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E9E1]">
                {calculs.activite.map((operation) => (
                  <div
                    key={operation.id}
                    className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                        operation.type === "Paiement"
                          ? "bg-[#E8EEE5] text-[#173D3A]"
                          : operation.type === "Dépense"
                            ? "bg-[#F5E9E1] text-[#9A5532]"
                            : "bg-[#EAF0EF] text-[#173D3A]"
                      }`}
                    >
                      {operation.type === "Paiement"
                        ? "€"
                        : operation.type === "Dépense"
                          ? "−"
                          : "↗"}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#273A36]">
                        {operation.titre}
                      </p>
                      <p className="mt-1 truncate text-xs text-[#78847D]">
                        {operation.detail} · {dateCourte(operation.date)}
                      </p>
                    </div>

                    <p
                      className={`shrink-0 text-sm font-bold ${
                        operation.type === "Dépense"
                          ? "text-[#9A5532]"
                          : "text-[#173D3A]"
                      }`}
                    >
                      {operation.type === "Dépense" ? "−" : "+"}
                      {euro(operation.montant)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CarteGraphique>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <CarteGraphique
            titre="Factures à surveiller"
            description="Factures en retard ou en attente de règlement."
          >
            {calculs.facturesImpayees.length === 0 ? (
              <p className="rounded-xl bg-[#E8EEE5] p-4 text-sm text-[#173D3A]">
                Aucune facture non réglée selon les statuts enregistrés.
              </p>
            ) : (
              <div className="space-y-3">
                {calculs.facturesImpayees.slice(0, 5).map((facture) => (
                  <div
                    key={facture.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E9E1] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#173D3A]">
                        {facture.numero}
                      </p>
                      <p className="mt-1 truncate text-xs text-[#78847D]">
                        {facture.clientNom} · {dateCourte(facture.date)}
                      </p>
                      <span
                        className={`mt-2 inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                          facture.statut === "En retard"
                            ? "bg-red-100 text-red-700"
                            : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {facture.statut || "À vérifier"}
                      </span>
                    </div>

                    <p className="shrink-0 text-sm font-bold text-[#173D3A]">
                      {euro(montantValide(facture.montant))}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <a
              href="/factures"
              className="mt-4 inline-flex text-sm font-semibold text-[#173D3A] hover:underline"
            >
              Voir toutes les factures →
            </a>
          </CarteGraphique>

          <CarteGraphique
            titre="Alertes budgétaires"
            description="Chantiers ayant consommé au moins 80 % de leur budget."
          >
            {calculs.alertesBudget.length === 0 ? (
              <div className="rounded-xl bg-[#E8EEE5] p-4">
                <p className="text-sm font-semibold text-[#173D3A]">
                  Aucun dépassement ou seuil d’alerte détecté
                </p>
                <p className="mt-1 text-xs leading-5 text-[#78847D]">
                  Les alertes sont calculées à partir du budget et des dépenses
                  associées à chaque chantier.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {calculs.alertesBudget.map((chantier) => (
                  <div
                    key={chantier.id}
                    className="rounded-xl border border-[#F0D8C8] bg-[#FCF5F0] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#75442D]">
                          {chantier.nom}
                        </p>
                        <p className="mt-1 text-xs text-[#9A5532]">
                          {euro(chantier.depensesCalculees)} dépensés sur{" "}
                          {euro(chantier.budgetCalcule)}
                        </p>
                      </div>

                      <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#9A5532]">
                        {chantier.tauxDepense.toFixed(0)} %
                      </span>
                    </div>

                    {chantier.depensesCalculees > chantier.budgetCalcule && (
                      <p className="mt-2 text-xs font-semibold text-red-700">
                        Dépassement :{" "}
                        {euro(
                          chantier.depensesCalculees - chantier.budgetCalcule
                        )}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CarteGraphique>
        </section>

        <footer className="border-t border-[#E5E9E1] py-4 text-center text-xs leading-5 text-[#78847D]">
          ChantierFlow · Indicateurs calculés à partir des données enregistrées
          sur cet appareil. Vérifie les montants et les statuts avant toute
          décision comptable.
        </footer>
      </div>
    </main>
  );
}
