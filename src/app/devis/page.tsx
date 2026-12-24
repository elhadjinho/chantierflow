"use client";

import { useEffect, useState, type FormEvent } from "react";
import DocumentPDF from "../../components/document-pdf";
import Link from "next/link";

type Client = {
  id: string;
  nom: string;
  entreprise: string;
  email: string;
  telephone: string;
};

type LigneDevis = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
  tauxTVA: 0 | 5.5 | 10 | 20;  // â nouveau
};

type StatutDevis = "Brouillon" | "Envoyé" | "Accepté" | "Refusé";

type Devis = {
  id: string;
  numero: string;
  clientId: string;
  clientNom: string;
  chantierId: string;
  chantierNom: string;
  date: string;
  statut: StatutDevis;
  lignes: LigneDevis[];
};

type FiltreStatut = "Tous" | StatutDevis;

type ModeleDevis = {
  id: string;
  nom: string;
  lignes: LigneDevis[];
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

const euro = (montant: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(montant);

function dateLocaleISO() {
  const maintenant = new Date();

  return new Date(
    maintenant.getTime() -
      maintenant.getTimezoneOffset() * 60000
  )
    .toISOString()
    .slice(0, 10);
}

function totalTTC(item: Devis) {
  return item.lignes.reduce(
    (s, l) => s + l.quantite * l.prixUnitaire * (1 + l.tauxTVA / 100),
    0
  );
}

function formaterDate(date: string) {
  if (!date) return "Date non renseignée";

  const morceaux = date.split("-");

  if (morceaux.length !== 3) return date;

  return `${morceaux[2]}/${morceaux[1]}/${morceaux[0]}`;
}

const STATUTS_VALIDES: StatutDevis[] = ["Brouillon", "Envoyé", "Accepté", "Refusé"];

function normaliserStatut(statut: unknown): StatutDevis {
  const valeur = String(statut ?? "").trim();

  return STATUTS_VALIDES.includes(valeur as StatutDevis)
    ? (valeur as StatutDevis)
    : "Brouillon";
}

function normaliserDevis(donnees: unknown): Devis[] {
  if (!Array.isArray(donnees)) return [];

  return donnees.map((item) => ({
    ...item,
    statut: normaliserStatut(item?.statut),
    lignes: Array.isArray(item?.lignes) ? item.lignes : [],
  })) as Devis[];
}

function classesStatut(statut: StatutDevis) {
  switch (statut) {
    case "Accepté":
      return "border border-emerald-200 bg-emerald-50 text-emerald-800";
    case "Envoyé":
      return "border border-sky-200 bg-sky-50 text-sky-800";
    case "Refusé":
      return "border border-rose-200 bg-rose-50 text-rose-800";
    default:
      return "border border-amber-200 bg-amber-50 text-amber-800";
  }
}

export default function DevisPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [devis, setDevis] = useState<Devis[]>([]);
  const [charge, setCharge] = useState(false);
  const [date, setDate] = useState("");
  const [erreurGlobale, setErreurGlobale] = useState("");
  const [enCours, setEnCours] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [chantierId, setChantierId] = useState("");
  const [chantiers, setChantiers] = useState<{ id: string; nom: string }[]>([]);
  const [designation, setDesignation] = useState("");
  const [quantite, setQuantite] = useState("1");
  const [prixUnitaire, setPrixUnitaire] = useState("");
  const [tauxTVA, setTauxTVA] = useState<0 | 5.5 | 10 | 20>(20);
  const [modeles, setModeles] = useState<ModeleDevis[]>([]);
  const [modeleId, setModeleId] = useState("");
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] =
    useState<FiltreStatut>("Tous");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("nouveau") !== "1") return;
    setFormOpen(true);
    params.delete("nouveau");
    const query = params.toString();
    window.history.replaceState({}, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, []);

  // Pré-remplit la recherche depuis le lien envoyé par la palette de commandes (?q=...).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setRecherche(q);
  }, []);

  // Chargement des devis et des clients depuis l'API (Supabase).
  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resDevis, resClients, resChantiers, resModeles] = await Promise.all([
          appelApi<{ devis: Devis[] }>("/api/devis"),
          appelApi<{ clients: Client[] }>("/api/clients"),
          appelApi<{ chantiers: { id: string; nom: string}[]}>("/api/chantiers"),
          appelApi<{ modeles: ModeleDevis[] }>("/api/modeles-devis").catch(() => ({ modeles: [] })),
        ]);
        setChantiers(resChantiers.chantiers)

        if (!actif) return;

        setDevis(normaliserDevis(resDevis.devis));
        setClients(resClients.clients);
        setModeles(resModeles.modeles);
        setDate(dateLocaleISO());
      } catch (error) {
        if (actif) {
          setErreurGlobale(
            error instanceof Error
              ? error.message
              : "Impossible de charger les devis.",
          );
          setDate(dateLocaleISO());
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

  const totalLigne =
    Math.max(0, Number(quantite) || 0) *
    Math.max(0, Number(prixUnitaire) || 0);

  const nombreAcceptes = devis.filter(
    (item) => item.statut === "Accepté"
  ).length;

  const nombreEnAttente = devis.filter(
    (item) =>
      item.statut === "Brouillon" || item.statut === "Envoyé"
  ).length;

  const montantTotal = devis.reduce(
    (somme, item) => somme + totalTTC(item),
    0
  );

  const montantAccepte = devis
    .filter((item) => item.statut === "Accepté")
    .reduce((somme, item) => somme + totalTTC(item), 0);

  const devisFiltres = devis.filter((item) => {
    const rechercheMinuscule = recherche.trim().toLowerCase();

    const correspondRecherche =
      !rechercheMinuscule ||
      item.numero.toLowerCase().includes(rechercheMinuscule) ||
      item.clientNom.toLowerCase().includes(rechercheMinuscule) ||
      item.lignes.some((ligne) =>
        ligne.designation.toLowerCase().includes(rechercheMinuscule)
      );

    const correspondStatut =
      filtreStatut === "Tous" || item.statut === filtreStatut;

    return correspondRecherche && correspondStatut;
  });

  async function creerDevis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enCours) return;

    const client = clients.find((item) => item.id === clientId);

    if (
      !client ||
      !designation.trim() ||
      !Number.isFinite(Number(quantite)) ||
      Number(quantite) <= 0 ||
      prixUnitaire === "" ||
      !Number.isFinite(Number(prixUnitaire)) ||
      Number(prixUnitaire) < 0
    ) {
      return;
    }

    setErreurGlobale("");
    setEnCours(true);

    try {
      const { devis: nouveauDevis } = await appelApi<{ devis: Devis }>(
        "/api/devis",
        {
          method: "POST",
          body: JSON.stringify({
            clientId: client.id,
            chantierId: chantierId || undefined,
            date,
            lignes: [
              {
                designation: designation.trim(),
                quantite: Number(quantite),
                prixUnitaire: Number(prixUnitaire),
                tauxTVA,
              },
            ],
          }),
        },
      );

      setDevis((anciens) => [normaliserDevis([nouveauDevis])[0], ...anciens]);
      setDesignation("");
      setQuantite("1");
      setPrixUnitaire("");
      setClientId("");
      setFormOpen(false);
      setRecherche("");
      setFiltreStatut("Tous");
    } catch (error) {
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible de créer le devis.",
      );
    } finally {
      setEnCours(false);
    }
  }
  async function envoyerParEmail(item: Devis){
    const message = window.prompt(
      `Message personnalisé pour ${item.clientNom} (optionnel) :`,
      `Veuillez trouver ci-joint votre devis n° ${item.numero}.`
    );
    if(message === null) return;

    try{
      await appelApi("/api/email/document", {
        method: "POST",
        body: JSON.stringify({
          type: "devis",
          documentId: item.id,
          message,
        }),
      });
      setErreurGlobale("");
      alert(`Email envoyé à ${item.clientNom}`);

    } catch(error){
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible d'envoyer l'e-mail."
      );
    }
  }
  function copierLienSignature(item: Devis) {
  // Le token vient du devis — on le lit depuis une route dédiée
  // Pour l'instant on génère le lien via l'API
  void fetch(`/api/devis/${item.id}/token`)
    .then((r) => r.json())
    .then((data: { token?: string }) => {
      if (!data.token) return;
      const lien = `${window.location.origin}/signer?token=${data.token}`;
      void navigator.clipboard.writeText(lien);
      alert(`Lien de signature copié !\n\n${lien}`);
    })
    .catch(() => alert("Impossible de récupérer le lien."));
  }

  // Accepter un devis crée automatiquement la facture côté serveur.
  async function changerStatut(id: string, statut: StatutDevis) {
    const devisModifie = devis.find((item) => item.id === id);

    if (!devisModifie || devisModifie.statut === statut) return;

    setErreurGlobale("");

    try {
      const { devis: misAJour } = await appelApi<{ devis: Devis }>(
        `/api/devis/${id}`,
        { method: "PATCH", body: JSON.stringify({ statut }) },
      );

      setDevis((anciens) =>
        anciens.map((item) =>
          item.id === id ? normaliserDevis([misAJour])[0] : item,
        ),
      );
    } catch (error) {
      setErreurGlobale(
        error instanceof Error
          ? error.message
          : "Impossible de modifier le statut.",
      );
    }
  }
 

  async function supprimerDevis(id: string) {
    const item = devis.find((devisItem) => devisItem.id === id);

    if (!item) return;

    const confirme = window.confirm(
      "Supprimer définitivement ce devis ? Une facture déjà  créée à partir de ce devis sera conservée.",
    );

    if (!confirme) return;

    setErreurGlobale("");

    try {
      await appelApi(`/api/devis/${id}`, { method: "DELETE" });
      setDevis((anciens) => anciens.filter((devisItem) => devisItem.id !== id));
    } catch (error) {
      setErreurGlobale(
        error instanceof Error
          ? error.message
          : "Impossible de supprimer le devis.",
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] px-4 py-6 text-[#203B38] sm:px-7 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-7xl">
        {erreurGlobale && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {erreurGlobale}
          </div>
        )}

        {/* En-tête */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] transition hover:text-[#0F172A]"
          >
            <span aria-hidden="true">←</span>
            Retour au tableau de bord
          </Link>

          <div className="mt-6 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D8E3D8] bg-white/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#557269]">
                <span className="h-2 w-2 rounded-full bg-[#71947C]" />
                Gestion commerciale
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                Mes devis
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-[#687771] sm:text-base">
                Créez vos propositions commerciales et suivez
                chaque Etape, de l&apos;envoi à l&apos;acceptation.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setFormOpen(!formOpen)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E293B] focus:outline-none focus:ring-4 focus:ring-[#94A3B8]/60"
            >
              <span className="text-xl leading-none">
                {formOpen ? "A" : "+"}
              </span>
              {formOpen ? "Fermer le formulaire" : "Créer un devis"}
            </button>
          </div>
        </div>

        {/* Indicateurs */}
        <section
          aria-label="Indicateurs des devis"
          className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#718078]">
                Nombre de devis
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F5F9] text-lg text-[#1E293B]">
                ▤
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A]">
              {charge ? devis.length : "â"}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              Documents enregistrés
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#718078]">
                Valeur des devis
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6EDE4] text-lg text-[#A56643]">
                €
              </span>
            </div>
            <p className="mt-4 break-words text-2xl font-bold tracking-tight text-[#0F172A]">
              {charge ? euro(montantTotal) : "-"}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              Montant cumulé des propositions
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#718078]">
                En attente
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-lg text-amber-700">
                ◷
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A]">
              {charge ? nombreEnAttente : "-"}
            </p>
            <p className="mt-1 text-xs text-[#829087]">
              Brouillons et devis envoyés
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7DF] bg-white p-5 shadow-[0_3px_12px_rgba(23,61,58,0.035)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#718078]">
                Devis acceptés
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-lg text-emerald-700">
                ◷
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A]">
              {charge ? nombreAcceptes : "-"}
            </p>
            <p className="mt-1 break-words text-xs text-[#829087]">
              Valeur acceptée : {charge ? euro(montantAccepte) : "-"}
            </p>
          </div>
        </section>

        {/* Formulaire de création */}
        {formOpen && (
          <section className="mb-8 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_8px_28px_rgba(23,61,58,0.06)]">
            <div className="border-b border-[#E9ECE5] bg-[#F0F4ED] px-5 py-5 sm:px-7">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#718879]">
                Nouveau document
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                Créer un devis
              </h2>
              <p className="mt-1 text-sm text-[#687771]">
                Renseignez le client et les détails de la prestation.
              </p>
            </div>

            <div className="p-5 sm:p-7">
              {clients.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                  <p className="font-semibold text-amber-900">
                    Aucun client disponible
                  </p>
                  <p className="mt-1 text-sm leading-6 text-amber-800">
                    Ajoutez d&apos;abord un client dans la page Clients
                    avant de créer votre premier devis.
                  </p>
                  <Link
                    href="/clients"
                    className="mt-4 inline-flex rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
                  >
                    Accéder aux clients →
                  </Link>
                </div>
              ) : (
                <form onSubmit={creerDevis} className="space-y-6">
                  <div className="rounded-xl border border-[#E8E9E2] bg-[#FAFAF7] p-4 sm:p-5">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#A67B3E]">Étape 1 · Client et chantier</p>
                    <p className="mt-1 text-sm text-[#687771]">Associez le devis à un client. Le chantier reste facultatif.</p>
                  </div>
                  <div className="grid gap-5 md:grid-cols-2">
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-[#334155]">
                        Client <span className="text-[#B96F4D]">*</span>
                      </span>
                      <select
                        required
                        value={clientId}
                        onChange={(event) =>
                          setClientId(event.target.value)
                        }
                        className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                      >
                        <option value="">Choisir un client</option>
                        {clients.map((client) => (
                          <option key={client.id} value={client.id}>
                            {client.entreprise || client.nom}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-[#334155]">
                        Chantier <span className="text-xs font-normal text-[#829087]">(Optionnel)</span>
                      </span>
                      <select
                        value={chantierId}
                        onChange={(e)=>setChantierId(e.target.value)}
                        className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                        >
                          <option value="">- Aucun chaniter -</option>
                          {chantiers.map((c)=>(
                            <option key={c.id} value={c.id}>{c.nom}</option>
                          ))}
                        </select>
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-[#334155]">
                        Date du devis{" "}
                        <span className="text-[#B96F4D]">*</span>
                      </span>
                      <input
                        required
                        type="date"
                        value={date}
                        onChange={(event) =>
                          setDate(event.target.value)
                        }
                        className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                      />
                    </label>
                  </div>

                  <div className="border-t border-[#EDF0EA]" />

                  <div>
                    <p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-[#A67B3E]">Étape 2 · Prestation</p>
                    <h3 className="mb-4 text-sm font-bold text-[#0F172A]">Détails de la prestation</h3>

                    {modeles.length > 0 && (
                      <label className="mb-5 block">
                        <span className="mb-2 block text-sm font-semibold text-[#334155]">
                          Charger un modèle <span className="text-xs font-normal text-[#829087]">(Optionnel)</span>
                        </span>
                        <select
                          value={modeleId}
                          onChange={(event) => {
                            const id = event.target.value;
                            setModeleId(id);
                            const modele = modeles.find((m) => m.id === id);
                            const premiereLigne = modele?.lignes[0];
                            if (premiereLigne) {
                              setDesignation(premiereLigne.designation);
                              setQuantite(String(premiereLigne.quantite));
                              setPrixUnitaire(String(premiereLigne.prixUnitaire));
                              setTauxTVA(premiereLigne.tauxTVA);
                            }
                          }}
                          className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                        >
                          <option value="">— Aucun modèle —</option>
                          {modeles.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nom}
                            </option>
                          ))}
                        </select>
                        {modeleId && (modeles.find((m) => m.id === modeleId)?.lignes.length ?? 0) > 1 && (
                          <p className="mt-2 text-xs text-[#A67B3E]">
                            Ce modèle contient plusieurs lignes : seule la première a été
                            chargée ici. Retrouvez-le dans{" "}
                            <Link href="/modeles-devis" className="underline">
                              Modèles de devis
                            </Link>{" "}
                            pour le reste.
                          </p>
                        )}
                      </label>
                    )}

                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-[#334155]">
                        Désignation{" "}
                        <span className="text-[#B96F4D]">*</span>
                      </span>
                      <input
                        required
                        value={designation}
                        onChange={(event) =>
                          setDesignation(event.target.value)
                        }
                        placeholder="Ex. Rénovation, peinture, main-d'oêuvre..."
                        className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition placeholder:text-[#9AA69E] focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                      />
                    </label>

                    <div className="mt-5 grid gap-5 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-[#334155]">
                          Quantité{" "}
                          <span className="text-[#B96F4D]">*</span>
                        </span>
                        <input
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={quantite}
                          onChange={(event) =>
                            setQuantite(event.target.value)
                          }
                          className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                        />
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-[#334155]">
                          Prix unitaire(€){" "}
                          <span className="text-[#B96F4D]">*</span>
                        </span>
                        <input
                          required
                          type="number"
                          min="0"
                          step="0.01"
                          value={prixUnitaire}
                          onChange={(event) =>
                            setPrixUnitaire(event.target.value)
                          }
                          placeholder="0,00"
                          className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition placeholder:text-[#9AA69E] focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                        />
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-[#334155]">
                          TVA <span className="text-[#B96F4D]">*</span>
                        </span>
                        <select
                          value={tauxTVA}
                          onChange={(e) => setTauxTVA(Number(e.target.value) as 0 | 5.5 | 10 | 20)}
                          className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                        >
                          <option value={20}>20 % (taux normal)</option>
                          <option value={10}>10 % (taux intermédiaire)</option>
                          <option value={5.5}>5,5 % (taux réduit)</option>
                          <option value={0}>0 % - Autoliquidation TVA</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-col gap-4 rounded-t-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur sm:static sm:mx-0 sm:mb-0 sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:bg-[#F4F5F7] sm:p-5 sm:shadow-none">
                    <div>
                      <p className="text-sm font-medium text-[#687771]">
                        Récapitulatif
                      </p>
                      <p className="mt-1 text-3xl font-bold tracking-tight text-[#0F172A]">
                        {euro(totalLigne * (1 + tauxTVA /100))}
                        <span className="ml-2 text-sm font-medium text-[#829087]">TTC</span>
                      </p>
                      <p className="mt-1 text-xs text-[#829087]">
                        HT : {euro(totalLigne)} . TVA {tauxTVA} % : {euro(totalLigne * tauxTVA / 100)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setFormOpen(false)}
                        className="min-h-12 flex-1 rounded-xl border border-[#D5DED4] bg-white px-4 py-3 text-sm font-semibold text-[#456057] transition hover:bg-[#F8FAFC] sm:flex-none"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="min-h-12 flex-1 rounded-xl bg-[#111318] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#292E38] focus:outline-none focus:ring-4 focus:ring-[#C89B55]/30 sm:flex-none"
                      >
                        Enregistrer le devis
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </section>
        )}

        {/* Historique */}
        <section className="overflow-hidden rounded-2xl border border-[#E5E7DF] bg-white shadow-[0_4px_20px_rgba(23,61,58,0.04)]">
          <div className="border-b border-[#E9ECE5] px-5 py-5 sm:px-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  Historique des devis
                </h2>
                <p className="mt-1 text-sm text-[#7A8980]">
                  Retrouvez et gérez toutes vos propositions commerciales.
                </p>
              </div>

              <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#F1F5F9] px-3.5 py-2 text-sm font-semibold text-[#1E293B]">
                <span className="h-2 w-2 rounded-full bg-[#71947C]" />
                {charge ? devis.length : "..."} document(s)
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
                  placeholder="Rechercher un numéro, un client, une prestation..."
                  aria-label="Rechercher un devis"
                  className="min-h-12 w-full rounded-xl border border-[#E0E5DD] bg-[#FCFCFA] py-3 pl-11 pr-4 text-sm text-[#203B38] outline-none transition placeholder:text-[#9AA69E] focus:border-[#71947C] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/25"
                />
              </div>

              <select
                value={filtreStatut}
                onChange={(event) =>
                  setFiltreStatut(event.target.value as FiltreStatut)
                }
                aria-label="Filtrer les devis par statut"
                className="min-h-12 rounded-xl border border-[#E0E5DD] bg-[#FCFCFA] px-4 py-3 text-sm font-medium text-[#40584F] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/25 lg:min-w-48"
              >
                <option value="Tous">Tous les statuts</option>
                <option value="Brouillon">Brouillon</option>
                <option value="Envoyé">Envoyé</option>
                <option value="Accepté">Accepté</option>
                <option value="Refusé">Refusé</option>
              </select>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#829087]" aria-live="polite">
              <span>{devisFiltres.length} résultat(s) sur {devis.length} devis</span>
              {(recherche || filtreStatut !== "Tous") && (
                <button type="button" onClick={() => { setRecherche(""); setFiltreStatut("Tous"); }} className="min-h-9 rounded-lg px-3 font-semibold text-[#9A713B] transition hover:bg-[#FAF5EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B55]">
                  Effacer les filtres
                </button>
              )}
            </div>
          </div>

          <div className="px-5 py-4 sm:px-7">
            {!charge ? (
              <div className="space-y-3 py-4" aria-label="Chargement">
                <div className="h-5 w-1/3 animate-pulse rounded bg-[#EDF0EA]" />
                <div className="h-20 animate-pulse rounded-xl bg-[#F4F5F0]" />
                <div className="h-20 animate-pulse rounded-xl bg-[#F4F5F0]" />
              </div>
            ) : devis.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-14 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F5F9] text-3xl text-[#1E293B]">
                  ▤
                </div>
                <h3 className="mt-5 text-lg font-bold text-[#0F172A]">
                  Aucun devis pour le moment
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-[#7A8980]">
                  Créez votre première proposition commerciale pour
                  commencer à suivre vos projets.
                </p>
                <button
                  type="button"
                  onClick={() => setFormOpen(true)}
                  className="mt-5 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
                >
                  + Créer mon premier devis
                </button>
              </div>
            ) : devisFiltres.length === 0 ? (
              <div className="py-12 text-center">
                <p className="font-semibold text-[#334155]">
                  Aucun résultat trouvé
                </p>
                <p className="mt-2 text-sm text-[#829087]">
                  Essayez une autre recherche ou modifiez le filtre.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRecherche("");
                    setFiltreStatut("Tous");
                  }}
                  className="mt-4 text-sm font-semibold text-[#1E293B] underline underline-offset-4 hover:text-[#0F172A]"
                >
                  Effacer les filtres
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {devisFiltres.map((item) => {
                  const total = totalTTC(item);

                  return (
                    <article
                      key={item.id}
                      className="group rounded-2xl border border-[#E6EAE2] bg-white p-4 transition duration-200 hover:border-[#C6D7C5] hover:bg-[#FEFFFC] hover:shadow-[0_5px_18px_rgba(23,61,58,0.045)] sm:p-5"
                    >
                      <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#F0F3ED] px-2.5 py-1 font-mono text-xs font-bold text-[#1E293B]">
                              {item.numero}
                            </span>

                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${classesStatut(item.statut)}`}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                              {item.statut}
                            </span>
                          </div>

                          <h3 className="mt-3 break-words text-lg font-bold text-[#203B38]">
                            {item.clientNom}
                          </h3>
                          <h3 className="mt-3 break-words text-lg font-bold text-[#203B38]">
                            {item.chantierNom &&(
                              <span className="mt-1 flex items-center gap-1 text-xs text-[#829087]">
                                🏗️ {item.chantierNom}
                              </span>
                            )}
                          </h3>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#829087] sm:text-sm">
                            <span>
                              Emis le {formaterDate(item.date)}
                            </span>
                            <span aria-hidden="true">A</span>
                            <span>
                              {item.lignes.length} prestation(s)
                            </span>
                          </div>

                          <div className="mt-4 space-y-1.5">
                            {item.lignes.map((ligne) => (
                              <div
                                key={ligne.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-sm"
                              >
                                <span className="break-words text-[#687771]">
                                  {ligne.designation}
                                  <span className="ml-2 text-xs text-[#98A39A]">
                                    {ligne.quantite} × {" "}
                                    {euro(ligne.prixUnitaire)}
                                  </span>
                                </span>
                                <span className="text-xs text-[#829087]">TVA {ligne.tauxTVA} %</span>
                                <span className="font-medium text-[#40584F]">
                                  {euro(
                                    ligne.quantite * ligne.prixUnitaire * ( 1 + ligne.tauxTVA/100)
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-[#EDF0EA] pt-4 xl:w-56 xl:shrink-0 xl:items-end xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
                          <div className="xl:text-right">
                            <p className="text-xs font-medium text-[#829087]">
                              Montant du devis
                            </p>
                            <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">
                              {euro(total)}
                            </p>
                          </div>

                          <label className="block w-full xl:max-w-52">
                            <span className="mb-1.5 block text-xs font-medium text-[#829087]">
                              Modifier le statut
                            </span>
                            <select
                              aria-label={`Statut du devis ${item.numero}`}
                              value={item.statut}
                              onChange={(event) =>
                                changerStatut(
                                  item.id,
                                  event.target.value as StatutDevis
                                )
                              }
                              className="min-h-10 w-full rounded-lg border border-[#DCE3DA] bg-[#FCFCFA] px-3 py-2 text-sm font-medium text-[#334155] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/25"
                            >
                              <option value="Brouillon">Brouillon</option>
                              <option value="Envoyé">Envoyé</option>
                              <option value="Accepté">Accepté</option>
                              <option value="Refusé">Refusé</option>
                            </select>
                          </label>

                          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:w-full xl:flex-col">
                            <DocumentPDF
                              type="devis"
                              numero={item.numero}
                              date={item.date}
                              clientNom={item.clientNom}
                              lignes={item.lignes}
                              statut={item.statut}
                            />
                            <button
                              type="button"
                              onClick={() => supprimerDevis(item.id)}
                              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-[#9A6251] transition hover:border-[#F0DCD5] hover:bg-[#FBF2EF]"
                            >
                              Supprimer le devis
                            </button>
                            <button
                              onClick={() => void envoyerParEmail(item)}
                              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F1F5F9]"
                              >
                               ✉️ Envoyer
                              </button>
                              {(item.statut === "Brouillon" || item.statut === "Envoyé") &&(
                                <button
                                  onClick={() => copierLienSignature(item)}
                                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F1F5F9]" 
                                  title="Copier le lien de signature"
                                >
                                  🔗 Lien de signature

                                </button>
                              )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {charge && devis.length > 0 && (
            <div className="flex flex-col justify-between gap-2 border-t border-[#E9ECE5] bg-[#FCFCFA] px-5 py-4 text-xs text-[#829087] sm:flex-row sm:items-center sm:px-7">
              <span>
                {devisFiltres.length} résultat(s) affiché(s) sur{" "}
                {devis.length} devis
              </span>
              <span>
                Les devis acceptés générent automatiquement une facture.
              </span>
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-[#8A968D]">
          Enit. Gestion commerciale simplifiée
        </p>
      </div>
    </div>
  );
}