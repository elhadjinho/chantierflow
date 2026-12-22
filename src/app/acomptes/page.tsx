"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import DocumentPDF from "../../components/document-pdf";
import {
  TAUX_TVA,
  calculerAcompte,
  resteADemander,
  statutAffiche,
  tauxTvaDominant,
  type TypeAcompte,
} from "../../lib/acomptes";
import { dateEcheance } from "../../lib/echeance";

type Acompte = {
  id: string;
  factureId: string;
  numero: string;
  type: TypeAcompte;
  description: string;
  pourcentage: number | null;
  montantHt: number;
  tauxTva: number;
  montantTtc: number;
  statut: string;
  date: string;
  factureNumero: string;
  clientNom: string;
  montantFacture: number;
};

type Facture = {
  id: string;
  numero: string;
  clientNom: string;
  montant: number;
  statut: string;
  lignes: unknown;
};

const MODES_PAIEMENT = ["Virement", "Espèces", "Chèque", "Carte bancaire", "Autre"];

const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

const aujourdhui = () => new Date().toISOString().slice(0, 10);

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Erreur.");
  return json;
}

const inputClass =
  "w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30";

const STYLE_STATUT: Record<string, string> = {
  "Payé": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "À payer": "bg-amber-50 text-amber-700 border-amber-200",
  "En retard": "bg-rose-50 text-rose-700 border-rose-200",
};

export default function AcomptesPage() {
  const [acomptes, setAcomptes] = useState<Acompte[]>([]);
  const [factures, setFactures] = useState<Facture[]>([]);
  const [delaiPaiement, setDelaiPaiement] = useState(30);
  const [charge, setCharge] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");

  // Formulaire de création
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [factureId, setFactureId] = useState("");
  const [type, setType] = useState<TypeAcompte>("Acompte");
  const [saisie, setSaisie] = useState<"pourcentage" | "montant">("pourcentage");
  const [pourcentage, setPourcentage] = useState("30");
  const [montantHt, setMontantHt] = useState("");
  const [tauxTva, setTauxTva] = useState(20);
  const [description, setDescription] = useState("");
  // Les dates du jour sont posées à l'ouverture des fenêtres (jamais pendant le rendu).
  const [date, setDate] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  // Encaissement
  const [aPayer, setAPayer] = useState<Acompte | null>(null);
  const [datePaiement, setDatePaiement] = useState("");
  const [modePaiement, setModePaiement] = useState("Virement");
  const [referencePaiement, setReferencePaiement] = useState("");

  const charger = useCallback(async () => {
    const [a, f] = await Promise.all([
      appelApi<{ acomptes: Acompte[]; delaiPaiement: number }>("/api/acomptes"),
      appelApi<{ factures: Facture[] }>("/api/factures"),
    ]);
    setAcomptes(a.acomptes);
    setDelaiPaiement(a.delaiPaiement);
    setFactures(f.factures);
  }, []);

  useEffect(() => {
    let actif = true;
    async function demarrer() {
      try {
        await charger();
      } catch (e) {
        if (actif) setErreurGlobale(e instanceof Error ? e.message : "Chargement impossible.");
      } finally {
        if (actif) setCharge(true);
      }
    }
    void demarrer();
    return () => { actif = false; };
  }, [charger]);

  // Total déjà demandé (acomptes + situations) par facture.
  const demande = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of acomptes) m.set(a.factureId, (m.get(a.factureId) ?? 0) + a.montantTtc);
    return m;
  }, [acomptes]);

  const facturesDisponibles = factures.filter(
    (f) => f.statut !== "Payée" && resteADemander(f.montant, demande.get(f.id) ?? 0) > 0,
  );
  const factureChoisie = factures.find((f) => f.id === factureId);
  const dejaDemande = factureChoisie ? demande.get(factureChoisie.id) ?? 0 : 0;
  const resteFacture = factureChoisie ? resteADemander(factureChoisie.montant, dejaDemande) : 0;

  // Aperçu en direct (calcul léger : pas besoin de le mémoriser).
  const calcul = factureChoisie
    ? calculerAcompte({
        montantFacture: factureChoisie.montant,
        tauxTva,
        pourcentage: saisie === "pourcentage" ? Number(pourcentage.replace(",", ".")) : null,
        montantHt: saisie === "montant" ? Number(montantHt.replace(",", ".")) : null,
      })
    : null;

  const totalDemande = acomptes.reduce((s, a) => s + a.montantTtc, 0);
  const totalEncaisse = acomptes.filter((a) => a.statut === "Payé").reduce((s, a) => s + a.montantTtc, 0);

  function choisirFacture(id: string) {
    setFactureId(id);
    const f = factures.find((x) => x.id === id);
    if (f) setTauxTva(tauxTvaDominant(f.lignes));
  }

  function ouvrirFormulaire() {
    setDate(aujourdhui());
    setErreur("");
    setFormulaireOuvert(true);
  }

  function ouvrirPaiement(a: Acompte) {
    setDatePaiement(aujourdhui());
    setErreur("");
    setAPayer(a);
  }

  function fermerFormulaire() {
    setFormulaireOuvert(false);
    setErreur("");
  }

  async function creer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    if (!calcul || "erreur" in calcul) {
      setErreur(calcul && "erreur" in calcul ? calcul.erreur : "Sélectionnez une facture.");
      return;
    }
    setEnvoi(true);
    try {
      await appelApi("/api/acomptes", {
        method: "POST",
        body: JSON.stringify({
          factureId,
          type,
          date,
          tauxTva,
          description,
          ...(saisie === "pourcentage"
            ? { pourcentage: Number(pourcentage.replace(",", ".")) }
            : { montantHt: Number(montantHt.replace(",", ".")) }),
        }),
      });
      await charger();
      fermerFormulaire();
      setDescription("");
      setFactureId("");
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Création impossible.");
    } finally {
      setEnvoi(false);
    }
  }

  async function encaisser(e: FormEvent) {
    e.preventDefault();
    if (!aPayer) return;
    setErreur("");
    setEnvoi(true);
    try {
      await appelApi(`/api/acomptes/${aPayer.id}/payer`, {
        method: "POST",
        body: JSON.stringify({ date: datePaiement, mode: modePaiement, reference: referencePaiement }),
      });
      await charger();
      setAPayer(null);
      setReferencePaiement("");
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Paiement impossible.");
    } finally {
      setEnvoi(false);
    }
  }

  async function supprimer(a: Acompte) {
    if (!window.confirm(`Supprimer ${a.numero} ?`)) return;
    setErreurGlobale("");
    try {
      await appelApi(`/api/acomptes/${a.id}`, { method: "DELETE" });
      await charger();
    } catch (err) {
      setErreurGlobale(err instanceof Error ? err.message : "Suppression impossible.");
    }
  }

  if (!charge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
        <p className="text-sm text-[#687771]">Chargement…</p>
      </div>
    );
  }

  const jour = aujourdhui();
  const nbEnRetard = acomptes.filter(
    (a) => statutAffiche(a, delaiPaiement, jour) === "En retard",
  ).length;

  return (
    <div className="min-h-screen bg-[#F4F5F7] p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* En-tête */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">Acomptes et situations</h1>
            <p className="mt-1 text-sm text-[#475569]">
              Demandez un paiement partiel sur une facture, suivez ce qui est encaissé et ce qu&apos;il reste à facturer.
            </p>
          </div>
          <button
            onClick={ouvrirFormulaire}
            className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#24564D]"
          >
            + Nouvel acompte
          </button>
        </div>

        {erreurGlobale && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreurGlobale}
          </div>
        )}

        {/* Synthèse */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">Demandé</p>
            <p className="mt-1 text-xl font-bold text-[#0F172A]">{euro(totalDemande)}</p>
          </div>
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">Encaissé</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{euro(totalEncaisse)}</p>
          </div>
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#687771]">À encaisser</p>
            <p className="mt-1 text-xl font-bold text-amber-700">{euro(totalDemande - totalEncaisse)}</p>
            {nbEnRetard > 0 && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                dont {nbEnRetard} en retard
              </p>
            )}
          </div>
        </div>

        {/* Liste */}
        {acomptes.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-12 text-center text-sm text-[#687771]">
            Aucun acompte pour l&apos;instant. Créez-en un à partir d&apos;une facture.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#E6E8DF] bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E6E8DF] bg-[#F4F5F7]">
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Numéro</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Facture</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Détail</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Échéance</th>
                  <th className="px-4 py-3 text-left font-semibold text-[#334155]">Statut</th>
                  <th className="px-4 py-3 text-right font-semibold text-[#334155]">Montant TTC</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2ED]">
                {acomptes.map((a) => {
                  const statut = statutAffiche(a, delaiPaiement, jour);
                  const total = demande.get(a.factureId) ?? 0;
                  const echeance = dateEcheance(a.date, delaiPaiement);
                  return (
                    <tr key={a.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0F172A]">{a.numero}</td>
                      <td className="px-4 py-3 text-[#334155]">
                        <div className="font-medium">{a.factureNumero}</div>
                        <div className="text-xs text-[#687771]">{a.clientNom}</div>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-[#475569]">
                        <div className="truncate">{a.description || a.type}</div>
                        {a.pourcentage !== null && (
                          <div className="text-xs text-[#687771]">
                            {String(a.pourcentage).replace(".", ",")} % de la facture
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#687771]">
                        {new Date(echeance + "T12:00:00").toLocaleDateString("fr-FR")}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STYLE_STATUT[statut]}`}>
                          {statut}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#0F172A]">{euro(a.montantTtc)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <DocumentPDF
                            type="facture"
                            titre={a.type === "Situation" ? "SITUATION DE TRAVAUX" : "FACTURE D'ACOMPTE"}
                            numero={a.numero}
                            date={a.date}
                            clientNom={a.clientNom}
                            statut={statut}
                            dateEcheance={echeance}
                            montant={a.montantTtc}
                            resteAPayer={a.statut === "Payé" ? 0 : a.montantTtc}
                            montantPaye={a.statut === "Payé" ? a.montantTtc : 0}
                            lignes={[{
                              id: 1,
                              designation: `${a.description || a.type} — facture ${a.factureNumero}`,
                              quantite: 1,
                              prixUnitaire: a.montantHt,
                              tauxTVA: a.tauxTva,
                            }]}
                            recapitulatif={[
                              { libelle: "Facture de référence", valeur: a.factureNumero },
                              { libelle: "Montant total de la facture (TTC)", valeur: euro(a.montantFacture) },
                              { libelle: "Total demandé à ce jour (acomptes et situations)", valeur: euro(total) },
                              { libelle: "Reste à facturer", valeur: euro(resteADemander(a.montantFacture, total)) },
                            ]}
                          />
                          {a.statut !== "Payé" && (
                            <>
                              <button
                                onClick={() => ouvrirPaiement(a)}
                                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                Encaisser
                              </button>
                              <button
                                onClick={() => void supprimer(a)}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                              >
                                Supprimer
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Création */}
      {formulaireOuvert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-[#E6E8DF] bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">Nouvel acompte</h2>
              <button
                onClick={fermerFormulaire}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#687771] hover:bg-[#F4F5F7]"
              >
                ✕
              </button>
            </div>

            {erreur && (
              <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {erreur}
              </div>
            )}

            <form onSubmit={creer} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">
                  Facture <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={factureId}
                  onChange={(e) => choisirFacture(e.target.value)}
                  className={inputClass}
                >
                  <option value="">— Sélectionner une facture —</option>
                  {facturesDisponibles.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.numero} · {f.clientNom} · {euro(f.montant)}
                    </option>
                  ))}
                </select>
                {factureChoisie && (
                  <p className="mt-1 text-xs text-[#475569]">
                    Déjà demandé : <strong>{euro(dejaDemande)}</strong> · Reste à demander :{" "}
                    <strong>{euro(resteFacture)}</strong>
                  </p>
                )}
                {facturesDisponibles.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    Aucune facture n&apos;a de solde à demander. Un devis accepté crée sa facture automatiquement.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#334155]">Type</label>
                  <select value={type} onChange={(e) => setType(e.target.value as TypeAcompte)} className={inputClass}>
                    <option value="Acompte">Acompte</option>
                    <option value="Situation">Situation de travaux</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#334155]">Date</label>
                  <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-semibold text-[#334155]">Montant</label>
                  <div className="flex gap-1 rounded-lg bg-[#F4F5F7] p-1 text-xs font-semibold">
                    {(["pourcentage", "montant"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSaisie(m)}
                        className={`rounded-md px-3 py-1 ${saisie === m ? "bg-white text-[#0F172A] shadow-sm" : "text-[#687771]"}`}
                      >
                        {m === "pourcentage" ? "En %" : "En € HT"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {saisie === "pourcentage" ? (
                    <input
                      inputMode="decimal"
                      value={pourcentage}
                      onChange={(e) => setPourcentage(e.target.value)}
                      placeholder="30"
                      aria-label="Pourcentage de la facture"
                      className={inputClass}
                    />
                  ) : (
                    <input
                      inputMode="decimal"
                      value={montantHt}
                      onChange={(e) => setMontantHt(e.target.value)}
                      placeholder="500"
                      aria-label="Montant HT"
                      className={inputClass}
                    />
                  )}
                  <select
                    value={tauxTva}
                    onChange={(e) => setTauxTva(Number(e.target.value))}
                    aria-label="Taux de TVA"
                    className={inputClass}
                  >
                    {TAUX_TVA.map((t) => (
                      <option key={t} value={t}>TVA {String(t).replace(".", ",")} %</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">Libellé (facultatif)</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={500}
                  placeholder="Ex. Acompte à la commande"
                  className={inputClass}
                />
              </div>

              {/* Aperçu */}
              {calcul && !("erreur" in calcul) && (
                <div className="rounded-xl border border-[#E6E8DF] bg-[#F8FAFC] p-4 text-sm">
                  <div className="flex justify-between"><span>Montant HT</span><span>{euro(calcul.montantHt)}</span></div>
                  <div className="flex justify-between"><span>TVA</span><span>{euro(calcul.montantTva)}</span></div>
                  <div className="mt-1 flex justify-between border-t border-[#E6E8DF] pt-1 font-bold text-[#0F172A]">
                    <span>Total TTC</span><span>{euro(calcul.montantTtc)}</span>
                  </div>
                  <p className="mt-2 text-xs text-[#687771]">
                    Reste à demander après cet acompte :{" "}
                    {euro(resteADemander(factureChoisie?.montant ?? 0, dejaDemande + calcul.montantTtc))}
                  </p>
                </div>
              )}
              {calcul && "erreur" in calcul && (
                <p className="text-xs text-rose-700">{calcul.erreur}</p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={fermerFormulaire} className="rounded-xl border border-[#DCE3DA] px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F5F7]">
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={envoi || !calcul || "erreur" in calcul}
                  className="rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-bold text-white hover:bg-[#24564D] disabled:opacity-50"
                >
                  {envoi ? "Création…" : "Créer l'acompte"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Encaissement */}
      {aPayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#E6E8DF] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">Encaisser {aPayer.numero}</h2>
              <button
                onClick={() => { setAPayer(null); setErreur(""); }}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#687771] hover:bg-[#F4F5F7]"
              >
                ✕
              </button>
            </div>
            <p className="mb-4 text-sm text-[#475569]">
              Montant : <strong>{euro(aPayer.montantTtc)}</strong>. Le paiement est enregistré sur la facture {aPayer.factureNumero}.
            </p>

            {erreur && (
              <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {erreur}
              </div>
            )}

            <form onSubmit={encaisser} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#334155]">Date</label>
                  <input type="date" required value={datePaiement} onChange={(e) => setDatePaiement(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#334155]">Mode</label>
                  <select value={modePaiement} onChange={(e) => setModePaiement(e.target.value)} className={inputClass}>
                    {MODES_PAIEMENT.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">Référence (facultatif)</label>
                <input value={referencePaiement} onChange={(e) => setReferencePaiement(e.target.value)} maxLength={200} className={inputClass} />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setAPayer(null); setErreur(""); }} className="rounded-xl border border-[#DCE3DA] px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F5F7]">
                  Annuler
                </button>
                <button type="submit" disabled={envoi} className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                  {envoi ? "Enregistrement…" : "Confirmer l'encaissement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
