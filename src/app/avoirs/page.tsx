"use client";

import { useEffect, useState, type FormEvent } from "react";

type Avoir = {
  id: string;
  factureId: string;
  numero: string;
  clientNom: string;
  date: string;
  montant: number;
  motif: string;
};

type Facture = {
  id: string;
  numero: string;
  clientNom: string;
  montant: number;
  statut: string;
};

const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(n);

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Erreur.");
  return json;
}

export default function AvoirsPage() {
  const [avoirs, setAvoirs]     = useState<Avoir[]>([]);
  const [factures, setFactures] = useState<Facture[]>([]);
  const [charge, setCharge]     = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");

  // Formulaire
  const [factureId, setFactureId]   = useState("");
  const [montant, setMontant]       = useState("");
  const [motif, setMotif]           = useState("");
  const [date, setDate]             = useState("");
  const [erreur, setErreur]         = useState("");
  const [envoi, setEnvoi]           = useState(false);
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);

  useEffect(() => {
    setDate(new Date().toISOString().slice(0, 10));

    let actif = true;
    async function charger() {
      try {
        const [resAvoirs, resFactures] = await Promise.all([
          appelApi<{ avoirs: Avoir[] }>("/api/avoirs"),
          appelApi<{ factures: Facture[] }>("/api/factures"),
        ]);
        if (!actif) return;
        setAvoirs(resAvoirs.avoirs);
        setFactures(resFactures.factures);
      } catch (e) {
        if (actif) setErreurGlobale(e instanceof Error ? e.message : "Erreur.");
      } finally {
        if (actif) setCharge(true);
      }
    }
    void charger();
    return () => { actif = false; };
  }, []);

  const factureSelectionnee = factures.find((f) => f.id === factureId);

  async function creerAvoir(e: FormEvent) {
    e.preventDefault();
    if (envoi) return;
    setErreur("");

    if (!factureId) { setErreur("Sélectionne une facture."); return; }
    const montantNum = Number(montant);
    if (!montant || !Number.isFinite(montantNum) || montantNum <= 0) {
      setErreur("Le montant est invalide."); return;
    }
    if (!motif.trim()) { setErreur("Le motif est obligatoire."); return; }
    if (!date) { setErreur("La date est obligatoire."); return; }

    setEnvoi(true);
    try {
      const { avoir } = await appelApi<{ avoir: Avoir }>("/api/avoirs", {
        method: "POST",
        body: JSON.stringify({ factureId, montant: montantNum, motif, date }),
      });
      setAvoirs((anciens) => [avoir, ...anciens]);
      setFormulaireOuvert(false);
      setFactureId(""); setMontant(""); setMotif("");
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Impossible de créer l'avoir.");
    } finally {
      setEnvoi(false);
    }
  }

  async function supprimer(avoir: Avoir) {
    if (!window.confirm(`Supprimer l'avoir ${avoir.numero} ? Cette action est irréversible.`)) return;
    try {
      await appelApi(`/api/avoirs/${avoir.id}`, { method: "DELETE" });
      setAvoirs((anciens) => anciens.filter((a) => a.id !== avoir.id));
    } catch (err) {
      setErreurGlobale(err instanceof Error ? err.message : "Impossible de supprimer.");
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30";

  if (!charge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
        <p className="text-sm text-[#687771]">Chargement…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] p-4 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">

        {/* En-tête */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">Avoirs</h1>
            <p className="mt-1 text-sm text-[#475569]">
              Notes de crédit émises en correction de factures.
            </p>
          </div>
          <button
            onClick={() => setFormulaireOuvert(true)}
            className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#24564D]"
          >
            + Nouvel avoir
          </button>
        </div>

        {erreurGlobale && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreurGlobale}
          </div>
        )}

        {/* Info légale */}
        <div className="rounded-2xl border border-[#94A3B8] bg-[#F1F5F9] p-4 text-sm text-[#1E293B]">
          <strong>Rappel légal :</strong> En France, une facture émise ne peut jamais
          être modifiée ni supprimée. Pour corriger une erreur ou annuler une prestation,
          vous devez émettre un avoir (note de crédit) qui vient en déduction de la facture originale.
        </div>

        {/* Liste des avoirs */}
        {avoirs.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-12 text-center text-sm text-[#687771]">
            Aucun avoir émis.
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E6E8DF] bg-[#F4F5F7]">
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Numéro</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Client</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Date</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Motif</th>
                  <th className="px-4 py-3 text-right font-semibold text-[#334155]">Montant</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2ED]">
                {avoirs.map((a) => (
                  <tr key={a.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0F172A]">
                      {a.numero}
                    </td>
                    <td className="px-4 py-3 text-[#334155]">{a.clientNom}</td>
                    <td className="px-4 py-3 text-[#687771]">
                      {new Date(a.date + "T12:00:00").toLocaleDateString("fr-FR")}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-[#475569]">
                      {a.motif}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-rose-600">
                      -{euro(a.montant)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => void supprimer(a)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Formulaire modale */}
      {formulaireOuvert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-[#E6E8DF] bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">Nouvel avoir</h2>
              <button
                onClick={() => { setFormulaireOuvert(false); setErreur(""); }}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F4F5F7] text-[#687771]"
              >
                ✕
              </button>
            </div>

            {erreur && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {erreur}
              </div>
            )}

            <form onSubmit={creerAvoir} className="space-y-4">
              {/* Facture */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">
                  Facture concernée <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={factureId}
                  onChange={(e) => setFactureId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">— Sélectionner une facture —</option>
                  {factures.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.numero} · {f.clientNom} · {euro(f.montant)}
                    </option>
                  ))}
                </select>
                {factureSelectionnee && (
                  <p className="mt-1 text-xs text-[#475569]">
                    Montant de la facture : <strong>{euro(factureSelectionnee.montant)}</strong>
                    {" "}· Statut : {factureSelectionnee.statut}
                  </p>
                )}
              </div>

              {/* Montant */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">
                  Montant de l&apos;avoir (€) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={montant}
                  onChange={(e) => setMontant(e.target.value)}
                  placeholder={factureSelectionnee ? `Max : ${factureSelectionnee.montant} €` : "0,00"}
                  className={inputClass}
                />
                {montant && factureSelectionnee && Number(montant) === factureSelectionnee.montant && (
                  <p className="mt-1 text-xs text-[#475569]">
                    Avoir total — annule entièrement la facture.
                  </p>
                )}
              </div>

              {/* Date */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">
                  Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              {/* Motif */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">
                  Motif <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  placeholder="Ex : Annulation de prestation, erreur de facturation, remise commerciale…"
                  className={`${inputClass} resize-none`}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={envoi}
                  className="flex-1 rounded-xl bg-[#0F172A] py-3 text-sm font-bold text-white hover:bg-[#24564D] disabled:opacity-60"
                >
                  {envoi ? "Création…" : "Émettre l'avoir"}
                </button>
                <button
                  type="button"
                  onClick={() => { setFormulaireOuvert(false); setErreur(""); }}
                  className="rounded-xl border border-[#DCE3DA] bg-white px-5 py-3 text-sm font-semibold text-[#334155] hover:bg-[#F1F5F9]"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}