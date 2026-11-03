
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";

type Chantier = {
  id: string | number;
  nom?: string;
  titre?: string;
  reference?: string;
  clientNom?: string;
  client?: string;
  budget?: number | string;
  montant?: number | string;
};

type CategorieDepense =
  | "Matériaux"
  | "Main-d’œuvre"
  | "Transport"
  | "Location de matériel"
  | "Sous-traitance"
  | "Autre";

type Depense = {
  id: string;
  chantierId: string;
  chantierNom: string;
  description: string;
  categorie: CategorieDepense;
  fournisseur: string;
  montant: number;
  date: string;
  reference: string;
};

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

const CATEGORIES: CategorieDepense[] = [
  "Matériaux",
  "Main-d’œuvre",
  "Transport",
  "Location de matériel",
  "Sous-traitance",
  "Autre",
];

const FORMULAIRE_INITIAL = {
  chantierId: "",
  description: "",
  categorie: "Matériaux" as CategorieDepense,
  fournisseur: "",
  montant: "",
  date: "",
  reference: "",
};

const inputClass =
  "mt-1.5 w-full rounded-xl border border-[#DDE3DA] bg-white px-3.5 py-3 text-sm text-[#203B36] outline-none transition placeholder:text-[#9AA29B] focus:border-[#56866B] focus:ring-2 focus:ring-[#B8D0B7]/40";

function euros(valeur: number) {
  return Number(valeur || 0).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
  });
}

function dateDuJour() {
  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");

  return `${annee}-${mois}-${jour}`;
}

function nomDuChantier(chantier: Chantier) {
  return (
    chantier.nom ||
    chantier.titre ||
    chantier.reference ||
    `Chantier #${chantier.id}`
  );
}

function budgetDuChantier(chantier: Chantier) {
  return Math.max(
    0,
    Number(chantier.budget ?? chantier.montant ?? 0) || 0
  );
}

function afficherDate(valeur: string) {
  if (!valeur) return "—";

  const date = new Date(`${valeur.slice(0, 10)}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? valeur
    : date.toLocaleDateString("fr-FR");
}

function normaliserCategorie(valeur: unknown): CategorieDepense {
  const categorie = String(valeur || "").trim();

  return CATEGORIES.includes(categorie as CategorieDepense)
    ? (categorie as CategorieDepense)
    : "Autre";
}

function normaliserDepense(valeur: Depense): Depense {
  return {
    ...valeur,
    id: String(valeur.id),
    chantierId: String(valeur.chantierId),
    chantierNom: String(valeur.chantierNom || "Chantier inconnu"),
    description: String(valeur.description || ""),
    categorie: normaliserCategorie(valeur.categorie),
    fournisseur: String(valeur.fournisseur || ""),
    montant: Number(valeur.montant) || 0,
    date: String(valeur.date || ""),
    reference: String(valeur.reference || ""),
  };
}

export default function DepensesPage() {
  const [charge, setCharge] = useState(false);

  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [depenses, setDepenses] = useState<Depense[]>([]);

  const [formulaire, setFormulaire] = useState(FORMULAIRE_INITIAL);

  const [editionId, setEditionId] = useState<string | null>(null);
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);

  const [recherche, setRecherche] = useState("");
  const [filtreChantier, setFiltreChantier] = useState("tous");
  const [filtreCategorie, setFiltreCategorie] = useState("toutes");

  const [erreur, setErreur] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);

  // Chargement des chantiers et dépenses depuis l'API (Supabase).
  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resChantiers, resDepenses] = await Promise.all([
          appelApi<{ chantiers: Chantier[] }>("/api/chantiers"),
          appelApi<{ depenses: Depense[] }>("/api/depenses"),
        ]);

        if (!actif) return;

        setChantiers(resChantiers.chantiers);
        setDepenses(resDepenses.depenses.map(normaliserDepense));
      } catch (error) {
        if (actif) {
          setErreur(
            error instanceof Error
              ? error.message
              : "Impossible de charger les données."
          );
        }
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();

    return () => {
      actif = false;
    };
  }, []);

  const chantiersAvecBudget = useMemo(() => {
    return chantiers.map((chantier) => {
      const id = String(chantier.id);
      const budget = budgetDuChantier(chantier);

      const depenseTotale = depenses
        .filter((depense) => depense.chantierId === id)
        .reduce(
          (total, depense) => total + Number(depense.montant || 0),
          0
        );

      return {
        id,
        nom: nomDuChantier(chantier),
        client:
          chantier.clientNom ||
          chantier.client ||
          "Client non renseigné",
        budget,
        depenseTotale,
        restant: budget - depenseTotale,
        pourcentage:
          budget > 0 ? (depenseTotale / budget) * 100 : 0,
      };
    });
  }, [chantiers, depenses]);

  const totalDepenses = useMemo(
    () =>
      depenses.reduce(
        (total, depense) =>
          total + Number(depense.montant || 0),
        0
      ),
    [depenses]
  );

  const budgetGlobal = useMemo(
    () =>
      chantiersAvecBudget.reduce(
        (total, chantier) => total + chantier.budget,
        0
      ),
    [chantiersAvecBudget]
  );

  const budgetRestantGlobal = budgetGlobal - totalDepenses;

  const depensesFiltrees = useMemo(() => {
    const terme = recherche.trim().toLowerCase();

    return [...depenses]
      .filter((depense) => {
        const correspondRecherche =
          !terme ||
          depense.description.toLowerCase().includes(terme) ||
          depense.chantierNom.toLowerCase().includes(terme) ||
          depense.fournisseur.toLowerCase().includes(terme) ||
          depense.reference.toLowerCase().includes(terme);

        const correspondChantier =
          filtreChantier === "tous" ||
          depense.chantierId === filtreChantier;

        const correspondCategorie =
          filtreCategorie === "toutes" ||
          depense.categorie === filtreCategorie;

        return (
          correspondRecherche &&
          correspondChantier &&
          correspondCategorie
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [depenses, recherche, filtreChantier, filtreCategorie]);

  function ouvrirAjout() {
    setEditionId(null);
    setErreur("");

    setFormulaire({
      ...FORMULAIRE_INITIAL,
      chantierId: chantiers.length
        ? String(chantiers[0].id)
        : "",
      date: dateDuJour(),
    });

    setFormulaireOuvert(true);
  }

  function modifierDepense(depense: Depense) {
    setEditionId(depense.id);
    setErreur("");

    setFormulaire({
      chantierId: depense.chantierId,
      description: depense.description,
      categorie: depense.categorie,
      fournisseur: depense.fournisseur,
      montant: String(depense.montant),
      date: depense.date,
      reference: depense.reference,
    });

    setFormulaireOuvert(true);
  }

  function fermerFormulaire() {
    setFormulaireOuvert(false);
    setEditionId(null);
    setErreur("");
  }

  async function enregistrerDepense(
    evenement: FormEvent<HTMLFormElement>
  ) {
    evenement.preventDefault();
    if (enregistrement) return;
    setErreur("");

    const chantier = chantiers.find(
      (item) => String(item.id) === formulaire.chantierId
    );

    const montant = Number(
      formulaire.montant.replace(",", ".")
    );

    if (!chantier) {
      setErreur("Sélectionne un chantier valide.");
      return;
    }

    if (!formulaire.description.trim()) {
      setErreur("La description de la dépense est obligatoire.");
      return;
    }

    if (!formulaire.date) {
      setErreur("La date de la dépense est obligatoire.");
      return;
    }

    if (!Number.isFinite(montant) || montant <= 0) {
      setErreur(
        "Le montant doit être un nombre supérieur à zéro."
      );
      return;
    }

    const payload = {
      chantierId: String(chantier.id),
      description: formulaire.description.trim(),
      categorie: formulaire.categorie,
      fournisseur: formulaire.fournisseur.trim(),
      montant: Math.round(montant * 100) / 100,
      date: formulaire.date,
      reference: formulaire.reference.trim(),
    };

    setEnregistrement(true);

    try {
      if (editionId) {
        const { depense } = await appelApi<{ depense: Depense }>(
          `/api/depenses/${editionId}`,
          { method: "PATCH", body: JSON.stringify(payload) }
        );

        setDepenses((anciennes) =>
          anciennes.map((item) =>
            item.id === editionId ? normaliserDepense(depense) : item
          )
        );
      } else {
        const { depense } = await appelApi<{ depense: Depense }>(
          "/api/depenses",
          { method: "POST", body: JSON.stringify(payload) }
        );

        setDepenses((anciennes) => [normaliserDepense(depense), ...anciennes]);
      }

      setFormulaireOuvert(false);
      setEditionId(null);
      setFormulaire(FORMULAIRE_INITIAL);
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'enregistrer la dépense."
      );
    } finally {
      setEnregistrement(false);
    }
  }

  async function supprimerDepense(depense: Depense) {
    const confirmation = window.confirm(
      `Supprimer la dépense « ${depense.description} » de ${euros(
        depense.montant
      )} ?`
    );

    if (!confirmation) return;

    try {
      await appelApi(`/api/depenses/${depense.id}`, { method: "DELETE" });

      setDepenses((anciennes) =>
        anciennes.filter((item) => item.id !== depense.id)
      );
      setErreur("");
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible de supprimer cette dépense."
      );
    }
  }

  if (!charge) {
    return (
      <div className="p-8 text-[#52615D]">
        Chargement des dépenses...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* En-tête */}
      <section className="flex flex-col justify-between gap-5 rounded-3xl bg-[#173D3A] p-6 text-white sm:p-8 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B8D0B7]">
            Gestion financière
          </p>

          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">
            Dépenses
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-6 text-white/75">
            Suivez vos achats, vos frais et la consommation du
            budget de chaque chantier.
          </p>
        </div>

        <button
          type="button"
          onClick={ouvrirAjout}
          disabled={chantiers.length === 0}
          className="rounded-xl bg-[#B8D0B7] px-5 py-3 text-sm font-bold text-[#173D3A] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Nouvelle dépense
        </button>
      </section>

      {erreur && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {erreur}
        </div>
      )}

      {/* Aucun chantier */}
      {chantiers.length === 0 && (
        <div className="rounded-2xl border border-[#E4E7DF] bg-white p-5">
          <p className="font-semibold text-[#203B36]">
            Aucun chantier disponible
          </p>

          <p className="mt-1 text-sm text-[#78837D]">
            Crée d’abord un chantier pour pouvoir lui associer
            des dépenses.
          </p>

          <a
            href="/chantiers"
            className="mt-4 inline-flex rounded-xl bg-[#173D3A] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Accéder aux chantiers →
          </a>
        </div>
      )}

      {/* Indicateurs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            titre: "Dépenses enregistrées",
            valeur: euros(totalDepenses),
            detail: `${depenses.length} opération(s)`,
          },
          {
            titre: "Budget cumulé",
            valeur: euros(budgetGlobal),
            detail: `${chantiers.length} chantier(s)`,
          },
          {
            titre: "Budget restant",
            valeur: euros(budgetRestantGlobal),
            detail: "Budget moins dépenses enregistrées",
          },
          {
            titre: "Chantiers dépassés",
            valeur: String(
              chantiersAvecBudget.filter(
                (chantier) =>
                  chantier.budget > 0 &&
                  chantier.restant < 0
              ).length
            ),
            detail: "Budget dépassé",
          },
        ].map((item) => (
          <div
            key={item.titre}
            className="rounded-2xl border border-[#E4E7DF] bg-white p-5 shadow-sm"
          >
            <p className="text-sm font-medium text-[#78837D]">
              {item.titre}
            </p>

            <p className="mt-4 break-words text-2xl font-bold text-[#203B36]">
              {item.valeur}
            </p>

            <p className="mt-2 text-xs text-[#87918A]">
              {item.detail}
            </p>
          </div>
        ))}
      </section>

      {/* Formulaire */}
      {formulaireOuvert && (
        <section className="rounded-2xl border border-[#DDE3DA] bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#203B36]">
                {editionId
                  ? "Modifier la dépense"
                  : "Nouvelle dépense"}
              </h2>

              <p className="mt-1 text-sm text-[#78837D]">
                Renseigne les informations de l’opération.
              </p>
            </div>

            <button
              type="button"
              onClick={fermerFormulaire}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-[#78837D] hover:bg-[#F3F4EF]"
            >
              Fermer ✕
            </button>
          </div>

          <form
            onSubmit={enregistrerDepense}
            className="space-y-5"
          >
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-semibold text-[#52615D] lg:col-span-2">
                Chantier *
                <select
                  className={inputClass}
                  value={formulaire.chantierId}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      chantierId: e.target.value,
                    })
                  }
                  required
                >
                  <option value="">
                    Sélectionner un chantier
                  </option>

                  {chantiers.map((chantier) => (
                    <option
                      key={String(chantier.id)}
                      value={String(chantier.id)}
                    >
                      {nomDuChantier(chantier)} — Budget :{" "}
                      {euros(budgetDuChantier(chantier))}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold text-[#52615D]">
                Date *
                <input
                  className={inputClass}
                  type="date"
                  value={formulaire.date}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      date: e.target.value,
                    })
                  }
                  required
                />
              </label>

              <label className="text-sm font-semibold text-[#52615D] sm:col-span-2 lg:col-span-2">
                Description *
                <input
                  className={inputClass}
                  value={formulaire.description}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      description: e.target.value,
                    })
                  }
                  placeholder="Ex. Achat de ciment et de sable"
                  required
                />
              </label>

              <label className="text-sm font-semibold text-[#52615D]">
                Catégorie *
                <select
                  className={inputClass}
                  value={formulaire.categorie}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      categorie: e.target.value as CategorieDepense,
                    })
                  }
                >
                  {CATEGORIES.map((categorie) => (
                    <option key={categorie} value={categorie}>
                      {categorie}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold text-[#52615D]">
                Montant (€) *
                <input
                  className={inputClass}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={formulaire.montant}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      montant: e.target.value,
                    })
                  }
                  placeholder="0,00"
                  required
                />
              </label>

              <label className="text-sm font-semibold text-[#52615D]">
                Fournisseur
                <input
                  className={inputClass}
                  value={formulaire.fournisseur}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      fournisseur: e.target.value,
                    })
                  }
                  placeholder="Nom du fournisseur"
                />
              </label>

              <label className="text-sm font-semibold text-[#52615D]">
                Référence / justificatif
                <input
                  className={inputClass}
                  value={formulaire.reference}
                  onChange={(e) =>
                    setFormulaire({
                      ...formulaire,
                      reference: e.target.value,
                    })
                  }
                  placeholder="N° de facture ou reçu"
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-[#EEF0EA] pt-5">
              <button
                type="button"
                onClick={fermerFormulaire}
                className="rounded-xl border border-[#DDE3DA] px-5 py-3 text-sm font-semibold text-[#52615D] hover:bg-[#F7F5EF]"
              >
                Annuler
              </button>

              <button
                type="submit"
                className="rounded-xl bg-[#173D3A] px-5 py-3 text-sm font-bold text-white hover:bg-[#24554C]"
              >
                {editionId
                  ? "Enregistrer les modifications"
                  : "Enregistrer la dépense"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Budget par chantier */}
      <section className="rounded-2xl border border-[#E4E7DF] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-[#203B36]">
            Budget par chantier
          </h2>

          <p className="mt-1 text-sm text-[#78837D]">
            Comparaison du budget prévu et des dépenses saisies.
          </p>
        </div>

        {chantiersAvecBudget.length === 0 ? (
          <p className="rounded-xl bg-[#F7F5EF] p-5 text-sm text-[#78837D]">
            Les chantiers apparaîtront ici après leur création.
          </p>
        ) : (
          <div className="space-y-5">
            {chantiersAvecBudget.map((chantier) => {
              const depasse =
                chantier.budget > 0 && chantier.restant < 0;

              const pourcentage =
                chantier.budget > 0
                  ? Math.min(100, chantier.pourcentage)
                  : chantier.depenseTotale > 0
                    ? 100
                    : 0;

              return (
                <div
                  key={chantier.id}
                  className="rounded-xl border border-[#EEF0EA] p-4"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <p className="font-bold text-[#203B36]">
                        {chantier.nom}
                      </p>

                      <p className="mt-1 text-sm text-[#78837D]">
                        {chantier.client}
                      </p>
                    </div>

                    <span
                      className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${
                        depasse
                          ? "bg-[#F8EADF] text-[#A65E36]"
                          : "bg-[#E7F0E7] text-[#315C48]"
                      }`}
                    >
                      {depasse
                        ? "Budget dépassé"
                        : "Dans le budget"}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
                    <span className="text-[#78837D]">
                      Dépensé :{" "}
                      <strong className="text-[#203B36]">
                        {euros(chantier.depenseTotale)}
                      </strong>
                    </span>

                    <span className="text-[#78837D]">
                      Budget :{" "}
                      <strong className="text-[#203B36]">
                        {euros(chantier.budget)}
                      </strong>
                    </span>
                  </div>

                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#EEF0EA]">
                    <div
                      className={`h-full rounded-full ${
                        depasse
                          ? "bg-[#C77B51]"
                          : "bg-[#56866B]"
                      }`}
                      style={{ width: `${pourcentage}%` }}
                    />
                  </div>

                  <p
                    className={`mt-2 text-xs font-semibold ${
                      depasse
                        ? "text-[#A65E36]"
                        : "text-[#52615D]"
                    }`}
                  >
                    {chantier.budget > 0
                      ? `${Math.round(
                          chantier.pourcentage
                        )} % du budget consommé · ${
                          depasse
                            ? `${euros(
                                Math.abs(chantier.restant)
                              )} au-dessus du budget`
                            : `${euros(
                                chantier.restant
                              )} disponibles`
                        }`
                      : "Aucun budget renseigné pour ce chantier"}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Historique */}
      <section className="rounded-2xl border border-[#E4E7DF] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-[#203B36]">
            Historique des dépenses
          </h2>

          <p className="mt-1 text-sm text-[#78837D]">
            Recherche, filtrage et gestion des opérations enregistrées.
          </p>
        </div>

        <div className="mb-5 grid gap-3 md:grid-cols-3">
          <input
            className={inputClass.replace("mt-1.5 ", "")}
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher une dépense..."
            aria-label="Rechercher une dépense"
          />

          <select
            className={inputClass.replace("mt-1.5 ", "")}
            value={filtreChantier}
            onChange={(e) =>
              setFiltreChantier(e.target.value)
            }
            aria-label="Filtrer par chantier"
          >
            <option value="tous">Tous les chantiers</option>

            {chantiers.map((chantier) => (
              <option
                key={String(chantier.id)}
                value={String(chantier.id)}
              >
                {nomDuChantier(chantier)}
              </option>
            ))}
          </select>

          <select
            className={inputClass.replace("mt-1.5 ", "")}
            value={filtreCategorie}
            onChange={(e) =>
              setFiltreCategorie(e.target.value)
            }
            aria-label="Filtrer par catégorie"
          >
            <option value="toutes">Toutes les catégories</option>

            {CATEGORIES.map((categorie) => (
              <option key={categorie} value={categorie}>
                {categorie}
              </option>
            ))}
          </select>
        </div>

        {depensesFiltrees.length === 0 ? (
          <div className="rounded-xl bg-[#F7F5EF] p-8 text-center">
            <p className="font-semibold text-[#203B36]">
              Aucune dépense trouvée
            </p>

            <p className="mt-2 text-sm text-[#78837D]">
              Modifie les filtres ou enregistre une nouvelle dépense.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E4E7DF] text-xs uppercase tracking-wide text-[#87918A]">
                  <th className="px-3 py-3 font-semibold">
                    Dépense
                  </th>

                  <th className="px-3 py-3 font-semibold">
                    Chantier
                  </th>

                  <th className="px-3 py-3 font-semibold">
                    Catégorie
                  </th>

                  <th className="px-3 py-3 font-semibold">
                    Date
                  </th>

                  <th className="px-3 py-3 text-right font-semibold">
                    Montant
                  </th>

                  <th className="px-3 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#EEF0EA]">
                {depensesFiltrees.map((depense) => (
                  <tr
                    key={depense.id}
                    className="transition hover:bg-[#FAFAF7]"
                  >
                    <td className="px-3 py-4">
                      <p className="font-semibold text-[#203B36]">
                        {depense.description}
                      </p>

                      <p className="mt-1 text-xs text-[#87918A]">
                        {depense.fournisseur ||
                          "Fournisseur non renseigné"}

                        {depense.reference
                          ? ` · ${depense.reference}`
                          : ""}
                      </p>
                    </td>

                    <td className="px-3 py-4 text-[#52615D]">
                      {depense.chantierNom}
                    </td>

                    <td className="px-3 py-4">
                      <span className="rounded-full bg-[#E7EEEA] px-2.5 py-1.5 text-xs font-semibold text-[#315C48]">
                        {depense.categorie}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-3 py-4 text-[#78837D]">
                      {afficherDate(depense.date)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-4 text-right font-bold text-[#203B36]">
                      {euros(depense.montant)}
                    </td>

                    <td className="px-3 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            modifierDepense(depense)
                          }
                          className="rounded-lg border border-[#DDE3DA] px-3 py-2 text-xs font-semibold text-[#315C48] hover:bg-[#E7F0E7]"
                        >
                          Modifier
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            supprimerDepense(depense)
                          }
                          className="rounded-lg border border-[#EAD7CC] px-3 py-2 text-xs font-semibold text-[#A65E36] hover:bg-[#F8EADF]"
                        >
                          Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="border-t-2 border-[#E4E7DF]">
                  <td
                    colSpan={4}
                    className="px-3 py-4 font-semibold text-[#52615D]"
                  >
                    Total des résultats affichés
                  </td>

                  <td className="whitespace-nowrap px-3 py-4 text-right font-bold text-[#203B36]">
                    {euros(
                      depensesFiltrees.reduce(
                        (total, depense) =>
                          total + depense.montant,
                        0
                      )
                    )}
                  </td>

                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs leading-5 text-[#929B94]">
        Les dépenses sont enregistrées dans le stockage local de
        ce navigateur. Le budget restant correspond au budget
        prévu moins les dépenses saisies ; il ne représente pas
        à lui seul le bénéfice comptable du chantier.
      </p>
    </div>
  );
}
