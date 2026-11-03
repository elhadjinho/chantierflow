
"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

type Client = {
  id: string;
  nom: string;
  entreprise: string;
  email: string;
  telephone: string;
};

type StatutChantier =
  | "A planifier"
  | "En cours"
  | "En pause"
  | "Terminer"
  | "Annuler";

type Chantier = {
  id: string;
  nom: string;
  clientId: string;
  clientNom: string;
  adresse: string;
  dateDebut: string;
  dateFin: string;
  budget: number;
  avancement: number;
  statut: StatutChantier;
  description: string;
  createdAt: string;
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
  reference: string;
};


const statuts: StatutChantier[] = [
  "A planifier",
  "En cours",
  "En pause",
  "Terminer",
  "Annuler",
];

const champClass =
  "mt-1 w-full rounded-xl border border-[#DDE5DD] bg-white px-3 py-2.5 text-sm text-[#173D3A] outline-none transition placeholder:text-gray-400 focus:border-[#507A68] focus:ring-2 focus:ring-[#B8D0B7]/50";

const boutonSecondaire =
  "rounded-xl border border-[#DDE5DD] bg-white px-4 py-2.5 text-sm font-medium text-[#173D3A] transition hover:bg-[#F2F5EF]";

function formatMontant(montant: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(montant);
}

function dateLisible(date: string) {
  if (!date) return "Non définie";

  const [annee, mois, jour] = date.split("-").map(Number);

  if (!annee || !mois || !jour) return date;

  return new Date(annee, mois - 1, jour).toLocaleDateString("fr-FR");
}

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

function nouveauFormulaire() {
  return {
    nom: "",
    clientId: "",
    adresse: "",
    dateDebut: "",
    dateFin: "",
    budget: "",
    avancement: "0",
    statut: "A planifier" as StatutChantier,
    description: "",
  };
}

export default function ChantiersPage() {
  // Les états commencent avec des valeurs identiques côté serveur
  // et côté navigateur pour éviter les erreurs d'hydratation.
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [depenses, setDepenses] = useState<Depense[]>([]);
  const [charge, setCharge] = useState(false);

  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("Tous");
  const [formulaire, setFormulaire] = useState(nouveauFormulaire);
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [editionId, setEditionId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Chantier | null>(null);
  const [erreur, setErreur] = useState("");
  const [erreurGlobale, setErreurGlobale] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);
  const minuteurAvancement = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Chargement des chantiers et des clients depuis l'API (Supabase).
  // Les dépenses restent en local tant que leur table n'existe pas.
  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resChantiers, resClients, resDepenses] = await Promise.all([
          appelApi<{ chantiers: Chantier[] }>("/api/chantiers"),
          appelApi<{ clients: Client[] }>("/api/clients"),
          appelApi<{ depenses: Depense[] }>("/api/depenses"),
        ]);

        if (!actif) return;

        setChantiers(resChantiers.chantiers);
        setClients(resClients.clients);
        setDepenses(Array.isArray(resDepenses.depenses) ? resDepenses.depenses : []);
      } catch (error) {
        if (actif) {
          setErreurGlobale(
            error instanceof Error
              ? error.message
              : "Impossible de charger les données.",
          );
        }
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();

    return () => {
      actif = false;
      if (minuteurAvancement.current) clearTimeout(minuteurAvancement.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chantiersFiltres = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase("fr");

    return chantiers.filter((chantier) => {
      const correspondRecherche =
        !terme ||
        chantier.nom.toLocaleLowerCase("fr").includes(terme) ||
        chantier.clientNom.toLocaleLowerCase("fr").includes(terme) ||
        chantier.adresse.toLocaleLowerCase("fr").includes(terme);

      const correspondStatut =
        filtreStatut === "Tous" ||
        chantier.statut === filtreStatut;

      return correspondRecherche && correspondStatut;
    });
  }, [chantiers, recherche, filtreStatut]);

  const statistiques = useMemo(() => {
    const actifs = chantiers.filter(
      (chantier) =>
        chantier.statut === "En cours" ||
        chantier.statut === "En pause",
    );

    const totalBudget = chantiers.reduce(
      (total, chantier) =>
        total + (Number(chantier.budget) || 0),
      0,
    );

    const totalDepenses = depenses.reduce(
      (total, depense) =>
        total + (Number(depense.montant) || 0),
      0,
    );

    return {
      total: chantiers.length,
      actifs: actifs.length,
      termines: chantiers.filter(
        (c) => c.statut === "Terminer",
      ).length,
      budget: totalBudget,
      depenses: totalDepenses,
      restant: totalBudget - totalDepenses,
    };
  }, [chantiers, depenses]);

  function calculerFinancesChantier(chantier: Chantier) {
    const depensesChantier = depenses.filter(
      (depense) =>
        String(depense.chantierId) === String(chantier.id),
    );

    const totalDepenses = depensesChantier.reduce(
      (total, depense) =>
        total + (Number(depense.montant) || 0),
      0,
    );

    const budgetRestant =
      (Number(chantier.budget) || 0) - totalDepenses;

    const tauxConsommation =
      chantier.budget > 0
        ? (totalDepenses / chantier.budget) * 100
        : totalDepenses > 0
          ? 100
          : 0;

    return {
      depensesChantier,
      totalDepenses,
      budgetRestant,
      tauxConsommation,
      alerte: tauxConsommation >= 80,
      depassement: totalDepenses > chantier.budget,
    };
  }

  async function actualiserClients() {
    try {
      const { clients: liste } = await appelApi<{ clients: Client[] }>(
        "/api/clients",
      );
      setClients(liste);
    } catch (error) {
      setErreurGlobale(
        error instanceof Error
          ? error.message
          : "Impossible de rafraîchir les clients.",
      );
    }
  }

  async function actualiserDepenses() {
    try {
      const { depenses: liste } = await appelApi<{ depenses: Depense[] }>(
        "/api/depenses",
      );
      setDepenses(Array.isArray(liste) ? liste : []);
    } catch {
      setDepenses([]);
    }
  }

  function ouvrirCreation() {
    setFormulaire(nouveauFormulaire());
    setEditionId(null);
    setErreur("");
    setFormulaireOuvert(true);
  }

  function ouvrirEdition(chantier: Chantier) {
    setFormulaire({
      nom: chantier.nom,
      clientId: String(chantier.clientId),
      adresse: chantier.adresse,
      dateDebut: chantier.dateDebut,
      dateFin: chantier.dateFin,
      budget: String(chantier.budget),
      avancement: String(chantier.avancement),
      statut: chantier.statut,
      description: chantier.description,
    });

    setEditionId(chantier.id);
    setErreur("");
    setDetail(null);
    setFormulaireOuvert(true);
  }

  // Remplace un chantier dans la liste (et dans le panneau de détail).
  function appliquerChantier(chantier: Chantier) {
    setChantiers((anciens) =>
      anciens.map((c) => (c.id === chantier.id ? chantier : c)),
    );
    setDetail((actuel) => (actuel?.id === chantier.id ? chantier : actuel));
  }

  async function enregistrerChantier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enregistrement) return;
    setErreur("");

    const nom = formulaire.nom.trim();
    const budget = Number(formulaire.budget);
    const avancement = Number(formulaire.avancement);

    const client = clients.find((item) => item.id === formulaire.clientId);

    if (!nom) {
      setErreur("Le nom du chantier est obligatoire.");
      return;
    }

    if (!client) {
      setErreur("Sélectionne un client existant.");
      return;
    }

    if (
      formulaire.budget.trim() === "" ||
      !Number.isFinite(budget) ||
      budget < 0
    ) {
      setErreur("Saisis un budget valide, égal ou supérieur à zéro.");
      return;
    }

    if (!Number.isFinite(avancement) || avancement < 0 || avancement > 100) {
      setErreur("L'avancement doit être compris entre 0 et 100 %.");
      return;
    }

    if (
      formulaire.dateDebut &&
      formulaire.dateFin &&
      formulaire.dateFin < formulaire.dateDebut
    ) {
      setErreur("La date de fin doit être postérieure à la date de début.");
      return;
    }

    const payload = {
      nom,
      clientId: client.id,
      adresse: formulaire.adresse.trim(),
      dateDebut: formulaire.dateDebut,
      dateFin: formulaire.dateFin,
      budget,
      avancement:
        formulaire.statut === "Terminer" ? 100 : Math.round(avancement),
      statut: formulaire.statut,
      description: formulaire.description.trim(),
    };

    setEnregistrement(true);

    try {
      if (editionId) {
        const { chantier } = await appelApi<{ chantier: Chantier }>(
          `/api/chantiers/${editionId}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        appliquerChantier(chantier);
      } else {
        const { chantier } = await appelApi<{ chantier: Chantier }>(
          "/api/chantiers",
          { method: "POST", body: JSON.stringify(payload) },
        );
        setChantiers((anciens) => [chantier, ...anciens]);
      }

      setFormulaireOuvert(false);
      setEditionId(null);
      setFormulaire(nouveauFormulaire());
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'enregistrer le chantier.",
      );
    } finally {
      setEnregistrement(false);
    }
  }

  async function supprimerChantier(chantier: Chantier) {
    const confirme = window.confirm(
      `Supprimer le chantier « ${chantier.nom} » ? Cette action est irréversible.`,
    );

    if (!confirme) return;

    setErreurGlobale("");

    try {
      await appelApi(`/api/chantiers/${chantier.id}`, { method: "DELETE" });

      setChantiers((anciens) => anciens.filter((c) => c.id !== chantier.id));

      if (detail?.id === chantier.id) {
        setDetail(null);
      }
    } catch (error) {
      setErreurGlobale(
        error instanceof Error
          ? error.message
          : "Impossible de supprimer le chantier.",
      );
    }
  }

  async function changerStatut(id: string, statut: StatutChantier) {
    const avant = chantiers.find((c) => c.id === id);
    if (!avant) return;

    // Mise à jour immédiate de l'écran, annulée si le serveur refuse.
    appliquerChantier({
      ...avant,
      statut,
      avancement: statut === "Terminer" ? 100 : avant.avancement,
    });

    try {
      const { chantier } = await appelApi<{ chantier: Chantier }>(
        `/api/chantiers/${id}`,
        { method: "PATCH", body: JSON.stringify({ statut }) },
      );
      appliquerChantier(chantier);
    } catch (error) {
      appliquerChantier(avant);
      setErreurGlobale(
        error instanceof Error
          ? error.message
          : "Impossible de modifier le statut.",
      );
    }
  }

  function mettreAJourAvancement(id: string, valeur: number) {
    const avant = chantiers.find((c) => c.id === id);
    if (!avant) return;

    const avancement = Math.max(0, Math.min(100, Math.round(valeur)));

    appliquerChantier({
      ...avant,
      avancement,
      statut:
        avancement === 100
          ? "Terminer"
          : avant.statut === "Terminer"
            ? "En cours"
            : avant.statut,
    });

    // Le curseur déclenche beaucoup d'événements : on n'envoie
    // au serveur que la dernière valeur, après une courte pause.
    if (minuteurAvancement.current) clearTimeout(minuteurAvancement.current);

    minuteurAvancement.current = setTimeout(async () => {
      try {
        const { chantier } = await appelApi<{ chantier: Chantier }>(
          `/api/chantiers/${id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              avancement,
              statut:
                avancement === 100
                  ? "Terminer"
                  : avant.statut === "Terminer"
                    ? "En cours"
                    : avant.statut,
            }),
          },
        );
        appliquerChantier(chantier);
      } catch (error) {
        appliquerChantier(avant);
        setErreurGlobale(
          error instanceof Error
            ? error.message
            : "Impossible de modifier l'avancement.",
        );
      }
    }, 500);
  }

  function badgeStatut(statut: StatutChantier) {
    const styles: Record<StatutChantier, string> = {
      "A planifier": "bg-slate-100 text-slate-700",
      "En cours": "bg-emerald-100 text-emerald-800",
      "En pause": "bg-amber-100 text-amber-800",
      Terminer: "bg-[#DDEBDD] text-[#24553C]",
      Annuler: "bg-rose-100 text-rose-700",
    };

    return (
      <span
        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles[statut]}`}
      >
        {statut}
      </span>
    );
  }

  return (
    <div className="min-h-screen space-y-7 bg-[#F7F5EF] text-[#173D3A]">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#71877A]">
            Gestion opérationnelle
          </p>
          <h1 className="text-3xl font-bold tracking-tight">
            Chantiers
          </h1>
          <p className="mt-2 text-sm text-[#718077]">
            Planifie tes travaux et suis leur avancement en un seul endroit.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            actualiserClients();
            ouvrirCreation();
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#173D3A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#24564D]"
        >
          <span className="text-lg">+</span> Nouveau chantier
        </button>
      </section>

      {erreurGlobale && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {erreurGlobale}
        </div>
      )}

      {!charge ? (
        <div className="rounded-2xl border border-[#E6E8DF] bg-white p-12 text-center text-sm text-[#7C897F]">
          Chargement des données...
        </div>
      ) : (
        <>
          {clients.length === 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <strong>Aucun client disponible.</strong> Crée d'abord un client dans la rubrique Clients pour pouvoir lui associer un chantier.
            </div>
          )}

          {erreur && !formulaireOuvert && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              {erreur}
            </div>
          )}

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Total des chantiers",
                valeur: statistiques.total.toString(),
                description: "Chantiers enregistrés",
                symbole: "▦",
              },
              {
                label: "Chantiers actifs",
                valeur: statistiques.actifs.toString(),
                description: "En cours ou en pause",
                symbole: "↗",
              },
              {
                label: "Chantiers terminés",
                valeur: statistiques.termines.toString(),
                description: "Travaux achevés",
                symbole: "✓",
              },
              {
                label: "Budget total",
                valeur: formatMontant(statistiques.budget),
                description: "Budget prévisionnel cumulé",
                symbole: "€",
              },
            ].map((carte) => (
              <div
                key={carte.label}
                className="rounded-2xl border border-[#E6E8DF] bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-[#718077]">
                    {carte.label}
                  </p>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF0E8] font-bold text-[#24564D]">
                    {carte.symbole}
                  </span>
                </div>
                <p className="mt-4 text-2xl font-bold tracking-tight">
                  {carte.valeur}
                </p>
                <p className="mt-1 text-xs text-[#879187]">
                  {carte.description}
                </p>
              </div>
            ))}
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#718077]">
                Dépenses enregistrées
              </p>
              <p className="mt-3 text-2xl font-bold">
                {formatMontant(statistiques.depenses)}
              </p>
              <p className="mt-1 text-xs text-[#879187]">
                Toutes les dépenses enregistrées
              </p>
            </div>

            <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#718077]">
                Budget restant global
              </p>
              <p
                className={`mt-3 text-2xl font-bold ${
                  statistiques.restant < 0
                    ? "text-rose-700"
                    : "text-[#24553C]"
                }`}
              >
                {formatMontant(statistiques.restant)}
              </p>
              <p className="mt-1 text-xs text-[#879187]">
                Budget cumulé moins toutes les dépenses
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#E6E8DF] bg-white shadow-sm">
            <div className="flex flex-col gap-4 border-b border-[#EDF0E9] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold">
                  Tous les chantiers
                </h2>
                <p className="mt-1 text-sm text-[#7C897F]">
                  {chantiersFiltres.length} résultat(s)
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher un chantier..."
                  aria-label="Rechercher un chantier"
                  className="w-full rounded-xl border border-[#DDE5DD] px-3 py-2.5 text-sm outline-none focus:border-[#507A68] sm:w-64"
                />

                <select
                  value={filtreStatut}
                  onChange={(e) =>
                    setFiltreStatut(e.target.value)
                  }
                  aria-label="Filtrer par statut"
                  className="rounded-xl border border-[#DDE5DD] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#507A68]"
                >
                  <option value="Tous">Tous les statuts</option>
                  {statuts.map((statut) => (
                    <option key={statut} value={statut}>
                      {statut}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {chantiersFiltres.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EAF0E8] text-3xl text-[#24564D]">
                  ⌂
                </div>
                <h3 className="mt-5 text-lg font-bold">
                  {chantiers.length === 0
                    ? "Ton premier chantier commence ici"
                    : "Aucun résultat trouvé"}
                </h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-[#7C897F]">
                  {chantiers.length === 0
                    ? "Crée un chantier, associe-le à un client et suis son avancement tout au long des travaux."
                    : "Essaie une autre recherche ou modifie le filtre de statut."}
                </p>
                {chantiers.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      actualiserClients();
                      ouvrirCreation();
                    }}
                    className="mt-5 rounded-xl bg-[#173D3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#24564D]"
                  >
                    Créer mon premier chantier
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#EDF0E9]">
                {chantiersFiltres.map((chantier) => {
                  const finances =
                    calculerFinancesChantier(chantier);

                  return (
                    <article
                      key={chantier.id}
                      className="p-5 transition hover:bg-[#FBFCF9]"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            actualiserDepenses();
                            setDetail(chantier);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold hover:text-[#507A68]">
                              {chantier.nom}
                            </h3>
                            {badgeStatut(chantier.statut)}
                          </div>
                          <p className="mt-1.5 text-sm text-[#718077]">
                            Client : {chantier.clientNom}
                          </p>
                          {chantier.adresse && (
                            <p className="mt-1 text-xs text-[#879187]">
                              ⌖ {chantier.adresse}
                            </p>
                          )}
                        </button>

                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:w-[460px]">
                          <div>
                            <p className="text-xs text-[#879187]">
                              Budget
                            </p>
                            <p className="mt-1 text-sm font-bold">
                              {formatMontant(chantier.budget)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-[#879187]">
                              Dépenses
                            </p>
                            <p className="mt-1 text-sm font-bold">
                              {formatMontant(finances.totalDepenses)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-[#879187]">
                              Date de fin
                            </p>
                            <p className="mt-1 text-sm font-semibold">
                              {dateLisible(chantier.dateFin)}
                            </p>
                          </div>

                          <div className="col-span-2 sm:col-span-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs text-[#879187]">
                                Avancement des travaux
                              </p>
                              <span className="text-xs font-bold">
                                {chantier.avancement} %
                              </span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E8EDE5]">
                              <div
                                className="h-full rounded-full bg-[#507A68] transition-all"
                                style={{
                                  width: `${Math.max(
                                    0,
                                    Math.min(
                                      100,
                                      chantier.avancement,
                                    ),
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>

                          <div className="col-span-2 sm:col-span-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs text-[#879187]">
                                Budget consommé
                              </p>
                              <span
                                className={`text-xs font-bold ${
                                  finances.depassement
                                    ? "text-rose-700"
                                    : finances.alerte
                                      ? "text-amber-700"
                                      : "text-[#24553C]"
                                }`}
                              >
                                {finances.tauxConsommation.toLocaleString(
                                  "fr-FR",
                                  { maximumFractionDigits: 1 },
                                )} %
                              </span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E8EDE5]">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  finances.depassement
                                    ? "bg-rose-600"
                                    : finances.alerte
                                      ? "bg-amber-500"
                                      : "bg-[#507A68]"
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(
                                      0,
                                      finances.tauxConsommation,
                                    ),
                                  )}%`,
                                }}
                              />
                            </div>
                            {finances.depassement && (
                              <p className="mt-1 text-xs font-semibold text-rose-700">
                                Budget dépassé de{" "}
                                {formatMontant(
                                  Math.abs(finances.budgetRestant),
                                )}
                              </p>
                            )}
                            {!finances.depassement &&
                              finances.alerte && (
                                <p className="mt-1 text-xs font-semibold text-amber-700">
                                  Attention : au moins 80 % du budget est consommé.
                                </p>
                              )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              actualiserDepenses();
                              setDetail(chantier);
                            }}
                            className={boutonSecondaire}
                          >
                            Détails
                          </button>
                          <button
                            type="button"
                            onClick={() => ouvrirEdition(chantier)}
                            className={boutonSecondaire}
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              supprimerChantier(chantier)
                            }
                            aria-label={`Supprimer ${chantier.nom}`}
                            className="rounded-xl border border-rose-200 px-3 py-2.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {formulaireOuvert && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#142B27]/50 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="formulaire-titre"
            className="my-auto w-full max-w-2xl rounded-2xl bg-[#FDFDF9] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E8DF] p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#71877A]">
                  Gestion des travaux
                </p>
                <h2
                  id="formulaire-titre"
                  className="mt-2 text-xl font-bold"
                >
                  {editionId
                    ? "Modifier le chantier"
                    : "Nouveau chantier"}
                </h2>
                <p className="mt-1 text-sm text-[#7C897F]">
                  Renseigne les informations du projet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormulaireOuvert(false)}
                aria-label="Fermer"
                className="rounded-lg px-3 py-1 text-2xl text-[#718077] hover:bg-[#EAF0E8]"
              >
                ×
              </button>
            </div>

            <form
              onSubmit={enregistrerChantier}
              className="space-y-5 p-6"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">
                  Nom du chantier *
                  <input
                    required
                    value={formulaire.nom}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        nom: e.target.value,
                      })
                    }
                    placeholder="Ex. Rénovation appartement"
                    className={champClass}
                  />
                </label>

                <label className="text-sm font-semibold sm:col-span-2">
                  Client *
                  <select
                    required
                    value={formulaire.clientId}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        clientId: e.target.value,
                      })
                    }
                    className={champClass}
                  >
                    <option value="">
                      Sélectionner un client
                    </option>
                    {clients.map((client) => (
                      <option
                        key={client.id}
                        value={client.id}
                      >
                        {client.entreprise || client.nom}
                        {client.entreprise
                          ? ` — ${client.nom}`
                          : ""}
                      </option>
                    ))}
                  </select>
                  {clients.length === 0 && (
                    <span className="mt-1 block text-xs font-normal text-amber-700">
                      Ajoute d'abord un client dans la rubrique Clients.
                    </span>
                  )}
                </label>

                <label className="text-sm font-semibold sm:col-span-2">
                  Adresse du chantier
                  <input
                    value={formulaire.adresse}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        adresse: e.target.value,
                      })
                    }
                    placeholder="Adresse du lieu des travaux"
                    className={champClass}
                  />
                </label>

                <label className="text-sm font-semibold">
                  Date de début
                  <input
                    type="date"
                    value={formulaire.dateDebut}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        dateDebut: e.target.value,
                      })
                    }
                    className={champClass}
                  />
                </label>

                <label className="text-sm font-semibold">
                  Date de fin prévue
                  <input
                    type="date"
                    min={formulaire.dateDebut || undefined}
                    value={formulaire.dateFin}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        dateFin: e.target.value,
                      })
                    }
                    className={champClass}
                  />
                </label>

                <label className="text-sm font-semibold">
                  Budget prévisionnel (€) *
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={formulaire.budget}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        budget: e.target.value,
                      })
                    }
                    placeholder="Ex. 15000"
                    className={champClass}
                  />
                </label>

                <label className="text-sm font-semibold">
                  Statut
                  <select
                    value={formulaire.statut}
                    onChange={(e) => {
                      const nouveauStatut =
                        e.target.value as StatutChantier;

                      setFormulaire({
                        ...formulaire,
                        statut: nouveauStatut,
                        avancement:
                          nouveauStatut === "Terminer"
                            ? "100"
                            : formulaire.avancement,
                      });
                    }}
                    className={champClass}
                  >
                    {statuts.map((statut) => (
                      <option key={statut} value={statut}>
                        {statut}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-semibold sm:col-span-2">
                  Avancement :{" "}
                  {formulaire.statut === "Terminer"
                    ? 100
                    : formulaire.avancement}{" "}
                  %
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={
                      formulaire.statut === "Terminer"
                        ? 100
                        : formulaire.avancement
                    }
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        avancement: e.target.value,
                        statut:
                          Number(e.target.value) === 100
                            ? "Terminer"
                            : formulaire.statut === "Terminer"
                              ? "En cours"
                              : formulaire.statut,
                      })
                    }
                    className="mt-3 w-full accent-[#507A68]"
                  />
                  <div className="flex justify-between text-xs font-normal text-[#879187]">
                    <span>0 % — À démarrer</span>
                    <span>100 % — Terminé</span>
                  </div>
                </label>

                <label className="text-sm font-semibold sm:col-span-2">
                  Description des travaux
                  <textarea
                    rows={3}
                    value={formulaire.description}
                    onChange={(e) =>
                      setFormulaire({
                        ...formulaire,
                        description: e.target.value,
                      })
                    }
                    placeholder="Décris les travaux, les matériaux ou les informations utiles..."
                    className={champClass}
                  />
                </label>
              </div>

              {erreur && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
                >
                  {erreur}
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-[#E6E8DF] pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setFormulaireOuvert(false)}
                  className={boutonSecondaire}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={clients.length === 0 || enregistrement}
                  className="rounded-xl bg-[#173D3A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24564D] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {editionId
                    ? "Enregistrer les modifications"
                    : "Créer le chantier"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#142B27]/50 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-titre"
            className="my-auto w-full max-w-3xl rounded-2xl bg-[#FDFDF9] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E8DF] p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#71877A]">
                  Fiche chantier
                </p>
                <h2
                  id="detail-titre"
                  className="mt-2 text-xl font-bold"
                >
                  {detail.nom}
                </h2>
                <div className="mt-3">
                  {badgeStatut(detail.statut)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Fermer"
                className="rounded-lg px-3 py-1 text-2xl text-[#718077] hover:bg-[#EAF0E8]"
              >
                ×
              </button>
            </div>

            <div className="space-y-6 p-6">
              {(() => {
                const finances =
                  calculerFinancesChantier(detail);

                return (
                  <section className="space-y-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-[#71877A]">
                        Suivi financier
                      </p>
                      <h3 className="mt-1 text-lg font-bold">
                        Budget et dépenses
                      </h3>
                    </div>

                    {finances.depassement && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                        <strong>Budget dépassé !</strong> Les dépenses dépassent le budget prévisionnel de{" "}
                        {formatMontant(
                          Math.abs(finances.budgetRestant),
                        )}
                        .
                      </div>
                    )}

                    {!finances.depassement &&
                      finances.alerte && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                          <strong>Attention au budget.</strong> Tu as consommé au moins 80 % du budget prévisionnel.
                        </div>
                      )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#E6E8DF] bg-white p-4">
                        <p className="text-xs text-[#718077]">
                          Budget prévisionnel
                        </p>
                        <p className="mt-2 text-xl font-bold">
                          {formatMontant(detail.budget)}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#E6E8DF] bg-white p-4">
                        <p className="text-xs text-[#718077]">
                          Total des dépenses
                        </p>
                        <p className="mt-2 text-xl font-bold">
                          {formatMontant(
                            finances.totalDepenses,
                          )}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#E6E8DF] bg-white p-4">
                        <p className="text-xs text-[#718077]">
                          Budget restant
                        </p>
                        <p
                          className={`mt-2 text-xl font-bold ${
                            finances.budgetRestant < 0
                              ? "text-rose-700"
                              : "text-[#24553C]"
                          }`}
                        >
                          {formatMontant(
                            finances.budgetRestant,
                          )}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#E6E8DF] bg-white p-4">
                        <p className="text-xs text-[#718077]">
                          Budget consommé
                        </p>
                        <p className="mt-2 text-xl font-bold">
                          {finances.tauxConsommation.toLocaleString(
                            "fr-FR",
                            { maximumFractionDigits: 1 },
                          )}{" "}
                          %
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex justify-between gap-3 text-xs text-[#718077]">
                        <span>Consommation du budget</span>
                        <span>
                          {finances.tauxConsommation.toLocaleString(
                            "fr-FR",
                            { maximumFractionDigits: 1 },
                          )}{" "}
                          %
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-[#E8EDE5]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            finances.depassement
                              ? "bg-rose-600"
                              : finances.alerte
                                ? "bg-amber-500"
                                : "bg-[#507A68]"
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                0,
                                finances.tauxConsommation,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="border-t border-[#E6E8DF] pt-4">
                      <div className="flex items-center justify-between gap-3">
                        <h4 className="font-bold">
                          Historique des dépenses
                        </h4>
                        <button
                          type="button"
                          onClick={actualiserDepenses}
                          className="text-xs font-semibold text-[#507A68] hover:underline"
                        >
                          Actualiser
                        </button>
                      </div>

                      <p className="mt-1 text-xs text-[#879187]">
                        Les dépenses associées à ce chantier apparaissent ici.
                      </p>

                      {finances.depensesChantier.length === 0 ? (
                        <p className="mt-3 rounded-xl bg-[#F0F3EC] p-4 text-sm leading-6 text-[#718077]">
                          Aucune dépense associée à ce chantier pour le moment. Ajoute une dépense dans la rubrique Dépenses et sélectionne ce chantier.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-3">
                          {[...finances.depensesChantier]
                            .sort((a, b) =>
                              b.date.localeCompare(a.date),
                            )
                            .map((depense) => (
                              <div
                                key={depense.id}
                                className="rounded-xl border border-[#E6E8DF] bg-white p-4"
                              >
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                  <div className="min-w-0">
                                    <p className="font-semibold">
                                      {depense.description ||
                                        "Dépense sans description"}
                                    </p>
                                    <p className="mt-1 text-xs text-[#718077]">
                                      {depense.categorie || "Autre"} ·{" "}
                                      {dateLisible(depense.date)}
                                    </p>
                                    {depense.fournisseur && (
                                      <p className="mt-1 text-xs text-[#718077]">
                                        Fournisseur :{" "}
                                        {depense.fournisseur}
                                      </p>
                                    )}
                                    {depense.reference && (
                                      <p className="mt-1 text-xs text-[#879187]">
                                        Référence :{" "}
                                        {depense.reference}
                                      </p>
                                    )}
                                  </div>
                                  <p className="shrink-0 font-bold">
                                    {formatMontant(
                                      Number(depense.montant) || 0,
                                    )}
                                  </p>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })()}

              <section className="space-y-4 border-t border-[#E6E8DF] pt-5">
                <h3 className="text-lg font-bold">
                  Informations du chantier
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F0F3EC] p-4">
                    <p className="text-xs text-[#718077]">
                      Avancement
                    </p>
                    <p className="mt-2 text-lg font-bold">
                      {detail.avancement} %
                    </p>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#DDE5DD]">
                      <div
                        className="h-full rounded-full bg-[#507A68]"
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(100, detail.avancement),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F0F3EC] p-4">
                    <p className="text-xs text-[#718077]">
                      Client
                    </p>
                    <p className="mt-2 font-bold">
                      {detail.clientNom}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 text-sm">
                  <p>
                    <span className="text-[#718077]">
                      Adresse :{" "}
                    </span>
                    {detail.adresse || "Non renseignée"}
                  </p>
                  <p>
                    <span className="text-[#718077]">
                      Date de début :{" "}
                    </span>
                    {dateLisible(detail.dateDebut)}
                  </p>
                  <p>
                    <span className="text-[#718077]">
                      Date de fin prévue :{" "}
                    </span>
                    {dateLisible(detail.dateFin)}
                  </p>
                  <div>
                    <p className="mb-2 text-[#718077]">
                      Description
                    </p>
                    <p className="whitespace-pre-wrap leading-6">
                      {detail.description ||
                        "Aucune description renseignée."}
                    </p>
                  </div>
                </div>

                <label className="block text-sm font-semibold">
                  Modifier le statut
                  <select
                    value={detail.statut}
                    onChange={(e) =>
                      changerStatut(
                        detail.id,
                        e.target.value as StatutChantier,
                      )
                    }
                    className={champClass}
                  >
                    {statuts.map((statut) => (
                      <option key={statut} value={statut}>
                        {statut}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-semibold">
                  Mettre à jour l'avancement :{" "}
                  {detail.avancement} %
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={detail.avancement}
                    onChange={(e) =>
                      mettreAJourAvancement(
                        detail.id,
                        Number(e.target.value),
                      )
                    }
                    className="mt-3 w-full accent-[#507A68]"
                  />
                </label>
              </section>

              <div className="flex flex-col-reverse gap-3 border-t border-[#E6E8DF] pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => supprimerChantier(detail)}
                  className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  Supprimer
                </button>
                <button
                  type="button"
                  onClick={() => ouvrirEdition(detail)}
                  className="rounded-xl bg-[#173D3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#24564D]"
                >
                  Modifier le chantier
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
