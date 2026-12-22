"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";

type LigneCommande = {
  designation: string;
  quantite: number;
  prixUnitaire: number;
};

type StatutBonCommande = "Brouillon" | "Envoyé" | "Confirmé" | "Reçu" | "Annulé";

const STATUTS: StatutBonCommande[] = ["Brouillon", "Envoyé", "Confirmé", "Reçu", "Annulé"];

type BonCommande = {
  id: string;
  numero: string;
  fournisseur: string;
  chantierId: string;
  chantierNom: string;
  date: string;
  dateLivraisonPrevue: string;
  statut: StatutBonCommande;
  lignes: LigneCommande[];
  notes: string;
  createdAt: string;
};

type Chantier = {
  id: string;
  nom: string;
};

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const reponse = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  const resultat = (await reponse.json().catch(() => ({}))) as T & { error?: string };

  if (!reponse.ok) {
    throw new Error(resultat.error || "Une erreur est survenue.");
  }

  return resultat;
}

const euro = (montant: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(montant);

function totalLignes(lignes: LigneCommande[]) {
  return lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0);
}

function ligneVide(): LigneCommande {
  return { designation: "", quantite: 1, prixUnitaire: 0 };
}

function aujourdHui() {
  return new Date().toISOString().slice(0, 10);
}

const STATUT_STYLES: Record<StatutBonCommande, string> = {
  Brouillon: "bg-slate-100 text-slate-700",
  "Envoyé": "bg-sky-100 text-sky-700",
  "Confirmé": "bg-amber-100 text-amber-800",
  "Reçu": "bg-emerald-100 text-emerald-700",
  "Annulé": "bg-rose-100 text-rose-700",
};

export default function BonsCommandePage() {
  const [bons, setBons] = useState<BonCommande[]>([]);
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [charge, setCharge] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");
  const [enCours, setEnCours] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fournisseur, setFournisseur] = useState("");
  const [chantierId, setChantierId] = useState("");
  // Initialisé vide : new Date() ne peut pas s'exécuter pendant le rendu
  // prérendu (voir https://nextjs.org/docs/messages/blocking-prerender-current-time-client),
  // la vraie date du jour est posée après le montage, côté client, plus bas.
  const [date, setDate] = useState("");
  const [dateLivraisonPrevue, setDateLivraisonPrevue] = useState("");
  const [notes, setNotes] = useState("");
  const [lignes, setLignes] = useState<LigneCommande[]>([ligneVide()]);

  useEffect(() => {
    // Volontaire : new Date() ne doit pas s'exécuter pendant le rendu
    // prérendu (cf. plus haut), donc on ne peut pas la calculer avec un
    // initialiseur de useState. On la pose une fois, après le montage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDate((precedente) => precedente || aujourdHui());
  }, []);

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [{ bonsCommande: liste }, { chantiers: listeChantiers }] = await Promise.all([
          appelApi<{ bonsCommande: BonCommande[] }>("/api/bons-commande"),
          appelApi<{ chantiers: Chantier[] }>("/api/chantiers"),
        ]);
        if (actif) {
          setBons(liste);
          setChantiers(listeChantiers);
        }
      } catch (error) {
        if (actif) {
          setErreurGlobale(
            error instanceof Error ? error.message : "Impossible de charger les bons de commande.",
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

  const chantierNomParId = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of chantiers) map.set(c.id, c.nom);
    return map;
  }, [chantiers]);

  function ouvrirCreation() {
    setEditingId(null);
    setFournisseur("");
    setChantierId("");
    setDate(aujourdHui());
    setDateLivraisonPrevue("");
    setNotes("");
    setLignes([ligneVide()]);
    setFormOpen(true);
  }

  function ouvrirEdition(bon: BonCommande) {
    setEditingId(bon.id);
    setFournisseur(bon.fournisseur);
    setChantierId(bon.chantierId);
    setDate(bon.date);
    setDateLivraisonPrevue(bon.dateLivraisonPrevue);
    setNotes(bon.notes);
    setLignes(bon.lignes.length > 0 ? bon.lignes.map((l) => ({ ...l })) : [ligneVide()]);
    setFormOpen(true);
  }

  function majLigne(index: number, champ: keyof LigneCommande, valeur: string) {
    setLignes((anciennes) =>
      anciennes.map((ligne, i) => {
        if (i !== index) return ligne;
        if (champ === "designation") return { ...ligne, designation: valeur };
        return { ...ligne, [champ]: Number(valeur) };
      }),
    );
  }

  function ajouterLigne() {
    setLignes((anciennes) => [...anciennes, ligneVide()]);
  }

  function retirerLigne(index: number) {
    setLignes((anciennes) =>
      anciennes.length > 1 ? anciennes.filter((_, i) => i !== index) : anciennes,
    );
  }

  async function enregistrer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enCours) return;

    const lignesValides = lignes.filter((l) => l.designation.trim() !== "");
    if (!fournisseur.trim() || !date || lignesValides.length === 0) return;

    setErreurGlobale("");
    setEnCours(true);

    try {
      const payload = {
        fournisseur: fournisseur.trim(),
        chantierId: chantierId || null,
        date,
        dateLivraisonPrevue: dateLivraisonPrevue || null,
        notes: notes.trim(),
        lignes: lignesValides,
      };

      if (editingId) {
        const { bonCommande: bon } = await appelApi<{ bonCommande: BonCommande }>(
          `/api/bons-commande/${editingId}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setBons((anciens) => anciens.map((b) => (b.id === editingId ? bon : b)));
      } else {
        const { bonCommande: bon } = await appelApi<{ bonCommande: BonCommande }>(
          "/api/bons-commande",
          { method: "POST", body: JSON.stringify(payload) },
        );
        setBons((anciens) => [bon, ...anciens]);
      }

      setFormOpen(false);
      setEditingId(null);
    } catch (error) {
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible d'enregistrer ce bon de commande.",
      );
    } finally {
      setEnCours(false);
    }
  }

  async function changerStatut(bon: BonCommande, statut: StatutBonCommande) {
    setErreurGlobale("");
    try {
      const { bonCommande: misAJour } = await appelApi<{ bonCommande: BonCommande }>(
        `/api/bons-commande/${bon.id}`,
        { method: "PATCH", body: JSON.stringify({ statut }) },
      );
      setBons((anciens) => anciens.map((b) => (b.id === bon.id ? misAJour : b)));
    } catch (error) {
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible de mettre à jour le statut.",
      );
    }
  }

  async function supprimer(id: string) {
    const confirme = window.confirm("Supprimer définitivement ce bon de commande ?");
    if (!confirme) return;

    setErreurGlobale("");

    try {
      await appelApi(`/api/bons-commande/${id}`, { method: "DELETE" });
      setBons((anciens) => anciens.filter((b) => b.id !== id));
    } catch (error) {
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible de supprimer ce bon de commande.",
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] px-4 py-6 text-[#203B38] sm:px-7 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-6xl">
        {erreurGlobale && (
          <div role="alert" className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreurGlobale}
          </div>
        )}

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
                Achats
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                Bons de commande
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#687771] sm:text-base">
                Suivez vos commandes auprès des fournisseurs, de l&apos;envoi à la
                réception.
              </p>
            </div>

            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : ouvrirCreation())}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E293B] focus:outline-none focus:ring-4 focus:ring-[#94A3B8]/60"
            >
              <span className="text-xl leading-none">{formOpen ? "−" : "+"}</span>
              {formOpen ? "Fermer le formulaire" : "Nouveau bon de commande"}
            </button>
          </div>
        </div>

        {formOpen && (
          <section className="mb-8 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_8px_28px_rgba(23,61,58,0.06)]">
            <div className="border-b border-[#E9ECE5] bg-[#F0F4ED] px-5 py-5 sm:px-7">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#718879]">
                {editingId ? "Modification" : "Nouveau bon de commande"}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                {editingId ? "Modifier le bon de commande" : "Créer un bon de commande"}
              </h2>
            </div>

            <form onSubmit={enregistrer} className="space-y-6 p-5 sm:p-7">
              <div className="grid gap-5 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#334155]">
                    Fournisseur <span className="text-[#B96F4D]">*</span>
                  </span>
                  <input
                    required
                    value={fournisseur}
                    onChange={(e) => setFournisseur(e.target.value)}
                    placeholder="Ex. Point P, Leroy Merlin Pro..."
                    className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#334155]">
                    Chantier <span className="text-xs font-normal text-[#829087]">(Optionnel)</span>
                  </span>
                  <select
                    value={chantierId}
                    onChange={(e) => setChantierId(e.target.value)}
                    className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                  >
                    <option value="">Aucun chantier</option>
                    {chantiers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#334155]">
                    Date du bon <span className="text-[#B96F4D]">*</span>
                  </span>
                  <input
                    required
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#334155]">
                    Livraison prévue <span className="text-xs font-normal text-[#829087]">(Optionnel)</span>
                  </span>
                  <input
                    type="date"
                    value={dateLivraisonPrevue}
                    onChange={(e) => setDateLivraisonPrevue(e.target.value)}
                    className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-[#334155]">
                  Notes <span className="text-xs font-normal text-[#829087]">(Optionnel)</span>
                </span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                />
              </label>

              <div className="border-t border-[#EDF0EA]" />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">Lignes de commande</h3>
                  <button
                    type="button"
                    onClick={ajouterLigne}
                    className="rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC]"
                  >
                    + Ajouter une ligne
                  </button>
                </div>

                {lignes.map((ligne, index) => (
                  <div
                    key={index}
                    className="grid gap-3 rounded-xl border border-[#E8E9E2] bg-[#FAFAF7] p-4 sm:grid-cols-12 sm:items-end"
                  >
                    <label className="block sm:col-span-7">
                      <span className="mb-1 block text-xs font-semibold text-[#334155]">Désignation</span>
                      <input
                        value={ligne.designation}
                        onChange={(e) => majLigne(index, "designation", e.target.value)}
                        placeholder="Ex. Sacs de ciment 25kg"
                        className="min-h-11 w-full rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#203B38] outline-none focus:border-[#71947C]"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-semibold text-[#334155]">Quantité</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={ligne.quantite}
                        onChange={(e) => majLigne(index, "quantite", e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#203B38] outline-none focus:border-[#71947C]"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-semibold text-[#334155]">Prix unit. (€)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={ligne.prixUnitaire}
                        onChange={(e) => majLigne(index, "prixUnitaire", e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#203B38] outline-none focus:border-[#71947C]"
                      />
                    </label>
                    <div className="sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => retirerLigne(index)}
                        disabled={lignes.length <= 1}
                        className="min-h-11 w-full rounded-lg border border-rose-200 bg-rose-50 px-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Retirer la ligne"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-col gap-4 rounded-t-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur sm:static sm:mx-0 sm:mb-0 sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:bg-[#F4F5F7] sm:p-5 sm:shadow-none">
                <div>
                  <p className="text-sm font-medium text-[#687771]">Total estimé</p>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">
                    {euro(totalLignes(lignes))}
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
                    disabled={enCours}
                    className="min-h-12 flex-1 rounded-xl bg-[#111318] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#292E38] focus:outline-none focus:ring-4 focus:ring-[#C89B55]/30 disabled:opacity-60 sm:flex-none"
                  >
                    {enCours ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Créer le bon de commande"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-[#E5E7DF] bg-white shadow-[0_4px_20px_rgba(23,61,58,0.04)]">
          <div className="border-b border-[#E9ECE5] px-5 py-5 sm:px-7">
            <h2 className="text-xl font-bold text-[#0F172A]">Vos bons de commande</h2>
            <p className="mt-1 text-sm text-[#7A8980]">
              {charge ? `${bons.length} bon(s) de commande` : "Chargement…"}
            </p>
          </div>

          {charge && bons.length === 0 && (
            <div className="p-7 text-sm text-[#687771]">
              Aucun bon de commande pour l&apos;instant.
            </div>
          )}

          <ul className="divide-y divide-[#F0F2ED]">
            {bons.map((bon) => (
              <li key={bon.id} className="flex flex-col gap-4 p-5 sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-semibold text-[#829087]">{bon.numero}</p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUT_STYLES[bon.statut]}`}
                      >
                        {bon.statut}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold text-[#0F172A]">{bon.fournisseur}</p>
                    <p className="mt-0.5 text-sm text-[#687771]">
                      {bon.chantierNom || chantierNomParId.get(bon.chantierId) || "Aucun chantier associé"}
                    </p>
                    <p className="mt-1 text-xs text-[#829087]">
                      Commandé le {new Date(bon.date).toLocaleDateString("fr-FR")}
                      {bon.dateLivraisonPrevue &&
                        ` · Livraison prévue le ${new Date(bon.dateLivraisonPrevue).toLocaleDateString("fr-FR")}`}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-lg font-bold text-[#0F172A]">{euro(totalLignes(bon.lignes))}</p>
                    <p className="text-xs text-[#829087]">{bon.lignes.length} ligne(s)</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select
                    value={bon.statut}
                    onChange={(e) => void changerStatut(bon, e.target.value as StatutBonCommande)}
                    className="min-h-10 rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-xs font-semibold text-[#334155] outline-none focus:border-[#71947C]"
                  >
                    {STATUTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => ouvrirEdition(bon)}
                      className="rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC]"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void supprimer(bon.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
