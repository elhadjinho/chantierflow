// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AcomptesPage from "./page";

const FACTURE = {
  id: "f1", numero: "FAC-2026-0001", clientNom: "SARL Dupont", montant: 1200, statut: "À payer",
  lignes: [{ id: 1, designation: "Toiture", quantite: 1, prixUnitaire: 1000, tauxTVA: 20 }],
};
const ACOMPTE = {
  id: "a1", factureId: "f1", numero: "AC-2026-0001", type: "Acompte", description: "Acompte de 30 %",
  pourcentage: 30, montantHt: 300, tauxTva: 20, montantTtc: 360, statut: "À payer", date: "2020-01-10",
  factureNumero: "FAC-2026-0001", clientNom: "SARL Dupont", montantFacture: 1200,
};

type Appel = { url: string; methode: string; corps?: Record<string, unknown> };
let appels: Appel[];

function simulerReseau(acomptes: unknown[] = [ACOMPTE]) {
  appels = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const methode = init?.method ?? "GET";
    appels.push({ url, methode, corps: init?.body ? JSON.parse(init.body as string) : undefined });
    const repondre = (corps: unknown, ok = true) => ({ ok, json: async () => corps }) as Response;
    if (url === "/api/acomptes" && methode === "GET") return repondre({ delaiPaiement: 30, acomptes });
    if (url === "/api/factures") return repondre({ factures: [FACTURE] });
    return repondre({ success: true });
  }));
}

// Les montants français utilisent des espaces insécables : on les normalise pour comparer.
const texte = (el: HTMLElement) => (el.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");

beforeEach(() => simulerReseau());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("page Acomptes et situations", () => {
  it("affiche la liste, la synthèse et marque l'échéance dépassée « En retard »", async () => {
    render(<AcomptesPage />);
    expect(await screen.findByText("AC-2026-0001")).toBeTruthy();
    const ligne = screen.getByText("AC-2026-0001").closest("tr") as HTMLElement;
    expect(texte(ligne)).toContain("FAC-2026-0001");
    expect(texte(ligne)).toContain("SARL Dupont");
    expect(texte(ligne)).toContain("30 % de la facture");
    expect(texte(ligne)).toContain("360,00 €");
    expect(within(ligne).getByText("En retard")).toBeTruthy();
    expect(texte(document.body)).toContain("dont 1 en retard");
  });

  it("affiche un message quand il n'y a aucun acompte", async () => {
    simulerReseau([]);
    render(<AcomptesPage />);
    expect(await screen.findByText(/Aucun acompte pour l'instant/)).toBeTruthy();
  });

  it("calcule l'aperçu en direct et envoie le bon corps de requête", async () => {
    const user = userEvent.setup();
    render(<AcomptesPage />);
    await screen.findByText("AC-2026-0001");

    await user.click(screen.getByRole("button", { name: "+ Nouvel acompte" }));
    await user.selectOptions(screen.getAllByRole("combobox")[0], "f1");

    // 30 % par défaut de 1 200 € TTC à 20 % → 300 HT + 60 TVA = 360 TTC
    await waitFor(() => expect(texte(document.body)).toContain("Total TTC360,00 €"));
    expect(texte(document.body)).toContain("Déjà demandé : 360,00 €");
    expect(texte(document.body)).toContain("Reste à demander : 840,00 €");
    expect(texte(document.body)).toContain("Reste à demander après cet acompte : 480,00 €");

    await user.click(screen.getByRole("button", { name: "Créer l'acompte" }));
    await waitFor(() => expect(appels.some((a) => a.methode === "POST")).toBe(true));
    const post = appels.find((a) => a.methode === "POST")!;
    expect(post.url).toBe("/api/acomptes");
    expect(post.corps).toMatchObject({ factureId: "f1", type: "Acompte", tauxTva: 20, pourcentage: 30 });
    expect(post.corps?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("empêche de créer un acompte quand le pourcentage est invalide", async () => {
    const user = userEvent.setup();
    render(<AcomptesPage />);
    await screen.findByText("AC-2026-0001");
    await user.click(screen.getByRole("button", { name: "+ Nouvel acompte" }));
    await user.selectOptions(screen.getAllByRole("combobox")[0], "f1");
    const champ = screen.getByLabelText("Pourcentage de la facture");
    await user.clear(champ);
    await user.type(champ, "150");
    expect(screen.getByText(/pourcentage doit être compris entre 0 et 100/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Créer l'acompte" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("encaisse un acompte avec la date, le mode et la référence saisis", async () => {
    const user = userEvent.setup();
    render(<AcomptesPage />);
    await screen.findByText("AC-2026-0001");

    await user.click(screen.getByRole("button", { name: "Encaisser" }));
    expect(await screen.findByText("Encaisser AC-2026-0001")).toBeTruthy();
    await user.selectOptions(screen.getByDisplayValue("Virement"), "Chèque");
    await user.type(screen.getByRole("textbox"), "CHQ-42");
    await user.click(screen.getByRole("button", { name: "Confirmer l'encaissement" }));

    await waitFor(() => expect(appels.some((a) => a.url === "/api/acomptes/a1/payer")).toBe(true));
    const paiement = appels.find((a) => a.url === "/api/acomptes/a1/payer")!;
    expect(paiement.methode).toBe("POST");
    expect(paiement.corps).toMatchObject({ mode: "Chèque", reference: "CHQ-42" });
  });

  it("n'offre plus encaisser ni supprimer pour un acompte payé", async () => {
    simulerReseau([{ ...ACOMPTE, statut: "Payé" }]);
    render(<AcomptesPage />);
    await screen.findByText("AC-2026-0001");
    expect(screen.queryByRole("button", { name: "Encaisser" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Supprimer" })).toBeNull();
    expect(screen.getAllByText("Payé").length).toBeGreaterThan(0);
  });

  it("affiche l'erreur du serveur si la création échoue", async () => {
    const user = userEvent.setup();
    render(<AcomptesPage />);
    await screen.findByText("AC-2026-0001");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") return ({ ok: false, json: async () => ({ error: "Ce montant dépasse le reste à demander." }) }) as Response;
      return ({ ok: true, json: async () => (url === "/api/factures" ? { factures: [FACTURE] } : { delaiPaiement: 30, acomptes: [ACOMPTE] }) }) as Response;
    }));
    await user.click(screen.getByRole("button", { name: "+ Nouvel acompte" }));
    await user.selectOptions(screen.getAllByRole("combobox")[0], "f1");
    await user.click(screen.getByRole("button", { name: "Créer l'acompte" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(texte(screen.getByRole("alert"))).toContain("dépasse le reste à demander");
  });
});
