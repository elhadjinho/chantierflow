// Règles de la page /diagnostic. Fonctions pures (testables) : elles ne renvoient
// JAMAIS la valeur d'une variable d'environnement, seulement son nom ou son état.

export type Statut = "ok" | "erreur" | "warning";
export type Check = { label: string; statut: Statut; detail: string };

type Env = Record<string, string | undefined>;

const manquantes = (env: Env, noms: string[]) => noms.filter((n) => !env[n]?.trim());

export function verifierEnvironnement(env: Env, production: boolean): Check[] {
  const checks: Check[] = [];

  const supabase = manquantes(env, ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
  if (!env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() && !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    supabase.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  checks.push(
    supabase.length === 0
      ? { label: "Supabase (clés)", statut: "ok", detail: "URL, clé publique et clé serveur renseignées" }
      : { label: "Supabase (clés)", statut: "erreur", detail: `Manquant : ${supabase.join(", ")}` },
  );

  const stripe = manquantes(env, [
    "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET",
    "STRIPE_PRICE_PRO_MONTHLY", "STRIPE_PRICE_PRO_YEARLY",
    "STRIPE_PRICE_BUSINESS_MONTHLY", "STRIPE_PRICE_BUSINESS_YEARLY",
  ]);
  if (stripe.length > 0) {
    checks.push({ label: "Stripe", statut: "erreur", detail: `Manquant : ${stripe.join(", ")}` });
  } else if (production && env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
    checks.push({ label: "Stripe", statut: "warning", detail: "Clé en mode TEST en production (sk_test_…)" });
  } else {
    checks.push({ label: "Stripe", statut: "ok", detail: "Clés, secret de webhook et 4 prix renseignés" });
  }

  const resend = manquantes(env, ["RESEND_API_KEY", "RESEND_FROM"]);
  checks.push(
    resend.length === 0
      ? { label: "Resend (e-mails)", statut: "ok", detail: "Clé et expéditeur renseignés" }
      : { label: "Resend (e-mails)", statut: "erreur", detail: `Manquant : ${resend.join(", ")}` },
  );

  const url = env.NEXT_PUBLIC_APP_URL?.trim() ?? "";
  if (!url) {
    checks.push({ label: "URL de l'application", statut: "erreur", detail: "NEXT_PUBLIC_APP_URL manquante" });
  } else if (!url.startsWith("https://")) {
    checks.push({ label: "URL de l'application", statut: "warning", detail: `${url} : sans HTTPS, à changer en production` });
  } else {
    checks.push({ label: "URL de l'application", statut: "ok", detail: url });
  }

  return checks;
}

export function verifierParametres(
  p: { nom?: string | null; identifiant_legal?: string | null; iban?: string | null } | null,
): Check {
  const absents: string[] = [];
  if (!p?.nom?.trim()) absents.push("nom");
  if (!p?.identifiant_legal?.trim()) absents.push("SIRET");
  if (!p?.iban?.trim()) absents.push("IBAN");
  return absents.length === 0
    ? { label: "Paramètres entreprise", statut: "ok", detail: "Nom, SIRET et IBAN renseignés" }
    : { label: "Paramètres entreprise", statut: "warning", detail: `Champs manquants : ${absents.join(", ")}` };
}

export type SchemaDiagnostic = {
  tables_manquantes?: string[];
  tables_sans_rls?: string[];
  fonctions_manquantes?: string[];
};

export function verifierSchema(r: SchemaDiagnostic | null): Check[] {
  if (!r) {
    return [{
      label: "Base de données", statut: "erreur",
      detail: "Contrôle impossible : appliquez la migration 20261201000002_alignement.sql (fonction diagnostic_schema)",
    }];
  }
  const tables = r.tables_manquantes ?? [];
  const fonctions = r.fonctions_manquantes ?? [];
  const sansRls = r.tables_sans_rls ?? [];

  return [
    tables.length === 0 && fonctions.length === 0
      ? { label: "Tables et fonctions SQL", statut: "ok", detail: "Toutes présentes" }
      : {
          label: "Tables et fonctions SQL", statut: "erreur",
          detail: [
            tables.length ? `Tables manquantes : ${tables.join(", ")}` : "",
            fonctions.length ? `Fonctions manquantes : ${fonctions.join(", ")}` : "",
          ].filter(Boolean).join(" · "),
        },
    sansRls.length === 0
      ? { label: "Sécurité RLS", statut: "ok", detail: "Row Level Security actif sur toutes les tables" }
      : { label: "Sécurité RLS", statut: "erreur", detail: `RLS DÉSACTIVÉ sur : ${sansRls.join(", ")}` },
  ];
}
