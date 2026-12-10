import { beforeEach, describe, expect, it, vi } from "vitest";

type Resultat = { data?: unknown; error?: { code: string } | null };
const etat = vi.hoisted(() => ({
  role: "owner",
  files: {} as Record<string, { data?: unknown; error?: { code: string } | null }[]>,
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
          return constructeur(file.length > 1 ? file.shift()! : file[0] ?? { data: [] });
        },
      },
    }),
  };
});

import { GET } from "./route";

const chantierRow = (over = {}) => ({
  id: "c1", nom: "Villa Dupont", client_id: "cl1", adresse: null, date_debut: null, date_fin: null,
  budget: 5000, avancement: 50, statut: "En cours", description: null, created_at: "2026-01-01",
  clients: { nom: "Dupont", entreprise: "SARL Dupont" }, ...over,
});

type Reponse = { chantiers: Record<string, unknown>[]; totaux: Record<string, unknown> };
const lire = async () => (await (await GET()).json()) as Reponse;

beforeEach(() => {
  etat.role = "owner";
  etat.files = {
    chantiers: [{ data: [chantierRow()] }],
    factures: [{ data: [{ id: "f1", chantier_id: "c1", montant: 12000, lignes: [{ quantite: 1, prixUnitaire: 10000, tauxTVA: 20 }] }] }],
    avoirs: [{ data: [] }],
    paiements: [{ data: [{ facture_id: "f1", montant: 4000 }] }],
    depenses: [{ data: [{ chantier_id: "c1", montant: 3600, montant_ht: 3000, montant_ttc: 3600, taux_tva: 20 }] }],
    pointages: [{ data: [{ chantier_id: "c1", heures: 40, taux_horaire: 25 }] }],
    devis: [{ data: [] }],
  };
});

describe("GET /api/rentabilite", () => {
  it("calcule la marge d'un chantier à partir des données de l'entreprise", async () => {
    const { chantiers, totaux } = await lire();
    expect(chantiers).toHaveLength(1);
    expect(chantiers[0]).toMatchObject({
      nom: "Villa Dupont", clientNom: "SARL Dupont",
      caNetHt: 10000, coutDepenses: 3000, coutMainOeuvre: 1000, coutTotal: 4000,
      marge: 6000, margePct: 60, niveau: "bon", encaisse: 4000, resteAEncaisser: 8000,
      consommationPct: 80,
    });
    expect(totaux).toMatchObject({ caNetHt: 10000, coutTotal: 4000, marge: 6000, nbEnPerte: 0 });
  });

  it("alerte quand le budget approche (80 %)", async () => {
    const { chantiers } = await lire();
    const messages = (chantiers[0].alertes as { message: string }[]).map((a) => a.message);
    expect(messages.some((m) => m.includes("du budget déjà consommés"))).toBe(true);
  });

  // Régression potentielle : Supabase coupe à 1 000 lignes sans prévenir.
  it("additionne toutes les pages quand il y a plus de 1 000 pointages", async () => {
    etat.files.pointages = [
      { data: Array.from({ length: 1000 }, () => ({ chantier_id: "c1", heures: 1, taux_horaire: 10 })) },
      { data: Array.from({ length: 5 }, () => ({ chantier_id: "c1", heures: 1, taux_horaire: 10 })) },
    ];
    const { chantiers } = await lire();
    expect(chantiers[0].coutMainOeuvre).toBe(10050);
  });

  it("réserve les chiffres à la direction et à la comptabilité", async () => {
    for (const role of ["collaborator"]) {
      etat.role = role;
      const r = await GET();
      expect(r.status).toBe(403);
    }
    for (const role of ["owner", "admin", "manager", "accountant"]) {
      etat.role = role;
      expect((await GET()).status).toBe(200);
    }
  });

  it("répond 500 sans fuiter de détail si une lecture échoue", async () => {
    etat.files.depenses = [{ data: null, error: { code: "XX000" } }];
    const r = await GET();
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("XX000");
  });

  it("renvoie une liste vide pour une entreprise sans chantier", async () => {
    etat.files.chantiers = [{ data: [] }];
    const { chantiers, totaux } = await lire();
    expect(chantiers).toEqual([]);
    expect(totaux).toMatchObject({ caNetHt: 0, marge: 0, margePct: null });
  });
});
