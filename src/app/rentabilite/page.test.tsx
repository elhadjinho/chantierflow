// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RentabilitePage from "./page";

const base = {
  clientNom: "Dupont", statut: "En cours", budget: 0, avancement: 0, caNetHt: 10000,
  coutDepenses: 4000, coutMainOeuvre: 1000, coutTotal: 5000, marge: 5000, margePct: 50,
  encaisse: 4000, resteAEncaisser: 8000, heures: 40, consommationPct: null, devisEnAttenteHt: 0,
  niveau: "bon", alertes: [],
};
const PERTE = {
  ...base, id: "c1", nom: "Villa en perte", caNetHt: 1000, coutTotal: 1500, marge: -500, margePct: -50,
  niveau: "perte", alertes: [{ niveau: "danger", message: "Chantier en perte : -500 € de marge." }],
};
const BON = { ...base, id: "c2", nom: "Maison rentable", budget: 6000, avancement: 40, consommationPct: 83.3,
  alertes: [{ niveau: "attention", message: "83,3 % du budget déjà consommés." }] };
const TERMINE = { ...base, id: "c3", nom: "Garage terminé", statut: "Terminer" };
const TOTAUX = { caNetHt: 21000, coutTotal: 11500, marge: 9500, margePct: 45.2, encaisse: 12000,
  resteAEncaisser: 24000, nbEnPerte: 1, nbAvecAlerte: 2 };

function reseau(reponse: { ok: boolean; corps: unknown }) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: reponse.ok, json: async () => reponse.corps }) as Response));
}
const texte = (el: Element | null) => (el?.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("page Rentabilité", () => {
  it("affiche la synthèse et les chantiers dans l'ordre du serveur (pertes d'abord)", async () => {
    reseau({ ok: true, corps: { chantiers: [PERTE, BON, TERMINE], totaux: TOTAUX } });
    render(<RentabilitePage />);
    await screen.findByText("Villa en perte");

    const corps = texte(document.body);
    expect(corps).toContain("21 000 €");               // facturé net
    expect(corps).toContain("9 500 €");                // marge
    expect(corps).toContain("(45,2 %)");
    expect(corps).toContain("1 chantier en perte");
    expect(corps).toContain("2 chantiers avec alerte");

    const titres = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titres).toEqual(["Villa en perte", "Maison rentable", "Garage terminé"]);
  });

  it("montre le niveau de chaque chantier et ses alertes", async () => {
    reseau({ ok: true, corps: { chantiers: [PERTE, BON], totaux: TOTAUX } });
    render(<RentabilitePage />);
    const perte = (await screen.findByText("Villa en perte")).closest("article") as HTMLElement;
    expect(within(perte).getByText("En perte")).toBeTruthy();
    expect(texte(within(perte).getByRole("list", { name: "Alertes" }))).toContain("en perte");

    const bon = screen.getByText("Maison rentable").closest("article") as HTMLElement;
    expect(within(bon).getByText("Rentable")).toBeTruthy();
    expect(texte(bon)).toContain("Budget consommé");
    expect(texte(bon)).toContain("Avancement du chantier");
  });

  it("filtre les chantiers : en perte, avec alertes, en cours", async () => {
    const user = userEvent.setup();
    reseau({ ok: true, corps: { chantiers: [PERTE, BON, TERMINE], totaux: TOTAUX } });
    render(<RentabilitePage />);
    await screen.findByText("Villa en perte");
    const filtre = screen.getByLabelText("Filtrer les chantiers");

    await user.selectOptions(filtre, "perte");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Villa en perte"]);

    await user.selectOptions(filtre, "alertes");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Villa en perte", "Maison rentable"]);

    await user.selectOptions(filtre, "en-cours");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Villa en perte", "Maison rentable"]);
  });

  it("n'affiche pas de barres de budget pour un chantier sans budget", async () => {
    reseau({ ok: true, corps: { chantiers: [TERMINE], totaux: TOTAUX } });
    render(<RentabilitePage />);
    await screen.findByText("Garage terminé");
    expect(screen.queryByText("Avancement du chantier")).toBeNull();
  });

  it("explique le refus quand le rôle n'a pas accès", async () => {
    reseau({ ok: false, corps: { error: "Votre rôle ne permet pas de consulter la rentabilité." } });
    render(<RentabilitePage />);
    expect(texte(await screen.findByRole("alert"))).toContain("ne permet pas de consulter la rentabilité");
  });

  it("invite à créer un chantier quand il n'y en a aucun", async () => {
    reseau({ ok: true, corps: { chantiers: [], totaux: { ...TOTAUX, caNetHt: 0, coutTotal: 0, marge: 0, margePct: null, nbEnPerte: 0, nbAvecAlerte: 0 } } });
    render(<RentabilitePage />);
    expect(await screen.findByText(/Aucun chantier\. Créez un chantier/)).toBeTruthy();
  });
});
