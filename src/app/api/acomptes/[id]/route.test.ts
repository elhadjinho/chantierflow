import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type Resultat = { data?: unknown };
const etat = vi.hoisted(() => ({
  role: "owner",
  files: {} as Record<string, { data?: unknown }[]>,
  rpc: { resultat: { data: null, error: null } as { data: unknown; error: unknown }, appels: [] as { nom: string; args: Record<string, unknown> }[] },
}));

vi.mock("../../../../lib/api/context", async () => {
  const actual = await vi.importActual<typeof import("../../../../lib/api/context")>("../../../../lib/api/context");
  const constructeur = (r: Resultat): unknown =>
    new Proxy({}, {
      get: (_cible, prop) =>
        prop === "then" ? (ok: (v: Resultat) => unknown) => ok(r) : () => constructeur(r),
    });
  return {
    ...actual,
    isResponse: () => false,
    getAuthContext: async () => ({
      organizationId: "org-1",
      role: etat.role,
      supabase: {
        from: (table: string) => {
          const file = etat.files[table] ?? [];
          return constructeur(file.length > 1 ? file.shift()! : file[0] ?? {});
        },
        rpc: async (nom: string, args: Record<string, unknown>) => {
          etat.rpc.appels.push({ nom, args });
          return etat.rpc.resultat;
        },
      },
    }),
  };
});

import { DELETE } from "./route";
import { POST } from "./payer/route";

const ID = "223e4567-e89b-12d3-a456-426614174000";
const contexte = (id = ID) => ({ params: Promise.resolve({ id }) });
const payer = (body: unknown, id = ID) =>
  POST(new NextRequest(`http://localhost/api/acomptes/${id}/payer`, {
    method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" },
  }), contexte(id));
const supprimer = (id = ID) =>
  DELETE(new NextRequest(`http://localhost/api/acomptes/${id}`, { method: "DELETE" }), contexte(id));

beforeEach(() => {
  etat.role = "owner";
  etat.files = {};
  etat.rpc.appels = [];
  etat.rpc.resultat = { data: "paiement-1", error: null };
});

describe("POST /api/acomptes/[id]/payer", () => {
  it("enregistre l'encaissement via la fonction de la base", async () => {
    const r = await payer({ date: "2026-03-10", mode: "Chèque", reference: " CHQ-42 " });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, paiementId: "paiement-1" });
    expect(etat.rpc.appels[0]).toEqual({
      nom: "payer_acompte",
      args: { p_acompte_id: ID, p_date: "2026-03-10", p_mode: "Chèque", p_reference: "CHQ-42" },
    });
  });
  it("prend « Virement » par défaut", async () => {
    await payer({ date: "2026-03-10" });
    expect(etat.rpc.appels[0].args.p_mode).toBe("Virement");
  });
  it("refuse un identifiant, une date ou un mode invalide", async () => {
    expect((await payer({ date: "2026-03-10" }, "pas-un-uuid")).status).toBe(400);
    expect((await payer({})).status).toBe(400);
    expect((await payer({ date: "2026-03-10", mode: "Troc" })).status).toBe(400);
    expect(etat.rpc.appels).toHaveLength(0);
  });
  it("refuse les rôles sans droit sur les paiements", async () => {
    etat.role = "collaborator";
    expect((await payer({ date: "2026-03-10" })).status).toBe(403);
    expect(etat.rpc.appels).toHaveLength(0);
  });
  it("affiche le message métier de la base", async () => {
    etat.rpc.resultat = { data: null, error: { code: "P0001", message: "Cet acompte est déjà réglé" } };
    const r = await payer({ date: "2026-03-10" });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toBe("Cet acompte est déjà réglé");
  });
});

describe("DELETE /api/acomptes/[id]", () => {
  it("supprime un acompte non encaissé", async () => {
    etat.files.acomptes = [{ data: { id: ID, statut: "À payer" } }, { data: { id: ID } }];
    const r = await supprimer();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true });
  });
  it("refuse de supprimer un acompte déjà encaissé (409)", async () => {
    etat.files.acomptes = [{ data: { id: ID, statut: "Payé" } }];
    expect((await supprimer()).status).toBe(409);
  });
  it("répond 404 pour un acompte inconnu", async () => {
    etat.files.acomptes = [{ data: null }];
    expect((await supprimer()).status).toBe(404);
  });
  it("réserve la suppression à la direction", async () => {
    for (const role of ["accountant", "collaborator"]) {
      etat.role = role;
      expect((await supprimer()).status).toBe(403);
    }
  });
  it("refuse un identifiant invalide", async () => {
    expect((await supprimer("abc")).status).toBe(400);
  });
});
