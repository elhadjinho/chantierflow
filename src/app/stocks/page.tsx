"use client";

import { useEffect, useMemo, useState } from "react";

type Categorie =
  | "Matériaux"
  | "Électricité"
  | "Plomberie"
  | "Peinture"
  | "Outillage"
  | "Équipement"
  | "Autre";

type Unite = "unité" | "kg" | "tonne" | "m" | "m²" | "m³" | "litre" | "sac";

type Materiau = {
  id: string;
  reference: string;
  nom: string;
  categorie: Categorie;
  unite: Unite;
  fournisseur: string;
  prixUnitaire: number;
  stockActuel: number;
  seuilAlerte: number;
  createdAt: string;
};

type Mouvement = {
  id: string;
  materiauId: string;
  materiauNom: string;
  type: "Entrée" | "Sortie" | "Ajustement";
  quantite: number;
  date: string;
  chantierId: string;
  chantierNom: string;
  reference: string;
  notes: string;
};

type Chantier = {
  id: string;
  nom: string;
  clientNom?: string;
  statut?: string;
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

const CATEGORIES: Categorie[] = [
  "Matériaux",
  "Électricité",
  "Plomberie",
  "Peinture",
  "Outillage",
  "Équipement",
  "Autre",
];

const UNITES: Unite[] = [
  "unité",
  "kg",
  "tonne",
  "m",
  "m²",
  "m³",
  "litre",
  "sac",
];

const euros = (montant: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(montant);

const dateLocale = (date: string) => {
  if (!date) return "?";
  const valeur = new Date(`${date}T12:00:00`);
  return Number.isNaN(valeur.getTime())
    ? date
    : valeur.toLocaleDateString("fr-FR");
};

const dateDuJour = () => {
  const maintenant = new Date();

  return [
    maintenant.getFullYear(),
    String(maintenant.getMonth() + 1).padStart(2, "0"),
    String(maintenant.getDate()).padStart(2, "0"),
  ].join("-");
};

const inputClass =
  "w-full rounded-xl border border-[#deded5] bg-white px-3 py-2.5 text-sm text-[#243b37] outline-none transition focus:border-[#507c70] focus:ring-2 focus:ring-[#507c70]/10";

const boutonPrincipal =
  "rounded-xl bg-[#173D3A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#28544d] disabled:cursor-not-allowed disabled:opacity-50";

const boutonSecondaire =
  "rounded-xl border border-[#deded5] bg-white px-4 py-2.5 text-sm font-medium text-[#344b45] transition hover:bg-[#f4f4ee]";

const carte =
  "rounded-2xl border border-[#e7e6de] bg-white p-5 shadow-sm";

export default function StocksPage() {

  const [materiaux, setMateriaux] = useState<Materiau[]>([]);
  const [mouvements, setMouvements] = useState<Mouvement[]>([]);
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [charge, setCharge] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);

  // Chargement du stock, des mouvements et des chantiers depuis l'API.
  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resMateriaux, resMouvements, resChantiers] = await Promise.all([
          appelApi<{ materiaux: Materiau[] }>("/api/stocks/materiaux"),
          appelApi<{ mouvements: Mouvement[] }>("/api/stocks/mouvements"),
          appelApi<{ chantiers: Chantier[] }>("/api/chantiers"),
        ]);

        if (!actif) return;

        setMateriaux(resMateriaux.materiaux);
        setMouvements(resMouvements.mouvements);
        setChantiers(resChantiers.chantiers);
      } catch (error) {
        if (actif) {
          setErreurGlobale(
            error instanceof Error
              ? error.message
              : "Impossible de charger le stock."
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

  const [dateMouvement, setDateMouvement] = useState("");

  const [recherche, setRecherche] = useState("");
  const [filtreCategorie, setFiltreCategorie] = useState("Toutes");
  const [filtreStock, setFiltreStock] = useState("Tous");
  const [onglet, setOnglet] = useState<"stock" | "mouvements">("stock");

  const [modalMateriau, setModalMateriau] = useState(false);
  const [materiauModifie, setMateriauModifie] =
    useState<Materiau | null>(null);

  const [modalMouvement, setModalMouvement] = useState(false);
  const [typeMouvement, setTypeMouvement] =
    useState<"Entrée" | "Sortie" | "Ajustement">("Entrée");

  const [materiauSelectionne, setMateriauSelectionne] = useState("");
  const [quantite, setQuantite] = useState("");
  const [chantierSelectionne, setChantierSelectionne] = useState("");
  const [referenceMouvement, setReferenceMouvement] = useState("");
  const [notesMouvement, setNotesMouvement] = useState("");
  const [erreur, setErreur] = useState("");

  const [form, setForm] = useState({
    reference: "",
    nom: "",
    categorie: "Matériaux" as Categorie,
    unite: "unité" as Unite,
    fournisseur: "",
    prixUnitaire: "",
    stockActuel: "",
    seuilAlerte: "",
  });




  const materiauxFiltres = useMemo(() => {
    const terme = recherche.trim().toLowerCase();

    return materiaux.filter((materiau) => {
      const correspondRecherche =
        !terme ||
        materiau.nom.toLowerCase().includes(terme) ||
        materiau.reference.toLowerCase().includes(terme) ||
        materiau.fournisseur.toLowerCase().includes(terme);

      const correspondCategorie =
        filtreCategorie === "Toutes" ||
        materiau.categorie === filtreCategorie;

      const correspondStock =
        filtreStock === "Tous" ||
        (filtreStock === "Alerte" &&
          materiau.stockActuel <= materiau.seuilAlerte) ||
        (filtreStock === "Disponible" &&
          materiau.stockActuel > materiau.seuilAlerte) ||
        (filtreStock === "Épuisé" && materiau.stockActuel <= 0);

      return (
        correspondRecherche &&
        correspondCategorie &&
        correspondStock
      );
    });
  }, [materiaux, recherche, filtreCategorie, filtreStock]);

  const statistiques = useMemo(() => {
    const valeurStock = materiaux.reduce(
      (total, materiau) =>
        total + materiau.stockActuel * materiau.prixUnitaire,
      0
    );

    return {
      references: materiaux.length,
      valeurStock,
      alertes: materiaux.filter(
        (materiau) => materiau.stockActuel <= materiau.seuilAlerte
      ).length,
      epuises: materiaux.filter(
        (materiau) => materiau.stockActuel <= 0
      ).length,
    };
  }, [materiaux]);

  const mouvementsFiltres = useMemo(() => {
    return [...mouvements].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }, [mouvements]);

  const reinitialiserFormulaire = () => {
    setForm({
      reference: "",
      nom: "",
      categorie: "Matériaux",
      unite: "unité",
      fournisseur: "",
      prixUnitaire: "",
      stockActuel: "",
      seuilAlerte: "",
    });
    setMateriauModifie(null);
    setErreur("");
  };

  const ouvrirCreation = () => {
    reinitialiserFormulaire();
    setModalMateriau(true);
  };

  const ouvrirModification = (materiau: Materiau) => {
    setMateriauModifie(materiau);
    setForm({
      reference: materiau.reference,
      nom: materiau.nom,
      categorie: materiau.categorie,
      unite: materiau.unite,
      fournisseur: materiau.fournisseur,
      prixUnitaire: String(materiau.prixUnitaire),
      stockActuel: String(materiau.stockActuel),
      seuilAlerte: String(materiau.seuilAlerte),
    });
    setErreur("");
    setModalMateriau(true);
  };

  const enregistrerMateriau = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (enregistrement) return;
    setErreur("");

    const nom = form.nom.trim();
    const reference = form.reference.trim();

    if (!nom || !reference) {
      setErreur("Le nom et la référence sont obligatoires.");
      return;
    }

    const referenceExiste = materiaux.some(
      (materiau) =>
        materiau.reference.toLowerCase() === reference.toLowerCase() &&
        materiau.id !== materiauModifie?.id
    );

    if (referenceExiste) {
      setErreur("Cette référence existe déjà.");
      return;
    }

    const prixUnitaire = Number(form.prixUnitaire);
    const stockActuel = Number(form.stockActuel);
    const seuilAlerte = Number(form.seuilAlerte);

    if (
      !Number.isFinite(prixUnitaire) ||
      !Number.isFinite(stockActuel) ||
      !Number.isFinite(seuilAlerte) ||
      prixUnitaire < 0 ||
      stockActuel < 0 ||
      seuilAlerte < 0 ||
      form.prixUnitaire === "" ||
      form.stockActuel === "" ||
      form.seuilAlerte === ""
    ) {
      setErreur("Vérifie les prix, le stock et le seuil d'alerte.");
      return;
    }

    const payload = {
      reference,
      nom,
      categorie: form.categorie,
      unite: form.unite,
      fournisseur: form.fournisseur.trim(),
      prixUnitaire,
      stockActuel,
      seuilAlerte,
    };

    setEnregistrement(true);

    try {
      if (materiauModifie) {
        const { materiau } = await appelApi<{ materiau: Materiau }>(
          `/api/stocks/materiaux/${materiauModifie.id}`,
          { method: "PATCH", body: JSON.stringify(payload) }
        );

        setMateriaux((anciens) =>
          anciens.map((item) => (item.id === materiau.id ? materiau : item))
        );
      } else {
        const { materiau } = await appelApi<{ materiau: Materiau }>(
          "/api/stocks/materiaux",
          { method: "POST", body: JSON.stringify(payload) }
        );

        setMateriaux((anciens) => [materiau, ...anciens]);
      }

      setModalMateriau(false);
      reinitialiserFormulaire();
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'enregistrer le matériau."
      );
    } finally {
      setEnregistrement(false);
    }
  };

  const supprimerMateriau = async (materiau: Materiau) => {
    const utilise = mouvements.some(
      (mouvement) => mouvement.materiauId === materiau.id
    );

    const confirmation = window.confirm(
      utilise
        ? `Supprimer « ${materiau.nom} » ? Son historique de mouvements sera conservé.`
        : `Supprimer « ${materiau.nom} » ?`
    );

    if (!confirmation) return;

    setErreurGlobale("");

    try {
      await appelApi(`/api/stocks/materiaux/${materiau.id}`, {
        method: "DELETE",
      });

      setMateriaux((anciens) =>
        anciens.filter((item) => item.id !== materiau.id)
      );
      // L'historique est conservé, mais n'est plus rattaché au matériau.
      setMouvements((anciens) =>
        anciens.map((mouvement) =>
          mouvement.materiauId === materiau.id
            ? { ...mouvement, materiauId: "" }
            : mouvement
        )
      );
    } catch (error) {
      setErreurGlobale(
        error instanceof Error
          ? error.message
          : "Impossible de supprimer le matériau."
      );
    }
  };

  const ouvrirMouvement = (
    type: "Entrée" | "Sortie" | "Ajustement",
    materiauId = ""
  ) => {
    setTypeMouvement(type);
    setMateriauSelectionne(materiauId);
    setQuantite("");
    setChantierSelectionne("");
    setReferenceMouvement("");
    setNotesMouvement("");
    setErreur("");
    if (!dateMouvement){
      setDateMouvement(dateDuJour)};
    setModalMouvement(true);
  };

  const enregistrerMouvement = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (enregistrement) return;
    setErreur("");

    const materiau = materiaux.find(
      (item) => item.id === materiauSelectionne
    );
    const quantiteNombre = Number(quantite);

    if (!materiau) {
      setErreur("Sélectionne un matériau.");
      return;
    }

    if (!dateMouvement) {
      setErreur("La date du mouvement est obligatoire.");
      return;
    }

    if (
      quantite === "" ||
      !Number.isFinite(quantiteNombre) ||
      quantiteNombre <= 0
    ) {
      setErreur("La quantité doit être supérieure à zéro.");
      return;
    }

    if (
      typeMouvement === "Sortie" &&
      quantiteNombre > materiau.stockActuel
    ) {
      setErreur(
        `Stock insuffisant : ${materiau.stockActuel} ${materiau.unite} disponible(s).`
      );
      return;
    }

    setEnregistrement(true);

    try {
      const { mouvement, materiau: materiauMisAJour } = await appelApi<{
        mouvement: Mouvement;
        materiau: Materiau;
      }>("/api/stocks/mouvements", {
        method: "POST",
        body: JSON.stringify({
          materiauId: materiau.id,
          type: typeMouvement,
          quantite: quantiteNombre,
          date: dateMouvement,
          chantierId: chantierSelectionne,
          reference: referenceMouvement.trim(),
          notes: notesMouvement.trim(),
        }),
      });

      // Le stock affiché est celui calculé par la base.
      setMateriaux((anciens) =>
        anciens.map((item) =>
          item.id === materiauMisAJour.id ? materiauMisAJour : item
        )
      );
      setMouvements((anciens) => [mouvement, ...anciens]);
      setModalMouvement(false);
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible d'enregistrer le mouvement."
      );
    } finally {
      setEnregistrement(false);
    }
  };

  const exporterCSV = () => {
    const lignes = [
      [
        "Référence",
        "Matériau",
        "Catégorie",
        "Unité",
        "Fournisseur",
        "Prix unitaire",
        "Stock actuel",
        "Seuil d'alerte",
        "Valeur du stock",
      ],
      ...materiauxFiltres.map((materiau) => [
        materiau.reference,
        materiau.nom,
        materiau.categorie,
        materiau.unite,
        materiau.fournisseur,
        String(materiau.prixUnitaire),
        String(materiau.stockActuel),
        String(materiau.seuilAlerte),
        String(materiau.stockActuel * materiau.prixUnitaire),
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
    lien.download = "chantierflow-stock.csv";
    lien.click();

    URL.revokeObjectURL(url);
  };

  if (!charge) {
    return (
      <main className="min-h-screen bg-[#F7F5EF] p-8 text-[#173D3A]">
        Chargement du stock...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F5EF] p-4 text-[#243b37] sm:p-7">
      <div className="mx-auto max-w-7xl space-y-6">
        {erreurGlobale && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {erreurGlobale}
          </div>
        )}

        <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="mb-1 text-sm font-semibold uppercase tracking-[0.15em] text-[#789087]">
              Gestion des ressources
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#173D3A]">
              Stocks & matériaux
            </h1>
            <p className="mt-2 text-sm text-[#718078]">
              Suivez les matériaux, les mouvements et les seuils d&apos;alerte.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={exporterCSV} className={boutonSecondaire}>
              ? Exporter CSV
            </button>
            <button
              onClick={() => ouvrirMouvement("Entrée")}
              className={boutonSecondaire}
            >
              + Mouvement
            </button>
            <button onClick={ouvrirCreation} className={boutonPrincipal}>
              + Ajouter un matériau
            </button>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className={carte}>
            <p className="text-sm text-[#718078]">Références en catalogue</p>
            <p className="mt-3 text-3xl font-bold text-[#173D3A]">
              {statistiques.references}
            </p>
            <p className="mt-2 text-xs text-[#8a958e]">
              Matériaux enregistrés
            </p>
          </div>

          <div className={carte}>
            <p className="text-sm text-[#718078]">Valeur du stock</p>
            <p className="mt-3 text-2xl font-bold text-[#173D3A]">
              {euros(statistiques.valeurStock)}
            </p>
            <p className="mt-2 text-xs text-[#8a958e]">
              Basée sur le prix unitaire
            </p>
          </div>

          <div className={carte}>
            <p className="text-sm text-[#718078]">Alertes de stock</p>
            <p className="mt-3 text-3xl font-bold text-[#C77B51]">
              {statistiques.alertes}
            </p>
            <p className="mt-2 text-xs text-[#8a958e]">
              Au niveau ou sous le seuil
            </p>
          </div>

          <div className={carte}>
            <p className="text-sm text-[#718078]">Références épuisées</p>
            <p className="mt-3 text-3xl font-bold text-[#b94b42]">
              {statistiques.epuises}
            </p>
            <p className="mt-2 text-xs text-[#8a958e]">
              Stock nul ou négatif
            </p>
          </div>
        </section>

        {statistiques.alertes > 0 && (
          <section className="rounded-2xl border border-[#edd4b8] bg-[#fff7eb] p-4">
            <div className="flex items-start gap-3">
              <span className="text-xl">?</span>
              <div>
                <h2 className="font-semibold text-[#8b572c]">
                  Attention : stock à réapprovisionner
                </h2>
                <p className="mt-1 text-sm text-[#9a6d47]">
                  {statistiques.alertes} référence(s) ont atteint leur seuil
                  d&apos;alerte ou sont épuisées.
                </p>
              </div>
            </div>
          </section>
        )}

        <section className={carte}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                onClick={() => setOnglet("stock")}
                className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                  onglet === "stock"
                    ? "bg-[#173D3A] text-white"
                    : "bg-[#f3f3ed] text-[#5d7067]"
                }`}
              >
                Catalogue
              </button>
              <button
                onClick={() => setOnglet("mouvements")}
                className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                  onglet === "mouvements"
                    ? "bg-[#173D3A] text-white"
                    : "bg-[#f3f3ed] text-[#5d7067]"
                }`}
              >
                Historique des mouvements
              </button>
            </div>
          </div>

          {onglet === "stock" ? (
            <>
              <div className="mb-5 grid gap-3 md:grid-cols-3">
                <input
                  className={inputClass}
                  placeholder="Rechercher un matériau, une référence..."
                  value={recherche}
                  onChange={(event) => setRecherche(event.target.value)}
                />

                <select
                  className={inputClass}
                  value={filtreCategorie}
                  onChange={(event) => setFiltreCategorie(event.target.value)}
                >
                  <option value="Toutes">Toutes les catégories</option>
                  {CATEGORIES.map((categorie) => (
                    <option key={categorie} value={categorie}>
                      {categorie}
                    </option>
                  ))}
                </select>

                <select
                  className={inputClass}
                  value={filtreStock}
                  onChange={(event) => setFiltreStock(event.target.value)}
                >
                  <option value="Tous">Tous les niveaux de stock</option>
                  <option value="Disponible">Stock disponible</option>
                  <option value="Alerte">Sous le seuil d&apos;alerte</option>
                  <option value="Épuisé">Épuisé</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e9e8e0] text-xs uppercase tracking-wide text-[#829087]">
                      <th className="px-3 py-3 font-semibold">Matériau</th>
                      <th className="px-3 py-3 font-semibold">Catégorie</th>
                      <th className="px-3 py-3 font-semibold">Fournisseur</th>
                      <th className="px-3 py-3 font-semibold">Stock actuel</th>
                      <th className="px-3 py-3 font-semibold">Prix unitaire</th>
                      <th className="px-3 py-3 font-semibold">Valeur</th>
                      <th className="px-3 py-3 font-semibold">État</th>
                      <th className="px-3 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#efeee8]">
                    {materiauxFiltres.map((materiau) => {
                      const alerte =
                        materiau.stockActuel <= materiau.seuilAlerte;
                      const epuise = materiau.stockActuel <= 0;

                      return (
                        <tr key={materiau.id} className="hover:bg-[#fafaf6]">
                          <td className="px-3 py-4">
                            <p className="font-semibold text-[#29443d]">
                              {materiau.nom}
                            </p>
                            <p className="mt-1 text-xs text-[#929b94]">
                              {materiau.reference}
                            </p>
                          </td>

                          <td className="px-3 py-4">{materiau.categorie}</td>
                          <td className="px-3 py-4">
                            {materiau.fournisseur || "?"}
                          </td>

                          <td className="px-3 py-4">
                            <span
                              className={`font-semibold ${
                                alerte ? "text-[#bd6842]" : "text-[#29443d]"
                              }`}
                            >
                              {materiau.stockActuel} {materiau.unite}
                            </span>
                            <p className="mt-1 text-xs text-[#929b94]">
                              Seuil : {materiau.seuilAlerte} {materiau.unite}
                            </p>
                          </td>

                          <td className="px-3 py-4">
                            {euros(materiau.prixUnitaire)}
                          </td>

                          <td className="px-3 py-4 font-semibold">
                            {euros(
                              materiau.stockActuel * materiau.prixUnitaire
                            )}
                          </td>

                          <td className="px-3 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                epuise
                                  ? "bg-red-50 text-red-700"
                                  : alerte
                                  ? "bg-orange-50 text-orange-700"
                                  : "bg-green-50 text-green-700"
                              }`}
                            >
                              {epuise
                                ? "Épuisé"
                                : alerte
                                ? "À réapprovisionner"
                                : "Disponible"}
                            </span>
                          </td>

                          <td className="px-3 py-4">
                            <div className="flex flex-wrap gap-1">
                              <button
                                title="Entrée de stock"
                                onClick={() =>
                                  ouvrirMouvement("Entrée", materiau.id)
                                }
                                className="rounded-lg bg-green-50 px-2.5 py-1.5 font-bold text-green-800 hover:bg-green-100"
                              >
                                +
                              </button>
                              <button
                                title="Sortie de stock"
                                onClick={() =>
                                  ouvrirMouvement("Sortie", materiau.id)
                                }
                                className="rounded-lg bg-orange-50 px-2.5 py-1.5 font-bold text-orange-800 hover:bg-orange-100"
                              >
                                ?
                              </button>
                              <button
                                title="Modifier"
                                onClick={() => ouvrirModification(materiau)}
                                className="rounded-lg px-2.5 py-1.5 text-[#47675b] hover:bg-[#edf2eb]"
                              >
                                ?
                              </button>
                              <button
                                title="Supprimer"
                                onClick={() => supprimerMateriau(materiau)}
                                className="rounded-lg px-2.5 py-1.5 text-red-600 hover:bg-red-50"
                              >
                                ×
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {materiauxFiltres.length === 0 && (
                <div className="py-12 text-center">
                  <p className="font-semibold text-[#456056]">
                    Aucun matériau trouvé
                  </p>
                  <p className="mt-1 text-sm text-[#89948c]">
                    Modifie tes filtres ou ajoute un matériau au catalogue.
                  </p>
                </div>
              )}

              <p className="mt-4 text-xs text-[#89948c]">
                {materiauxFiltres.length} référence(s) affichée(s)
              </p>
            </>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e9e8e0] text-xs uppercase tracking-wide text-[#829087]">
                      <th className="px-3 py-3 font-semibold">Date</th>
                      <th className="px-3 py-3 font-semibold">Matériau</th>
                      <th className="px-3 py-3 font-semibold">Mouvement</th>
                      <th className="px-3 py-3 font-semibold">Quantité</th>
                      <th className="px-3 py-3 font-semibold">Chantier</th>
                      <th className="px-3 py-3 font-semibold">Référence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeee8]">
                    {mouvementsFiltres.map((mouvement) => (
                      <tr key={mouvement.id}>
                        <td className="px-3 py-4">
                          {dateLocale(mouvement.date)}
                        </td>
                        <td className="px-3 py-4 font-semibold">
                          {mouvement.materiauNom}
                        </td>
                        <td className="px-3 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              mouvement.type === "Entrée"
                                ? "bg-green-50 text-green-700"
                                : mouvement.type === "Sortie"
                                ? "bg-orange-50 text-orange-700"
                                : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {mouvement.type}
                          </span>
                        </td>
                        <td className="px-3 py-4 font-semibold">
                          {mouvement.quantite}
                        </td>
                        <td className="px-3 py-4">
                          {mouvement.chantierNom || "?"}
                        </td>
                        <td className="px-3 py-4">
                          {mouvement.reference || "?"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {mouvementsFiltres.length === 0 && (
                <div className="py-12 text-center text-sm text-[#89948c]">
                  Aucun mouvement enregistré pour le moment.
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {modalMateriau && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#102b27]/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#173D3A]">
                  {materiauModifie ? "Modifier le matériau" : "Nouveau matériau"}
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Informations du catalogue et niveau de stock.
                </p>
              </div>
              <button
                onClick={() => setModalMateriau(false)}
                className="rounded-lg px-3 py-1 text-xl text-[#75867d] hover:bg-[#f3f3ed]"
              >
                ×
              </button>
            </div>

            <form onSubmit={enregistrerMateriau} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-[#42574d]">
                  Référence *
                  <input
                    className={`${inputClass} mt-1.5`}
                    value={form.reference}
                    onChange={(event) =>
                      setForm({ ...form, reference: event.target.value })
                    }
                    placeholder="MAT-001"
                    required
                  />
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Nom du matériau *
                  <input
                    className={`${inputClass} mt-1.5`}
                    value={form.nom}
                    onChange={(event) =>
                      setForm({ ...form, nom: event.target.value })
                    }
                    placeholder="Ciment, sable..."
                    required
                  />
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Catégorie
                  <select
                    className={`${inputClass} mt-1.5`}
                    value={form.categorie}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        categorie: event.target.value as Categorie,
                      })
                    }
                  >
                    {CATEGORIES.map((categorie) => (
                      <option key={categorie}>{categorie}</option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Unité
                  <select
                    className={`${inputClass} mt-1.5`}
                    value={form.unite}
                    onChange={(event) =>
                      setForm({ ...form, unite: event.target.value as Unite })
                    }
                  >
                    {UNITES.map((unite) => (
                      <option key={unite}>{unite}</option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Fournisseur
                  <input
                    className={`${inputClass} mt-1.5`}
                    value={form.fournisseur}
                    onChange={(event) =>
                      setForm({ ...form, fournisseur: event.target.value })
                    }
                    placeholder="Nom du fournisseur"
                  />
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Prix unitaire (?)
                  <input
                    className={`${inputClass} mt-1.5`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.prixUnitaire}
                    onChange={(event) =>
                      setForm({ ...form, prixUnitaire: event.target.value })
                    }
                    required
                  />
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Stock actuel
                  <input
                    className={`${inputClass} mt-1.5`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.stockActuel}
                    onChange={(event) =>
                      setForm({ ...form, stockActuel: event.target.value })
                    }
                    required
                  />
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Seuil d&apos;alerte
                  <input
                    className={`${inputClass} mt-1.5`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.seuilAlerte}
                    onChange={(event) =>
                      setForm({ ...form, seuilAlerte: event.target.value })
                    }
                    required
                  />
                </label>
              </div>

              {erreur && (
                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {erreur}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-[#eeede6] pt-4">
                <button
                  type="button"
                  onClick={() => setModalMateriau(false)}
                  className={boutonSecondaire}
                >
                  Annuler
                </button>
                <button type="submit" className={boutonPrincipal}>
                  {materiauModifie ? "Enregistrer" : "Ajouter le matériau"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalMouvement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#102b27]/50 p-4">
          <div className="my-8 w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#173D3A]">
                  Enregistrer un mouvement
                </h2>
                <p className="mt-1 text-sm text-[#819087]">
                  Une entrée augmente le stock, une sortie le diminue.
                </p>
              </div>
              <button
                onClick={() => setModalMouvement(false)}
                className="rounded-lg px-3 py-1 text-xl text-[#75867d] hover:bg-[#f3f3ed]"
              >
                ×
              </button>
            </div>

            <div className="mb-5 grid grid-cols-3 gap-2">
              {(["Entrée", "Sortie", "Ajustement"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeMouvement(type)}
                  className={`rounded-xl border px-3 py-3 text-sm font-semibold ${
                    typeMouvement === type
                      ? "border-[#173D3A] bg-[#173D3A] text-white"
                      : "border-[#e2e3db] text-[#53675c] hover:bg-[#f5f5ef]"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <form onSubmit={enregistrerMouvement} className="space-y-4">
              <label className="block text-sm font-medium text-[#42574d]">
                Matériau *
                <select
                  className={`${inputClass} mt-1.5`}
                  value={materiauSelectionne}
                  onChange={(event) =>
                    setMateriauSelectionne(event.target.value)
                  }
                  required
                >
                  <option value="">Sélectionner un matériau</option>
                  {materiaux.map((materiau) => (
                    <option key={materiau.id} value={materiau.id}>
                      {materiau.reference} ? {materiau.nom} (
                      {materiau.stockActuel} {materiau.unite})
                    </option>
                  ))}
                </select>
              </label>

              {materiauSelectionne && (
                <div className="rounded-xl bg-[#f2f5ef] p-3 text-sm text-[#476157]">
                  Stock disponible :{" "}
                  <strong>
                    {
                      materiaux.find(
                        (item) => item.id === materiauSelectionne
                      )?.stockActuel
                    }{" "}
                    {
                      materiaux.find(
                        (item) => item.id === materiauSelectionne
                      )?.unite
                    }
                  </strong>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-[#42574d]">
                  Quantité *
                  <input
                    className={`${inputClass} mt-1.5`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={quantite}
                    onChange={(event) => setQuantite(event.target.value)}
                    placeholder={
                      typeMouvement === "Ajustement"
                        ? "Nouveau stock total"
                        : "Quantité du mouvement"
                    }
                    required
                  />
                </label>

                <label className="text-sm font-medium text-[#42574d]">
                  Date *
                  <input
                    className={`${inputClass} mt-1.5`}
                    type="date"
                    value={dateMouvement}
                    onChange={(event) => setDateMouvement(event.target.value)}
                    required
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-[#42574d]">
                Chantier associé
                <select
                  className={`${inputClass} mt-1.5`}
                  value={chantierSelectionne}
                  onChange={(event) =>
                    setChantierSelectionne(event.target.value)
                  }
                >
                  <option value="">Aucun chantier</option>
                  {chantiers.map((chantier) => (
                    <option key={chantier.id} value={chantier.id}>
                      {chantier.nom}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium text-[#42574d]">
                Référence du mouvement
                <input
                  className={`${inputClass} mt-1.5`}
                  value={referenceMouvement}
                  onChange={(event) =>
                    setReferenceMouvement(event.target.value)
                  }
                  placeholder="Bon de livraison, facture..."
                />
              </label>

              <label className="block text-sm font-medium text-[#42574d]">
                Notes
                <textarea
                  className={`${inputClass} mt-1.5`}
                  rows={3}
                  value={notesMouvement}
                  onChange={(event) => setNotesMouvement(event.target.value)}
                  placeholder="Informations complémentaires..."
                />
              </label>

              {erreur && (
                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {erreur}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-[#eeede6] pt-4">
                <button
                  type="button"
                  onClick={() => setModalMouvement(false)}
                  className={boutonSecondaire}
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={boutonPrincipal}
                  disabled={materiaux.length === 0}
                >
                  Enregistrer le mouvement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}