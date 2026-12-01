import { describe, expect, it } from "vitest";
import { verifierLimite } from "./limites";

type Org = { plan?: string; essai_termine_le?: string | null } | null;

/** Faux client Supabase : renvoie l'organisation puis le nombre d'enregistrements. */
function fauxSupabase(org: Org, count: number | null, erreurCount = false) {
  return {
    from(table: string) {
      if (table === "organizations") {
        return { select: () => ({ eq: () => ({ single: async () => ({ data: org }) }) }) };
      }
      return {
        select: () => ({
          eq: async () => ({ count, error: erreurCount ? { message: "boom" } : null }),
        }),
      };
    },
  } as never;
}

const demain = () => new Date(Date.now() + 86_400_000).toISOString();
const hier = () => new Date(Date.now() - 86_400_000).toISOString();

describe("verifierLimite", () => {
  it("autorise sous la limite du plan gratuit", async () => {
    expect(await verifierLimite(fauxSupabase({ plan: "gratuit" }, 4), "org", "clients")).toBeNull();
  });

  it("bloque (403) à la limite du plan gratuit", async () => {
    const r = await verifierLimite(fauxSupabase({ plan: "gratuit" }, 5), "org", "clients");
    expect(r?.status).toBe(403);
  });

  it("applique les limites Pro pendant l'essai d'un compte gratuit", async () => {
    const org = { plan: "gratuit", essai_termine_le: demain() };
    expect(await verifierLimite(fauxSupabase(org, 50), "org", "clients")).toBeNull();
  });

  it("revient aux limites gratuites une fois l'essai terminé", async () => {
    const org = { plan: "gratuit", essai_termine_le: hier() };
    expect((await verifierLimite(fauxSupabase(org, 5), "org", "clients"))?.status).toBe(403);
  });

  it("ne limite jamais le plan business", async () => {
    expect(await verifierLimite(fauxSupabase({ plan: "business" }, 99_999), "org", "devis")).toBeNull();
  });

  it("considère un plan inconnu ou absent comme gratuit", async () => {
    expect((await verifierLimite(fauxSupabase(null, 3), "org", "chantiers"))?.status).toBe(403);
  });

  it.each([
    ["clients", 5], ["chantiers", 3], ["devis", 10], ["factures", 10], ["organization_members", 1],
  ] as const)("limite gratuite de %s = %i", async (table, limite) => {
    expect(await verifierLimite(fauxSupabase({ plan: "gratuit" }, limite - 1), "org", table)).toBeNull();
    expect((await verifierLimite(fauxSupabase({ plan: "gratuit" }, limite), "org", table))?.status).toBe(403);
  });

  it("ne bloque pas si le comptage échoue (échec ouvert)", async () => {
    expect(await verifierLimite(fauxSupabase({ plan: "gratuit" }, null, true), "org", "clients")).toBeNull();
  });
});
