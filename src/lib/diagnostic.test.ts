import { describe, expect, it } from "vitest";
import { verifierEnvironnement, verifierParametres, verifierSchema } from "./diagnostic";

const sans = <T extends Record<string, string>>(obj: T, ...cles: string[]) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !cles.includes(k)));

const complet = {
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-secret",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-secret",
  RESEND_API_KEY: "re_secret",
  RESEND_FROM: "ChantierFlow <noreply@exemple.fr>",
  NEXT_PUBLIC_APP_URL: "https://app.exemple.fr",
};

describe("verifierEnvironnement", () => {
  it("tout est ok avec une configuration complète", () => {
    const checks = verifierEnvironnement(complet);
    expect(checks.map((c) => c.statut)).toEqual(["ok", "ok", "ok"]);
  });

  // La page est visible par un administrateur : aucune valeur ne doit fuiter.
  it("ne révèle jamais la valeur d'une variable", () => {
    const texte = JSON.stringify(verifierEnvironnement(complet));
    for (const secret of ["anon-secret", "service-role-secret", "re_secret"]) {
      expect(texte).not.toContain(secret);
    }
  });

  it("nomme les variables manquantes", () => {
    const reste = sans(complet, "RESEND_API_KEY");
    const checks = verifierEnvironnement(reste);
    expect(checks.find((c) => c.label.startsWith("Resend"))).toMatchObject({ statut: "erreur", detail: expect.stringContaining("RESEND_API_KEY") });
  });

  it("traite une valeur vide comme manquante", () => {
    const checks = verifierEnvironnement({ ...complet, SUPABASE_SERVICE_ROLE_KEY: "  " });
    expect(checks[0]).toMatchObject({ statut: "erreur", detail: expect.stringContaining("SUPABASE_SERVICE_ROLE_KEY") });
  });

  it("accepte la clé publique « publishable » à la place de la clé anon", () => {
    const reste = sans(complet, "NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(verifierEnvironnement({ ...reste, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk" })[0].statut).toBe("ok");
    expect(verifierEnvironnement(reste)[0].statut).toBe("erreur");
  });

  it("avertit si l'URL n'est pas en HTTPS", () => {
    const url = (u: string) => verifierEnvironnement({ ...complet, NEXT_PUBLIC_APP_URL: u }).at(-1)!;
    expect(url("http://localhost:3000").statut).toBe("warning");
    expect(url("https://app.exemple.fr").statut).toBe("ok");
    expect(url("").statut).toBe("erreur");
  });
});

describe("verifierParametres", () => {
  it("ok si nom, SIRET et IBAN sont renseignés", () => {
    expect(verifierParametres({ nom: "A", identifiant_legal: "123", iban: "FR76" }).statut).toBe("ok");
  });
  it("liste les champs manquants", () => {
    expect(verifierParametres({ nom: "A", identifiant_legal: " ", iban: null })).toMatchObject({
      statut: "warning", detail: "Champs manquants : SIRET, IBAN",
    });
    expect(verifierParametres(null).detail).toContain("nom");
  });
});

describe("verifierSchema", () => {
  it("ok quand tout est en place", () => {
    const checks = verifierSchema({ tables_manquantes: [], tables_sans_rls: [], fonctions_manquantes: [] });
    expect(checks.map((c) => c.statut)).toEqual(["ok", "ok"]);
  });
  it("signale un RLS désactivé comme une erreur", () => {
    const checks = verifierSchema({ tables_sans_rls: ["factures"] });
    expect(checks.find((c) => c.label === "Sécurité RLS")).toMatchObject({ statut: "erreur", detail: expect.stringContaining("factures") });
  });
  it("signale les tables et fonctions manquantes", () => {
    const [c] = verifierSchema({ tables_manquantes: ["avoirs"], fonctions_manquantes: ["signer_devis"] });
    expect(c.statut).toBe("erreur");
    expect(c.detail).toContain("avoirs");
    expect(c.detail).toContain("signer_devis");
  });
  it("demande d'appliquer la migration si la fonction SQL est absente", () => {
    const [c] = verifierSchema(null);
    expect(c).toMatchObject({ statut: "erreur", detail: expect.stringContaining("diagnostic") });
  });
});
