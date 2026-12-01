"use client";

import { useEffect, useState } from "react";

type Check = {
  label: string;
  statut: "ok" | "erreur" | "warning";
  detail: string;
};

type Etat = "chargement" | "pret" | "interdit" | "erreur";

export default function DiagnosticPage() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [etat, setEtat] = useState<Etat>("chargement");

  // Tous les contrôles sont faits côté serveur (/api/diagnostic) : le navigateur
  // ne peut pas lire les variables d'environnement ni le catalogue PostgreSQL.
  useEffect(() => {
    let actif = true;
    fetch("/api/diagnostic", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 403) return actif && setEtat("interdit");
        if (!r.ok) return actif && setEtat("erreur");
        const data = (await r.json()) as { checks: Check[] };
        if (actif) { setChecks(data.checks); setEtat("pret"); }
      })
      .catch(() => actif && setEtat("erreur"));
    return () => { actif = false; };
  }, []);

  const nbOk      = checks.filter((c) => c.statut === "ok").length;
  const nbErreurs = checks.filter((c) => c.statut === "erreur").length;
  const nbWarnings = checks.filter((c) => c.statut === "warning").length;

  const icone = (statut: Check["statut"]) => {
    switch (statut) {
      case "ok":          return <span className="text-green-600">✅</span>;
      case "erreur":      return <span className="text-rose-600">❌</span>;
      case "warning":     return <span className="text-orange-500">⚠️</span>;
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-6">

        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Diagnostic de mise en production
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Vérifiez que tout est correctement configuré avant de lancer.
          </p>
        </div>

        {/* Résumé */}
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-center">
            <p className="text-2xl font-bold text-green-700">{nbOk}</p>
            <p className="text-xs text-green-600">OK</p>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-center">
            <p className="text-2xl font-bold text-orange-600">{nbWarnings}</p>
            <p className="text-xs text-orange-500">Avertissements</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center">
            <p className="text-2xl font-bold text-rose-600">{nbErreurs}</p>
            <p className="text-xs text-rose-500">Erreurs</p>
          </div>
        </div>

        {etat === "chargement" && (
          <p className="text-sm text-[#475569]">Vérification en cours…</p>
        )}
        {etat === "interdit" && (
          <p className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-700">
            Cette page est réservée aux propriétaires et aux administrateurs.
          </p>
        )}
        {etat === "erreur" && (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            Impossible d&apos;exécuter le diagnostic. Vérifiez que vous êtes connecté.
          </p>
        )}

        {/* Liste des checks */}
        <div className="rounded-2xl border border-[#E6E8DF] bg-white overflow-hidden">
          <ul className="divide-y divide-[#F0F2ED]">
            {checks.map((check, i) => (
              <li key={i} className="flex items-start gap-4 px-5 py-4">
                <div className="mt-0.5 text-lg">{icone(check.statut)}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {check.label}
                  </p>
                  {check.detail && (
                    <p className={`mt-0.5 text-xs ${
                      check.statut === "erreur"   ? "text-rose-600"   :
                      check.statut === "warning"  ? "text-orange-500" :
                      check.statut === "ok"       ? "text-green-600"  :
                      "text-[#94A3B8]"
                    }`}>
                      {check.detail}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Checklist manuelle */}
        <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
          <h2 className="mb-4 font-bold text-[#0F172A]">
            Checklist manuelle avant déploiement
          </h2>
          <div className="space-y-3 text-sm">
            {[
              { fait: false, label: "Passer les clés Stripe en mode live (sk_live_... et pk_live_...)" },
              { fait: false, label: "Vérifier votre domaine sur Resend et mettre à jour RESEND_FROM" },
              { fait: false, label: "Mettre NEXT_PUBLIC_APP_URL avec votre vrai domaine (https://...)" },
              { fait: false, label: "Configurer le webhook Stripe en production avec la bonne URL" },
              { fait: false, label: "Vérifier les 4 événements Stripe (checkout.session.completed, subscription.updated/deleted, invoice.payment_failed)" },
              { fait: false, label: "Tester un paiement Stripe en mode live avec une vraie carte" },
              { fait: false, label: "Remplir les [champs] dans les pages légales (SIRET, adresse, médiateur)" },
              { fait: false, label: "Activer les sauvegardes automatiques dans Supabase (Settings → Backups)" },
              { fait: false, label: "Vérifier que SUPABASE_SERVICE_ROLE_KEY est bien dans les variables d'environnement Vercel" },
              { fait: false, label: "Faire un test complet : inscription → devis → signature → facture → paiement → export FEC" },
            ].map((item, i) => (
              <ChecklistItem key={i} label={item.label} />
            ))}
          </div>
        </div>

        {/* Variables d'environnement */}
        <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
          <h2 className="mb-4 font-bold text-[#0F172A]">
            Variables d&apos;environnement requises
          </h2>
          <div className="space-y-2 font-mono text-xs">
            {[
              ["NEXT_PUBLIC_SUPABASE_URL",             "obligatoire"],
              ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "obligatoire"],
              ["SUPABASE_SERVICE_ROLE_KEY",            "obligatoire"],
              ["STRIPE_SECRET_KEY",                    "obligatoire"],
              ["STRIPE_WEBHOOK_SECRET",                "obligatoire"],
              ["STRIPE_PRICE_PRO_MONTHLY",             "obligatoire"],
              ["STRIPE_PRICE_PRO_YEARLY",              "obligatoire"],
              ["STRIPE_PRICE_BUSINESS_MONTHLY",        "obligatoire"],
              ["STRIPE_PRICE_BUSINESS_YEARLY",         "obligatoire"],
              ["RESEND_API_KEY",                       "obligatoire"],
              ["RESEND_FROM",                          "obligatoire"],
              ["NEXT_PUBLIC_APP_URL",                  "obligatoire"],
            ].map(([nom, type]) => (
              <div key={nom} className="flex items-center justify-between gap-3 rounded-lg bg-[#F4F5F7] px-3 py-2">
                <code className="text-[#0F172A]">{nom}</code>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  type === "obligatoire"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-[#F1F5F9] text-[#475569]"
                }`}>
                  {type}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Guide Vercel */}
        <div className="rounded-2xl border border-[#94A3B8] bg-[#F1F5F9] p-5 text-sm text-[#1E293B]">
          <p className="font-bold">🚀 Déployer sur Vercel</p>
          <ol className="mt-3 space-y-2 pl-4">
            <li>1. Poussez votre code sur GitHub.</li>
            <li>2. Importez le projet sur <strong>vercel.com</strong>.</li>
            <li>3. Ajoutez toutes les variables d&apos;environnement dans Settings → Environment Variables.</li>
            <li>4. Déployez. Vercel détecte Next.js automatiquement.</li>
            <li>5. Dans Stripe, ajoutez <code>https://votre-domaine.com/api/stripe/webhook</code> comme endpoint.</li>
            <li>6. Copiez le Webhook Signing Secret dans <code>STRIPE_WEBHOOK_SECRET</code>.</li>
          </ol>
        </div>

      </div>
    </div>
  );
}

function ChecklistItem({ label }: { label: string }) {
  const [fait, setFait] = useState(false);
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={fait}
        onChange={(e) => setFait(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded accent-[#0F172A]"
      />
      <span className={`leading-relaxed ${fait ? "text-[#94A3B8] line-through" : "text-[#334155]"}`}>
        {label}
      </span>
    </label>
  );
}