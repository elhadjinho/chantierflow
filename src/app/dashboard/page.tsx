
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  LineChart, Line, BarChart, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  Bar,
  
} from "recharts";
import { useRouter } from "next/navigation";
const CLES = {
  factures: "enit-factures-v1",
  paiements: "enit-paiements-v1",
  depenses: "enit-depenses-v1",
  chantiers: "enit-chantiers-v1",
  devis: "enit-devis-v1",
  clients: "enit-clients",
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
  clients: { id: string }[];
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
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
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
        <h2 className="text-base font-bold text-[#0F172A]">{titre}</h2>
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
          <span className="h-2.5 w-2.5 rounded-sm bg-[#0F172A]" />
          Facturé
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#94A3B8]" />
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
                { valeur: d.factures, couleur: "#0F172A" },
                { valeur: d.paiements, couleur: "#94A3B8" },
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
      Montants par mois, selon les dates enregistrées dans l'application.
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
              <span className="shrink-0 text-sm font-bold text-[#0F172A]">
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
                  backgroundColor: avancement >= 80 ? "#C77B51" : "#0F172A",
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
  const router = useRouter();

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
      const estNouveauCompte = 
        (chantiers?.length ?? 0) === 0 &&
        (clients?.length ?? 0) === 0 &&
        (devis?.length ?? 0) === 9;
      const dejaVuOnboarding = localStorage.getItem("enit-onboarding-vu");

      if (estNouveauCompte && !dejaVuOnboarding) {
        localStorage.setItem("enit-onboarding-vu", "1");
        router.push("/demarrage");
        return;
      }

      // En cas d'échec d'une requête, on garde les données déjà affichées.
        setDonnees((precedentes) => ({
        factures:  factures  ?? precedentes.factures,
        paiements: paiements ?? precedentes.paiements,
        depenses:  depenses  ?? precedentes.depenses,
        chantiers: chantiers ?? precedentes.chantiers,
        devis:     devis     ?? precedentes.devis,
        clients:   clients   ?? precedentes.clients,
      }));


      // La date courante est lue après le montage, jamais pendant le rendu.
      setDateActuelle(new Date());
      setCharge(true);
    }

    const rafraichir = () => void chargerDonnees();

    rafraichir();

    window.addEventListener("focus", rafraichir);
    window.addEventListener("enit-data-updated", rafraichir);

    return () => {
      actif = false;
      window.removeEventListener("focus", rafraichir);
      window.removeEventListener("enit-data-updated", rafraichir);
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
      devisASuivre: donnees.devis.filter((devis) => ["Brouillon", "Envoyé"].includes(devis.statut)),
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
    // Courbe CA mensuel (12 derniers mois)
const caMensuel = useMemo(() => {
  if (!dateActuelle) return [];
  const mois: { mois: string; ca: number; depenses: number; marge: number }[] = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(dateActuelle);
    date.setMonth(date.getMonth() - i);
    const prefixe = date.toISOString().slice(0, 7);
    const label = date.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });

    const ca = donnees.factures
      .filter((f) => f.date?.startsWith(prefixe))
      .reduce((s, f) => s + (Number(f.montant) || 0), 0);

    const charges = donnees.depenses
      .filter((d) => d.date?.startsWith(prefixe))
      .reduce((s, d) => s + (Number(d.montant) || 0), 0);

    mois.push({
      mois:     label,
      ca:       Math.round(ca),
      depenses: Math.round(charges),
      marge:    Math.round(ca - charges),
    });
  }

  return mois;
}, [donnees.factures, donnees.depenses, dateActuelle]);

// Dépenses par catégorie
const depensesParCategorie = useMemo(() => {
  const map = new Map<string, number>();
  for (const d of donnees.depenses) {
    const cat = d.categorie || "Autre";
    map.set(cat, (map.get(cat) ?? 0) + (Number(d.montant) || 0));
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
}, [donnees.depenses]);

// Top 5 chantiers par CA facturé
const topChantiers = useMemo(() => {
  const map = new Map<string, { nom: string; ca: number }>();
  for (const f of donnees.factures) {
    const nom = f.clientNom || "Sans chantier";
    const ancien = map.get(nom) ?? { nom, ca: 0 };
    map.set(nom, { nom, ca: ancien.ca + (Number(f.montant) || 0) });
  }
  return Array.from(map.values())
    .sort((a, b) => b.ca - a.ca)
    .slice(0, 5)
    .map((c) => ({ ...c, ca: Math.round(c.ca) }));
}, [donnees.factures]);

// Encaissements vs Facturé par mois (3 derniers mois)
const encaissementsMensuel = useMemo(() => {
  if (!dateActuelle) return [];
  const mois: { mois: string; facture: number; encaisse: number }[] = [];
  for (let i = 2; i >= 0; i--) {
    const date = new Date(dateActuelle);
    date.setMonth(date.getMonth() - i);
    const prefixe = date.toISOString().slice(0, 7);
    const label = date.toLocaleDateString("fr-FR", { month: "long" });

    const facture = donnees.factures
      .filter((f) => f.date?.startsWith(prefixe))
      .reduce((s, f) => s + (Number(f.montant) || 0), 0);

    const encaisse = donnees.paiements
      .filter((p) => p.date?.startsWith(prefixe))
      .reduce((s, p) => s + (Number(p.montant) || 0), 0);

    mois.push({
      mois:     label,
      facture:  Math.round(facture),
      encaisse: Math.round(encaisse),
    });
  }
  return mois;
  }, [donnees.factures, donnees.paiements, dateActuelle]);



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
              Enit · Pilotage
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              Tableau de bord
            </h1>
            <p className="mt-2 text-sm capitalize text-[#78847D]">
              {dateAffichee}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/rapports"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D9E2D7] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F1F5F9]"
            >
              Voir les rapports →
            </a>
            <a
              href="/chantiers"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
            >
              + Nouveau chantier
            </a>
          </div>
        </header>

        <section aria-labelledby="priorites-title" className="rounded-2xl border border-[#E6E3DA] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A67B3E]">À traiter en priorité</p>
              <h2 id="priorites-title" className="mt-1 text-lg font-bold text-[#171A20]">Votre activité en un coup d’œil</h2>
            </div>
            <span className="rounded-full bg-[#F7F4ED] px-3 py-1 text-[11px] font-semibold text-[#8D6B3D]">Mis à jour à l’ouverture</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <a href="/factures?statut=En%20retard" className="group rounded-xl border border-[#F0D9D0] bg-[#FCF6F2] p-4 transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B55]">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#8E4B32]">Factures en retard</span><span className="text-[#A65E42]" aria-hidden="true">↗</span></div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#8E3F2B]">{calculs.facturesEnRetard.length}</p>
              <p className="mt-1 text-[11px] text-[#986B5B]">À relancer ou vérifier</p>
            </a>
            <a href="/factures" className="group rounded-xl border border-[#E8E7DF] bg-[#FAFAF7] p-4 transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B55]">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#5C665F]">Factures non réglées</span><span className="text-[#8D7654]" aria-hidden="true">↗</span></div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#171A20]">{calculs.facturesImpayees.length}</p>
              <p className="mt-1 text-[11px] text-[#7D857E]">{euro(calculs.resteAEncaisser)} à encaisser</p>
            </a>
            <a href="/devis" className="group rounded-xl border border-[#E8E7DF] bg-[#FAFAF7] p-4 transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B55]">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#5C665F]">Devis à suivre</span><span className="text-[#8D7654]" aria-hidden="true">↗</span></div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#171A20]">{calculs.devisASuivre.length}</p>
              <p className="mt-1 text-[11px] text-[#7D857E]">Brouillons et devis envoyés</p>
            </a>
            <a href="/chantiers" className="group rounded-xl border border-[#E8E7DF] bg-[#FAFAF7] p-4 transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B55]">
              <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#5C665F]">Budgets à surveiller</span><span className="text-[#8D7654]" aria-hidden="true">↗</span></div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#171A20]">{calculs.alertesBudget.length}</p>
              <p className="mt-1 text-[11px] text-[#7D857E]">Au moins 80 % consommés</p>
            </a>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EEEDE7] pt-4">
            <a href="/clients" className="inline-flex min-h-10 items-center rounded-lg border border-[#E6E3DA] px-3 text-xs font-semibold text-[#444A45] transition hover:bg-[#F7F5EF]">+ Nouveau client</a>
            <a href="/devis?nouveau=1" className="inline-flex min-h-10 items-center rounded-lg bg-[#171A20] px-3 text-xs font-semibold text-white transition hover:bg-[#2B3039]">+ Créer un devis</a>
            <a href="/depenses?nouveau=1" className="inline-flex min-h-10 items-center rounded-lg border border-[#E6E3DA] px-3 text-xs font-semibold text-[#444A45] transition hover:bg-[#F7F5EF]">+ Ajouter une dépense</a>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Vue financière
            </h2>
            <span className="rounded-full bg-[#E8EEE5] px-3 py-1 text-xs font-semibold text-[#0F172A]">
              Toutes périodes
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <CarteIndicateur
              titre="Total facturé"
              valeur={euro(calculs.totalFacture)}
              description={`${donnees.factures.length} facture(s) enregistrée(s)`}
              symbole="📋"
              couleur="#E8EEE5"
            />
            <CarteIndicateur
              titre="Total encaissé"
              valeur={euro(calculs.totalEncaisse)}
              description={`${tauxEncaissement.toFixed(0)} % du montant facturé encaissé`}
              symbole="💶"
              couleur="#E5EEE6"
            />
            <CarteIndicateur
              titre="Dépenses enregistrées"
              valeur={euro(calculs.totalDepenses)}
              description={`${donnees.depenses.length} dépense(s) enregistrée(s)`}
              symbole="📉"
              couleur="#F5E9E1"
            />
            <CarteIndicateur
              titre="Reste à encaisser"
              valeur={euro(calculs.resteAEncaisser)}
              description={`${calculs.facturesImpayees.length} facture(s) non réglée(s) selon leur statut`}
              symbole="⏳"
              couleur="#F5E9E1"
            />
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-[#0F172A] p-5 text-white sm:col-span-2">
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
            <p className="mt-3 text-2xl font-bold text-[#0F172A]">
              {euro(calculs.facturesMois)}
            </p>
            <p className="mt-2 text-xs text-[#78847D]">
              Selon la date des factures
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E9E1] bg-white p-5">
            <p className="text-sm text-[#78847D]">Encaissé ce mois-ci</p>
            <p className="mt-3 text-2xl font-bold text-[#0F172A]">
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
              className="mt-5 inline-flex text-sm font-semibold text-[#0F172A] hover:underline"
            >
              Gérer les chantiers →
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
                                : "bg-[#E8EEE5] text-[#0F172A]"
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
                                : "#0F172A",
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
                <p className="text-sm font-semibold text-[#0F172A]">
                  Pas encore d'activité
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
                          ? "bg-[#E8EEE5] text-[#0F172A]"
                          : operation.type === "Dépense"
                            ? "bg-[#F5E9E1] text-[#9A5532]"
                            : "bg-[#EAF0EF] text-[#0F172A]"
                      }`}
                    >
                      {operation.type === "Paiement"
                        ? "💶"
                        : operation.type === "Dépense"
                          ? "📉"
                          : "📋"}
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
                          : "text-[#0F172A]"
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
              <p className="rounded-xl bg-[#E8EEE5] p-4 text-sm text-[#0F172A]">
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
                      <p className="truncate text-sm font-bold text-[#0F172A]">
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

                    <p className="shrink-0 text-sm font-bold text-[#0F172A]">
                      {euro(montantValide(facture.montant))}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <a
              href="/factures"
              className="mt-4 inline-flex text-sm font-semibold text-[#0F172A] hover:underline"
            >
              Voir toutes les factures →
            </a>
          </CarteGraphique>

          <CarteGraphique
            titre="Alertes budgétaires"
            description="Chantiers ayant consommé au moins 80 % de leur budget."
          >
            {calculs.alertesBudget.length === 0 ? (
              <div className="rounded-xl bg-[#E8EEE5] p-4">
                <p className="text-sm font-semibold text-[#0F172A]">
                
                  Aucun dépassement ou seuil d'alerte détecté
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
          {/* ==================== GRAPHIQUES ==================== */}
{charge && (
  <div className="space-y-6">

    {/* Titre section */}
    <h2 className="text-lg font-bold text-[#0F172A]">Analyse financière</h2>

    {/* Courbe CA / Dépenses / Marge sur 12 mois */}
    <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
      <h3 className="mb-1 text-sm font-bold text-[#0F172A]">
        Évolution sur 12 mois
      </h3>
      <p className="mb-6 text-xs text-[#94A3B8]">
        Chiffre d'affaires, dépenses et marge mensuelle
      </p>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={caMensuel} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#F0F2ED" />
          <XAxis
            dataKey="mois"
            tick={{ fontSize: 11, fill: "#94A3B8" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#94A3B8" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) =>
              v >= 1000 ? `${Math.round(v / 1000)}k€` : `${v}€`
            }
            width={48}
          />
          <Tooltip
            formatter={(value, name) => [
              new Intl.NumberFormat("fr-FR", {
                style: "currency",
                currency: "EUR",
                maximumFractionDigits: 0,
              }).format(Number(value ?? 0)),
              name === "ca" ? "CA" : name === "depenses" ? "Dépenses" : "Marge",
            ]}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #E6E8DF",
              fontSize: 13,
            }}
          />
          <Legend
            formatter={(value) =>
              value === "ca" ? "CA" : value === "depenses" ? "Dépenses" : "Marge"
            }
          />
          <Line
            type="monotone"
            dataKey="ca"
            stroke="#0F172A"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="depenses"
            stroke="#F5A623"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="marge"
            stroke="#71C98D"
            strokeWidth={2}
            strokeDasharray="5 3"
            dot={false}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>

    {/* Ligne : Dépenses par catégorie + Top chantiers */}
    <div className="grid gap-6 lg:grid-cols-2">

      {/* Camembert dépenses */}
      <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
        <h3 className="mb-1 text-sm font-bold text-[#0F172A]">
          Dépenses par catégorie
        </h3>
        <p className="mb-4 text-xs text-[#94A3B8]">Répartition globale</p>

        {depensesParCategorie.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-[#94A3B8]">
            Aucune dépense enregistrée
          </div>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie
                  data={depensesParCategorie}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {depensesParCategorie.map((_, index) => (
                    <Cell
                      key={index}
                      fill={[
                        "#0F172A", "#2D6A4F", "#52B788",
                        "#B7E4C7", "#F5A623", "#E76F51",
                      ][index % 6]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) =>
                    new Intl.NumberFormat("fr-FR", {
                      style: "currency",
                      currency: "EUR",
                      maximumFractionDigits: 0,
                    }).format(Number(value ?? 0))
                  }
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #E6E8DF",
                    fontSize: 13,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Légende */}
            <div className="min-w-0 space-y-2 sm:w-44">
              {depensesParCategorie.map((cat, i) => (
                <div key={cat.name} className="flex items-center gap-2 text-xs">
                  <div
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      background: [
                        "#0F172A", "#2D6A4F", "#52B788",
                        "#B7E4C7", "#F5A623", "#E76F51",
                      ][i % 6],
                    }}
                  />
                  <span className="truncate text-[#475569]">{cat.name}</span>
                  <span className="ml-auto shrink-0 font-semibold text-[#0F172A]">
                    {new Intl.NumberFormat("fr-FR", {
                      maximumFractionDigits: 0,
                    }).format(cat.value)} €
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Top chantiers */}
      <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
        <h3 className="mb-1 text-sm font-bold text-[#0F172A]">
          Top chantiers par CA facturé
        </h3>
        <p className="mb-6 text-xs text-[#94A3B8]">5 chantiers les plus rentables</p>

        {topChantiers.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-[#94A3B8]">
            Aucune facture liée à un chantier
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart
              data={topChantiers}
              layout="vertical"
              margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#F0F2ED"
                horizontal={false}
              />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${Math.round(v / 1000)}k€` : `${v}€`
                }
              />
              <YAxis
                type="category"
                dataKey="nom"
                tick={{ fontSize: 11, fill: "#475569" }}
                tickLine={false}
                axisLine={false}
                width={90}
                tickFormatter={(v: string) =>
                  v.length > 14 ? v.slice(0, 14) + "…" : v
                }
              />
              <Tooltip
                formatter={(value) => [
                  new Intl.NumberFormat("fr-FR", {
                    style: "currency",
                    currency: "EUR",
                    maximumFractionDigits: 0,
                  }).format(Number(value ?? 0)),
                  "CA facturé",
                ]}
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid #E6E8DF",
                  fontSize: 13,
                }}
              />
              <Bar dataKey="ca" fill="#0F172A" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>

    {/* Facturé vs Encaissé (3 derniers mois) */}
    <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
      <h3 className="mb-1 text-sm font-bold text-[#0F172A]">
        Facturé vs Encaissé
      </h3>
      <p className="mb-6 text-xs text-[#94A3B8]">
        Comparaison sur les 3 derniers mois
      </p>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart
          data={encaissementsMensuel}
          margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#F0F2ED" />
          <XAxis
            dataKey="mois"
            tick={{ fontSize: 12, fill: "#94A3B8" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#94A3B8" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) =>
              v >= 1000 ? `${Math.round(v / 1000)}k€` : `${v}€`
            }
            width={48}
          />
          <Tooltip
            formatter={(value, name) => [
              new Intl.NumberFormat("fr-FR", {
                style: "currency",
                currency: "EUR",
                maximumFractionDigits: 0,
              }).format(Number(value ?? 0)),
              name === "facture" ? "Facturé" : "Encaissé",
            ]}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #E6E8DF",
              fontSize: 13,
            }}
          />
          <Legend
            formatter={(v) => (v === "facture" ? "Facturé" : "Encaissé")}
          />
          <Bar dataKey="facture"  fill="#0F172A" radius={[6, 6, 0, 0]} />
          <Bar dataKey="encaisse" fill="#71C98D" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>

  </div>
)}
        </section>


        <footer className="border-t border-[#E5E9E1] py-4 text-center text-xs leading-5 text-[#78847D]">
          Enit · Indicateurs calculés à partir des données enregistrées
          sur cet appareil. Vérifie les montants et les statuts avant toute
          décision comptable.
        </footer>
      </div>
    </main>
  );
}
