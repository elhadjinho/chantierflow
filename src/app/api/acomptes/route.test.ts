import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type Resultat = { data?: unknown; count?: number | null };
const etat = vi.hoisted(() => ({
  role: "owner",
  // Résultats consommés dans l'ordre pour chaque table (le dernier est réutilisé).
  files: {} as Record<string, { data?: unknown; count?: number | null }[]>,
  rpc: { resultat: { data: null, error: null } as { data: unknown; error: unknown }, appels: [] as { nom: string; args: Record<string, unknown> }[] },
}));

vi.mock("../../../lib/api/context", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/api/context")>("../../../lib/api/context");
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
          const r = file.length > 1 ? file.shift()! : file[0] ?? {};
          return constructeur(r);
        },
        rpc: async (nom: string, args: Record<string, unknown>) => {
          etat.rpc.appels.push({ nom, args });
          return etat.rpc.resultat;
        },
      },
    }),
  };
});

import { GET, POST } from "./route";

const FACTURE_ID = "123e4567-e89b-12d3-a456-426614174000";
const ACOMPTE_ID = "223e4567-e89b-12d3-a456-426614174000";
const facture = { id: FACTURE_ID, numero: "FAC-2026-0001", client_nom: "SARL Dupont", montant: 1200, statut: "À payer" };
const ligneAcompte = (over: Record<string, unknown> = {}) => ({
  id: ACOMPTE_ID, facture_id: FACTURE_ID, numero: "AC-2026-0001", type: "Acompte",
  description: "Acompte de 30 %", pourcentage: 30, montant_ht: 300, taux_tva: 20,
  montant_ttc: 360, statut: "À payer", date: "2026-03-01", ...over,
});

const post = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/acomptes", {
    method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" },
  }));
const valide = { factureId: FACTURE_ID, type: "Acompte", date: "2026-03-01", tauxTva: 20, pourcentage: 30 };

beforeEach(() => {
  etat.role = "owner";
  etat.files = { factures: [{ data: facture }], acomptes: [{ data: [] }, { data: ligneAcompte() }] };
  etat.rpc.appels = [];
  etat.rpc.resultat = { data: ACOMPTE_ID, error: null };
});

describe("POST /api/acomptes — refus", () => {
  it.each(["collaborator"])("refuse le rôle %s (403)", async (role) => {
    etat.role = role;
    expect((await post(valide)).status).toBe(403);
    expect(etat.rpc.appels).toHaveLength(0);
  });

  it("refuse une facture sans identifiant valide", async () => {
    expect((await post({ ...valide, factureId: "abc" })).status).toBe(400);
  });
  it("refuse un type inconnu", async () => {
    expect((await post({ ...valide, type: "Remise" })).status).toBe(400);
  });
  it("refuse une date absente ou mal formée", async () => {
    expect((await post({ ...valide, date: undefined })).status).toBe(400);
    expect((await post({ ...valide, date: "01/03/2026" })).status).toBe(400);
  });
  it("répond 404 si la facture n'existe pas", async () => {
    etat.files.factures = [{ data: null }];
    expect((await post(valide)).status).toBe(404);
  });
  it("répond 409 si la facture est déjà payée", async () => {
    etat.files.factures = [{ data: { ...facture, statut: "Payée" } }];
    expect((await post(valide)).status).toBe(409);
  });
  it("refuse un pourcentage ou un taux de TVA invalide", async () => {
    expect((await post({ ...valide, pourcentage: 150 })).status).toBe(400);
    expect((await post({ ...valide, tauxTva: 7 })).status).toBe(400);
  });
  it("refuse un montant qui dépasse le reste à demander", async () => {
    etat.files.acomptes = [{ data: [{ montant_ttc: 360, type: "Acompte" }] }];
    const r = await post({ ...valide, pourcentage: 80 });   // 960 € alors qu'il reste 840 €
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toContain("reste à demander");
    expect(etat.rpc.appels).toHaveLength(0);
  });
  it("renvoie le message métier de la base", async () => {
    etat.rpc.resultat = { data: null, error: { code: "P0001", message: "Accès refusé" } };
    const r = await post(valide);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toBe("Accès refusé");
  });
});

describe("POST /api/acomptes — création", () => {
  it("calcule le HT depuis un pourcentage de la facture TTC", async () => {
    const r = await post(valide);
    expect(r.status).toBe(201);
    expect(etat.rpc.appels[0]).toEqual({
      nom: "creer_acompte",
      args: {
        p_facture_id: FACTURE_ID, p_type: "Acompte", p_description: "Acompte de 30 %",
        p_montant_ht: 300, p_taux_tva: 20, p_pourcentage: 30, p_date: "2026-03-01",
      },
    });
    const { acompte } = (await r.json()) as { acompte: Record<string, unknown> };
    expect(acompte).toMatchObject({ numero: "AC-2026-0001", montantTtc: 360, factureNumero: "FAC-2026-0001", clientNom: "SARL Dupont" });
  });

  it("accepte un montant HT et en déduit le pourcentage", async () => {
    await post({ factureId: FACTURE_ID, type: "Acompte", date: "2026-03-01", tauxTva: 10, montantHt: 500 });
    expect(etat.rpc.appels[0].args).toMatchObject({ p_montant_ht: 500, p_taux_tva: 10, p_pourcentage: 45.83 });
  });

  it("numérote les situations de travaux", async () => {
    etat.files.acomptes = [
      { data: [{ montant_ttc: 100, type: "Situation" }, { montant_ttc: 100, type: "Situation" }] },
      { data: ligneAcompte({ type: "Situation" }) },
    ];
    await post({ ...valide, type: "Situation", pourcentage: 40 });
    expect(etat.rpc.appels[0].args.p_description).toBe("Situation de travaux n°3 — 40 % de la facture");
  });

  it("garde le libellé saisi, nettoyé et limité à 500 caractères", async () => {
    await post({ ...valide, description: `  ${"x".repeat(600)}  ` });
    expect((etat.rpc.appels[0].args.p_description as string)).toHaveLength(500);
  });

  it("autorise le solde exact de la facture", async () => {
    etat.files.acomptes = [{ data: [{ montant_ttc: 360, type: "Acompte" }] }, { data: ligneAcompte() }];
    expect((await post({ ...valide, pourcentage: 70 })).status).toBe(201);   // 840 € = le reste
  });
});

describe("GET /api/acomptes", () => {
  it("renvoie les acomptes avec leur facture et le délai de paiement", async () => {
    etat.files.acomptes = [{ data: [ligneAcompte()] }];
    etat.files.factures = [{ data: [facture] }];
    etat.files.organization_settings = [{ data: { delai_paiement: 45 } }];
    const json = (await (await GET()).json()) as { delaiPaiement: number; acomptes: Record<string, unknown>[] };
    expect(json.delaiPaiement).toBe(45);
    expect(json.acomptes).toHaveLength(1);
    expect(json.acomptes[0]).toMatchObject({
      numero: "AC-2026-0001", montantTtc: 360, pourcentage: 30,
      factureNumero: "FAC-2026-0001", clientNom: "SARL Dupont", montantFacture: 1200,
    });
  });

  it("répond avec une liste vide sans acompte", async () => {
    etat.files.acomptes = [{ data: [] }];
    const json = (await (await GET()).json()) as { acomptes: unknown[] };
    expect(json.acomptes).toEqual([]);
  });
});
