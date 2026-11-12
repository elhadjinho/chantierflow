"use client";

import { useEffect, useState } from "react";
import { PLANS } from "../../lib/stripe";

type AbonnementInfo = {
  plan: string;
  planStatut: string;
  planExpireLe: string | null;
  aAbonnement: boolean;
  essaiExpire: boolean;
  joursEssaiRestants: number;
  peutGerer: boolean;
};

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Une erreur est survenue.");
  return json;
}

const BADGE_STATUT: Record<string, string> = {
  actif: "bg-green-100 text-green-800",
  essai: "bg-blue-100 text-blue-800",
  en_retard: "bg-orange-100 text-orange-800",
  annulé: "bg-gray-100 text-gray-600",
};

export default function AbonnementPage() {
  const [info, setInfo] = useState<AbonnementInfo | null>(null);
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [periode, setPeriode] = useState<"monthly" | "yearly">("monthly");

  useEffect(() => {
    appelApi<AbonnementInfo>("/api/abonnement")
      .then(setInfo)
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setChargement(false));
  }, []);

  async function demarrerCheckout(plan: "pro" | "business") {
    if (envoi) return;
    setEnvoi(true);
    setErreur("");

    try {
      const { url } = await appelApi<{ url: string }>("/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan, periode }),
      });
      window.location.href = url;
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur de redirection.");
      setEnvoi(false);
    }
  }

  async function ouvrirPortail() {
    if (envoi) return;
    setEnvoi(true);
    setErreur("");

    try {
      const { url } = await appelApi<{ url: string }>("/api/stripe/portal", {
        method: "POST",
      });
      window.location.href = url;
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur de redirection.");
      setEnvoi(false);
    }
  }

  const remiseAnnuelle = 17; // %

  return (
    <div className="min-h-screen bg-[#F4F6F0] p-4 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-8">

        {/* En-tête */}
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E28]">Abonnement</h1>
          <p className="mt-1 text-sm text-[#5A6E65]">
            Gérez votre plan et votre facturation.
          </p>
        </div>

        {erreur && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreur}
          </div>
        )}

        {chargement ? (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-12 text-center text-sm text-[#687771]">
            Chargement…
          </div>
        ) : (
          <>
            {/* Plan actuel */}
            {info && (
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-[#5A6E65]">Plan actuel</p>
                    <p className="mt-1 text-xl font-bold text-[#1A2E28] capitalize">
                      {info.plan}
                      <span className={`ml-3 inline-block rounded-full px-3 py-1 text-xs font-medium ${BADGE_STATUT[info.planStatut] ?? "bg-gray-100 text-gray-600"}`}>
                        {info.planStatut}
                      </span>
                    </p>
                    {!info.essaiExpire && info.joursEssaiRestants > 0 && (
                      <p className="mt-1 text-sm text-blue-600">
                        🎁 Essai gratuit — {info.joursEssaiRestants} jour{info.joursEssaiRestants > 1 ? "s" : ""} restant{info.joursEssaiRestants > 1 ? "s" : ""}
                      </p>
                    )}
                  </div>

                  {info.aAbonnement && info.peutGerer && (
                    <button
                      onClick={() => void ouvrirPortail()}
                      disabled={envoi}
                      className="rounded-xl border border-[#DCE3DA] bg-white px-5 py-2.5 text-sm font-semibold text-[#304D45] hover:bg-[#EBF0E8] disabled:opacity-60"
                    >
                      Gérer l'abonnement →
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Sélecteur mensuel / annuel */}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setPeriode("monthly")}
                className={`rounded-xl px-5 py-2 text-sm font-semibold transition ${
                  periode === "monthly"
                    ? "bg-[#173D3A] text-white"
                    : "bg-white text-[#304D45] border border-[#DCE3DA]"
                }`}
              >
                Mensuel
              </button>
              <button
                onClick={() => setPeriode("yearly")}
                className={`rounded-xl px-5 py-2 text-sm font-semibold transition ${
                  periode === "yearly"
                    ? "bg-[#173D3A] text-white"
                    : "bg-white text-[#304D45] border border-[#DCE3DA]"
                }`}
              >
                Annuel
                <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                  -{remiseAnnuelle}%
                </span>
              </button>
            </div>

            {/* Cartes des plans */}
            <div className="grid gap-6 sm:grid-cols-3">
              {/* Gratuit */}
              <div className={`rounded-2xl border p-6 ${info?.plan === "gratuit" ? "border-[#173D3A] ring-2 ring-[#173D3A]/20" : "border-[#E6E8DF] bg-white"}`}>
                <p className="text-sm font-semibold text-[#5A6E65]">Gratuit</p>
                <p className="mt-2 text-3xl font-bold text-[#1A2E28]">0 €</p>
                <p className="mt-1 text-xs text-[#9AA8A2]">pour toujours</p>
                <ul className="mt-6 space-y-2">
                  {PLANS.gratuit.fonctionnalites.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-[#4A5E56]">
                      <span className="text-[#9AA8A2]">✓</span> {f}
                    </li>
                  ))}
                </ul>
                {info?.plan === "gratuit" && (
                  <div className="mt-6 rounded-xl bg-[#EBF0E8] px-4 py-2 text-center text-sm font-medium text-[#2C4A3E]">
                    Plan actuel
                  </div>
                )}
              </div>

              {/* Pro */}
              <div className={`rounded-2xl border p-6 ${info?.plan === "pro" ? "border-[#173D3A] ring-2 ring-[#173D3A]/20" : "border-[#E6E8DF] bg-white"}`}>
                <p className="text-sm font-semibold text-[#5A6E65]">Pro</p>
                <p className="mt-2 text-3xl font-bold text-[#1A2E28]">
                  {periode === "yearly" ? Math.round(PLANS.pro.prixAnnuel / 12) : PLANS.pro.prixMensuel} €
                  <span className="ml-1 text-sm font-normal text-[#9AA8A2]">/mois</span>
                </p>
                {periode === "yearly" && (
                  <p className="mt-1 text-xs text-green-600">
                    {PLANS.pro.prixAnnuel} €/an — 2 mois offerts
                  </p>
                )}
                <ul className="mt-6 space-y-2">
                  {PLANS.pro.fonctionnalites.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-[#4A5E56]">
                      <span className="text-[#173D3A]">✓</span> {f}
                    </li>
                  ))}
                </ul>
                {info?.plan === "pro" ? (
                  <div className="mt-6 rounded-xl bg-[#EBF0E8] px-4 py-2 text-center text-sm font-medium text-[#2C4A3E]">
                    Plan actuel
                  </div>
                ) : info?.peutGerer && (
                  <button
                    onClick={() => void demarrerCheckout("pro")}
                    disabled={envoi}
                    className="mt-6 w-full rounded-xl bg-[#173D3A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24564D] disabled:opacity-60"
                  >
                    {envoi ? "Redirection…" : "Choisir Pro →"}
                  </button>
                )}
              </div>

              {/* Business */}
              <div className={`rounded-2xl border p-6 ${info?.plan === "business" ? "border-[#173D3A] ring-2 ring-[#173D3A]/20" : "border-[#E6E8DF] bg-white"}`}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[#5A6E65]">Business</p>
                  <span className="rounded-full bg-[#173D3A] px-2 py-0.5 text-xs font-medium text-white">
                    Populaire
                  </span>
                </div>
                <p className="mt-2 text-3xl font-bold text-[#1A2E28]">
                  {periode === "yearly" ? Math.round(PLANS.business.prixAnnuel / 12) : PLANS.business.prixMensuel} €
                  <span className="ml-1 text-sm font-normal text-[#9AA8A2]">/mois</span>
                </p>
                {periode === "yearly" && (
                  <p className="mt-1 text-xs text-green-600">
                    {PLANS.business.prixAnnuel} €/an — 2 mois offerts
                  </p>
                )}
                <ul className="mt-6 space-y-2">
                  {PLANS.business.fonctionnalites.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-[#4A5E56]">
                      <span className="text-[#173D3A]">✓</span> {f}
                    </li>
                  ))}
                </ul>
                {info?.plan === "business" ? (
                  <div className="mt-6 rounded-xl bg-[#EBF0E8] px-4 py-2 text-center text-sm font-medium text-[#2C4A3E]">
                    Plan actuel
                  </div>
                ) : info?.peutGerer && (
                  <button
                    onClick={() => void demarrerCheckout("business")}
                    disabled={envoi}
                    className="mt-6 w-full rounded-xl bg-[#173D3A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24564D] disabled:opacity-60"
                  >
                    {envoi ? "Redirection…" : "Choisir Business →"}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}