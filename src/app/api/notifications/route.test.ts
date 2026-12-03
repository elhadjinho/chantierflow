import { beforeEach, describe, expect, it, vi } from "vitest";

type Resultat = { data?: unknown; count?: number | null };
const etat = vi.hoisted(() => ({ resultats: {} as Record<string, Resultat> }));

// Faux client Supabase : n'importe quelle chaîne .select().eq()… se résout avec le résultat de la table.
vi.mock("../../../lib/api/context", () => {
  const constructeur = (r: Resultat): unknown =>
    new Proxy({}, {
      get: (_cible, prop) =>
        prop === "then" ? (ok: (v: Resultat) => unknown) => ok(r) : () => constructeur(r),
    });
  return {
    isResponse: () => false,
    getAuthContext: async () => ({
      organizationId: "org-1",
      role: "owner",
      supabase: { from: (table: string) => constructeur(etat.resultats[table] ?? {}) },
    }),
  };
});

import { GET } from "./route";

type Notif = { id: string; type: string; message: string };
const lire = async () => ((await (await GET()).json()) as { notifications: Notif[] }).notifications;

beforeEach(() => {
  etat.resultats = { organizations: { data: { plan: "business" } } };
});

describe("GET /api/notifications", () => {
  // Régression : la clé de la réponse était « notifcations » (faute de frappe) et la cloche restait vide.
  it("répond avec la clé « notifications »", async () => {
    const json = (await (await GET()).json()) as Record<string, unknown>;
    expect(Object.keys(json)).toEqual(["notifications"]);
    expect(Array.isArray(json.notifications)).toBe(true);
  });

  it("signale les factures en retard avec le nom du client", async () => {
    etat.resultats.factures = { data: [{ id: "f1", numero: "FAC-0001", date: "2020-01-01", statut: "À payer", client: { nom: "Dupont" } }] };
    const [n] = await lire();
    expect(n).toMatchObject({ id: "facture-retard-f1", type: "facture_en_retard" });
    expect(n.message).toContain("FAC-0001");
    expect(n.message).toContain("Dupont");
  });

  it("accepte la jointure client renvoyée sous forme de tableau", async () => {
    etat.resultats.factures = { data: [{ id: "f1", numero: "FAC-1", date: "2020-01-01", statut: "À payer", client: [{ nom: "Martin" }] }] };
    expect((await lire())[0].message).toContain("Martin");
  });

  it("ne signale pas une facture dont l'échéance n'est pas dépassée", async () => {
    const aujourdhui = new Date().toISOString().slice(0, 10);
    etat.resultats.factures = { data: [{ id: "f1", numero: "FAC-9", date: aujourdhui, statut: "À payer", client: { nom: "X" } }] };
    expect((await lire()).some((x) => x.type === "facture_en_retard")).toBe(false);
  });

  it("ne signale pas une facture déjà payée", async () => {
    etat.resultats.factures = { data: [{ id: "f1", numero: "FAC-9", date: "2020-01-01", statut: "Payée", client: { nom: "X" } }] };
    expect((await lire()).some((x) => x.type === "facture_en_retard")).toBe(false);
  });

  it("annonce le vrai nombre de devis sans réponse (pas seulement 3)", async () => {
    etat.resultats.devis = { count: 42 };
    const n = (await lire()).find((x) => x.type === "devis_expire");
    expect(n?.message).toContain("42 devis");
  });

  it("n'annonce aucun devis sans réponse quand il n'y en a pas", async () => {
    etat.resultats.devis = { count: 0 };
    expect((await lire()).some((x) => x.type === "devis_expire")).toBe(false);
  });

  // Régression : seuls les 10 premiers matériaux étaient examinés.
  it("compte tous les stocks bas, y compris au-delà des 10 premiers matériaux", async () => {
    etat.resultats.materiaux = {
      data: [
        ...Array.from({ length: 12 }, () => ({ stock_actuel: 10, seuil_alerte: 5 })),
        ...Array.from({ length: 8 }, () => ({ stock_actuel: 1, seuil_alerte: 5 })),
      ],
    };
    const n = (await lire()).find((x) => x.type === "stock_bas");
    expect(n?.message).toContain("8 matériau(x)");
  });

  it("prévient quand la limite du plan gratuit approche (80 %)", async () => {
    etat.resultats.organizations = { data: { plan: "gratuit" } };
    etat.resultats.clients = { count: 4 };   // 4/5 clients
    etat.resultats.chantiers = { count: 1 };
    const n = await lire();
    expect(n.map((x) => x.id)).toContain("limite-clients");
    expect(n.map((x) => x.id)).not.toContain("limite-chantiers");
  });

  it("ne prévient jamais pour le plan business (illimité)", async () => {
    etat.resultats.clients = { count: 99999 };
    expect((await lire()).some((x) => x.type === "limite_plan")).toBe(false);
  });
});
