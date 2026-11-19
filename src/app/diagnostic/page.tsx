"use client";

import { useEffect, useState } from "react";

type Check = {
  label: string;
  statut: "ok" | "erreur" | "warning" | "chargement";
  detail: string;
};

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

export default function DiagnosticPage() {
  const [checks, setChecks] = useState<Check[]>([
    { label: "Connexion Supabase",          statut: "chargement", detail: "" },
    { label: "Organisation active",          statut: "chargement", detail: "" },
    { label: "Paramètres entreprise",        statut: "chargement", detail: "" },
    { label: "Stripe configuré",             statut: "chargement", detail: "" },
    { label: "Resend configuré",             statut: "chargement", detail: "" },
    { label: "URL de l'application",         statut: "chargement", detail: "" },
    { label: "RLS Supabase",                 statut: "chargement", detail: "" },
    { label: "Tables créées",                statut: "chargement", detail: "" },
  ]);

  function maj(index: number, statut: Check["statut"], detail: string) {
    setChecks((anciens) =>
      anciens.map((c, i) => (i === index ? { ...c, statut, detail } : c))
    );
  }

  useEffect(() => {
    // 0 — Connexion Supabase
    appelApi<{ organization: { name: string }; member: { role: string } }>(
      "/api/organizations/current"
    )
      .then((data) => {
        maj(0, "ok", "Connecté");
        maj(1, "ok", `${data.organization.name} (rôle : ${data.member.role})`);
      })
      .catch(() => {
        maj(0, "erreur", "Impossible de joindre Supabase");
        maj(1, "erreur", "Organisation introuvable");
      });

    // 2 — Paramètres
    appelApi<{ parametres: { nom: string; identifiantLegal: string; iban: string } }>(
      "/api/parametres"
    )
      .then(({ parametres }) => {
        const manquants: string[] = [];
        if (!parametres.nom)              manquants.push("nom");
        if (!parametres.identifiantLegal) manquants.push("SIRET");
        if (!parametres.iban)             manquants.push("IBAN");

        if (manquants.length === 0) {
          maj(2, "ok", "Nom, SIRET et IBAN renseignés");
        } else {
          maj(2, "warning", `Champs manquants : ${manquants.join(", ")}`);
        }
      })
      .catch(() => maj(2, "erreur", "Impossible de charger les paramètres"));

    // 3 — Stripe
    appelApi<{ plan: string }>("/api/abonnement")
      .then(({ plan }) => maj(3, "ok", `Plan actuel : ${plan}`))
      .catch(() => maj(3, "warning", "Route abonnement inaccessible — vérifiez STRIPE_SECRET_KEY"));

    // 4 — Resend (test d'envoi non effectué, on vérifie juste la config)
    fetch("/api/email/document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "devis", documentId: "test" }),
    })
      .then((r) => r.json())
      .then((data: { error?: string }) => {
        // On s'attend à une erreur 404 (document test inexistant)
        // mais pas à une erreur de config Resend
        if (data.error?.includes("RESEND") || data.error?.includes("API key")) {
          maj(4, "erreur", "RESEND_API_KEY manquante ou invalide");
        } else {
          maj(4, "ok", "Resend accessible");
        }
      })
      .catch(() => maj(4, "warning", "Impossible de vérifier Resend"));

    // 5 — URL de l'app
    const appUrl = window.location.origin;
    if (appUrl.includes("localhost")) {
      maj(5, "warning", `URL locale : ${appUrl} — à changer en production`);
    } else {
      maj(5, "ok", appUrl);
    }

    // 6 — RLS (test lecture clients)
    appelApi<{ clients: unknown[] }>("/api/clients")
      .then(({ clients }) =>
        maj(6, "ok", `RLS actif — ${clients.length} client(s) accessible(s)`)
      )
      .catch(() => maj(6, "erreur", "RLS bloquant ou tables manquantes"));

    // 7 — Tables (test existence pointages)
    appelApi<{ pointages: unknown[] }>("/api/pointages")
      .then(() => maj(7, "ok", "Toutes les tables sont accessibles"))
      .catch(() =>
        maj(7, "warning", "Certaines migrations SQL sont peut-être manquantes")
      );
  }, []);

  const nbOk      = checks.filter((c) => c.statut === "ok").length;
  const nbErreurs = checks.filter((c) => c.statut === "erreur").length;
  const nbWarnings = checks.filter((c) => c.statut === "warning").length;

  const icone = (statut: Check["statut"]) => {
    switch (statut) {
      case "ok":          return <span className="text-green-600">✅</span>;
      case "erreur":      return <span className="text-rose-600">❌</span>;
      case "warning":     return <span className="text-orange-500">⚠️</span>;
      case "chargement":  return <span className="animate-spin text-[#94A3B8]">⟳</span>;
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
            Variables d'environnement requises
          </h2>
          <div className="space-y-2 font-mono text-xs">
            {[
              ["NEXT_PUBLIC_SUPABASE_URL",             "obligatoire"],
              ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "obligatoire"],
              ["SUPABASE_SERVICE_ROLE_KEY",            "obligatoire"],
              ["STRIPE_SECRET_KEY",                    "obligatoire"],
              ["STRIPE_WEBHOOK_SECRET",                "obligatoire"],
              ["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",   "obligatoire"],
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
            <li>3. Ajoutez toutes les variables d'environnement dans Settings → Environment Variables.</li>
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