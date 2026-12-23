"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type TauxTVA = 0 | 5.5 | 10 | 20;

type LigneModele = {
  designation: string;
  quantite: number;
  prixUnitaire: number;
  tauxTVA: TauxTVA;
};

type ModeleDevis = {
  id: string;
  nom: string;
  description: string;
  lignes: LigneModele[];
  createdAt: string;
  updatedAt: string;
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

function totalLignes(lignes: LigneModele[]) {
  return lignes.reduce(
    (s, l) => s + l.quantite * l.prixUnitaire * (1 + l.tauxTVA / 100),
    0,
  );
}

function ligneVide(): LigneModele {
  return { designation: "", quantite: 1, prixUnitaire: 0, tauxTVA: 20 };
}

export default function ModelesDevisPage() {
  const [modeles, setModeles] = useState<ModeleDevis[]>([]);
  const [charge, setCharge] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");
  const [enCours, setEnCours] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [description, setDescription] = useState("");
  const [lignes, setLignes] = useState<LigneModele[]>([ligneVide()]);

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const { modeles: liste } = await appelApi<{ modeles: ModeleDevis[] }>(
          "/api/modeles-devis",
        );
        if (actif) setModeles(liste);
      } catch (error) {
        if (actif) {
          setErreurGlobale(
            error instanceof Error ? error.message : "Impossible de charger les modèles.",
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

  function ouvrirCreation() {
    setEditingId(null);
    setNom("");
    setDescription("");
    setLignes([ligneVide()]);
    setFormOpen(true);
  }

  function ouvrirEdition(modele: ModeleDevis) {
    setEditingId(modele.id);
    setNom(modele.nom);
    setDescription(modele.description);
    setLignes(modele.lignes.length > 0 ? modele.lignes.map((l) => ({ ...l })) : [ligneVide()]);
    setFormOpen(true);
  }

  function majLigne(index: number, champ: keyof LigneModele, valeur: string) {
    setLignes((anciennes) =>
      anciennes.map((ligne, i) => {
        if (i !== index) return ligne;
        if (champ === "designation") return { ...ligne, designation: valeur };
        if (champ === "tauxTVA") return { ...ligne, tauxTVA: Number(valeur) as TauxTVA };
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
    if (!nom.trim() || lignesValides.length === 0) return;

    setErreurGlobale("");
    setEnCours(true);

    try {
      const payload = {
        nom: nom.trim(),
        description: description.trim(),
        lignes: lignesValides,
      };

      if (editingId) {
        const { modele } = await appelApi<{ modele: ModeleDevis }>(
          `/api/modeles-devis/${editingId}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setModeles((anciens) =>
          anciens.map((m) => (m.id === editingId ? modele : m)).sort((a, b) => a.nom.localeCompare(b.nom)),
        );
      } else {
        const { modele } = await appelApi<{ modele: ModeleDevis }>("/api/modeles-devis", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setModeles((anciens) => [...anciens, modele].sort((a, b) => a.nom.localeCompare(b.nom)));
      }

      setFormOpen(false);
      setEditingId(null);
    } catch (error) {
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible d'enregistrer ce modèle.",
      );
    } finally {
      setEnCours(false);
    }
  }

  async function supprimer(id: string) {
    const confirme = window.confirm("Supprimer définitivement ce modèle de devis ?");
    if (!confirme) return;

    setErreurGlobale("");

    try {
      await appelApi(`/api/modeles-devis/${id}`, { method: "DELETE" });
      setModeles((anciens) => anciens.filter((m) => m.id !== id));
    } catch (error) {
      setErreurGlobale(
        error instanceof Error ? error.message : "Impossible de supprimer ce modèle.",
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] px-4 py-6 text-[#203B38] sm:px-7 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-5xl">
        {erreurGlobale && (
          <div role="alert" className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreurGlobale}
          </div>
        )}

        <div className="mb-8">
          <Link
            href="/devis"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] transition hover:text-[#0F172A]"
          >
            <span aria-hidden="true">←</span>
            Retour aux devis
          </Link>

          <div className="mt-6 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D8E3D8] bg-white/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#557269]">
                <span className="h-2 w-2 rounded-full bg-[#71947C]" />
                Gestion commerciale
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                Modèles de devis
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#687771] sm:text-base">
                Enregistrez vos prestations habituelles pour composer vos devis en
                quelques clics, sans tout ressaisir.
              </p>
            </div>

            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : ouvrirCreation())}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E293B] focus:outline-none focus:ring-4 focus:ring-[#94A3B8]/60"
            >
              <span className="text-xl leading-none">{formOpen ? "−" : "+"}</span>
              {formOpen ? "Fermer le formulaire" : "Nouveau modèle"}
            </button>
          </div>
        </div>

        {formOpen && (
          <section className="mb-8 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_8px_28px_rgba(23,61,58,0.06)]">
            <div className="border-b border-[#E9ECE5] bg-[#F0F4ED] px-5 py-5 sm:px-7">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#718879]">
                {editingId ? "Modification" : "Nouveau modèle"}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                {editingId ? "Modifier le modèle" : "Créer un modèle de devis"}
              </h2>
            </div>

            <form onSubmit={enregistrer} className="space-y-6 p-5 sm:p-7">
              <div className="grid gap-5 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#334155]">
                    Nom du modèle <span className="text-[#B96F4D]">*</span>
                  </span>
                  <input
                    required
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder="Ex. Peinture 2 pièces, Rénovation salle de bain..."
                    className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-[#334155]">
                    Description <span className="text-xs font-normal text-[#829087]">(Optionnel)</span>
                  </span>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="min-h-12 w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                  />
                </label>
              </div>

              <div className="border-t border-[#EDF0EA]" />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">Lignes du modèle</h3>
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
                    <label className="block sm:col-span-5">
                      <span className="mb-1 block text-xs font-semibold text-[#334155]">Désignation</span>
                      <input
                        value={ligne.designation}
                        onChange={(e) => majLigne(index, "designation", e.target.value)}
                        placeholder="Ex. Peinture 2 couches"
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
                      <span className="mb-1 block text-xs font-semibold text-[#334155]">Prix (€)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={ligne.prixUnitaire}
                        onChange={(e) => majLigne(index, "prixUnitaire", e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#203B38] outline-none focus:border-[#71947C]"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-semibold text-[#334155]">TVA</span>
                      <select
                        value={ligne.tauxTVA}
                        onChange={(e) => majLigne(index, "tauxTVA", e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#203B38] outline-none focus:border-[#71947C]"
                      >
                        <option value={20}>20 %</option>
                        <option value={10}>10 %</option>
                        <option value={5.5}>5,5 %</option>
                        <option value={0}>0 %</option>
                      </select>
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
                    {euro(totalLignes(lignes))} <span className="text-sm font-medium text-[#829087]">TTC</span>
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
                    {enCours ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Créer le modèle"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-[#E5E7DF] bg-white shadow-[0_4px_20px_rgba(23,61,58,0.04)]">
          <div className="border-b border-[#E9ECE5] px-5 py-5 sm:px-7">
            <h2 className="text-xl font-bold text-[#0F172A]">Vos modèles</h2>
            <p className="mt-1 text-sm text-[#7A8980]">
              {charge ? `${modeles.length} modèle(s) enregistré(s)` : "Chargement…"}
            </p>
          </div>

          {charge && modeles.length === 0 && (
            <div className="p-7 text-sm text-[#687771]">
              Aucun modèle pour l&apos;instant. Créez-en un pour accélérer vos prochains devis.
            </div>
          )}

          <ul className="divide-y divide-[#F0F2ED]">
            {modeles.map((modele) => (
              <li key={modele.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0F172A]">{modele.nom}</p>
                  {modele.description && (
                    <p className="mt-0.5 text-sm text-[#687771]">{modele.description}</p>
                  )}
                  <p className="mt-1 text-xs text-[#829087]">
                    {modele.lignes.length} ligne(s) · {euro(totalLignes(modele.lignes))} TTC
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => ouvrirEdition(modele)}
                    className="rounded-lg border border-[#DCE3DA] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC]"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => void supprimer(modele.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    Supprimer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
