import { describe, expect, it } from "vitest";
import { dateEcheance, estEnRetard } from "./echeance";

describe("dateEcheance", () => {
  it("ajoute le délai en jours", () => {
    expect(dateEcheance("2026-03-15", 30)).toBe("2026-04-14");
    expect(dateEcheance("2026-03-15", 0)).toBe("2026-03-15");
  });
  it("passe le changement de mois et d'année", () => {
    expect(dateEcheance("2026-12-15", 30)).toBe("2027-01-14");
    expect(dateEcheance("2028-02-01", 28)).toBe("2028-02-29");   // année bissextile
  });
  it("n'est pas affectée par le changement d'heure", () => {
    expect(dateEcheance("2026-03-20", 10)).toBe("2026-03-30");
    expect(dateEcheance("2026-10-20", 10)).toBe("2026-10-30");
  });
  it("accepte une date avec heure", () => {
    expect(dateEcheance("2026-03-15T10:00:00Z", 1)).toBe("2026-03-16");
  });
});

describe("estEnRetard", () => {
  const f = { statut: "À payer", date: "2026-03-01" };
  it("est en retard le lendemain de l'échéance", () => {
    expect(estEnRetard(f, 30, "2026-03-31")).toBe(false);   // échéance = aujourd'hui
    expect(estEnRetard(f, 30, "2026-04-01")).toBe(true);
  });
  it("une facture payée n'est jamais en retard", () => {
    expect(estEnRetard({ ...f, statut: "Payée" }, 30, "2030-01-01")).toBe(false);
  });
  it("tient compte du délai des réglages", () => {
    expect(estEnRetard(f, 60, "2026-04-15")).toBe(false);
    expect(estEnRetard(f, 15, "2026-04-15")).toBe(true);
  });
  it("traite le statut « En retard » comme impayé", () => {
    expect(estEnRetard({ ...f, statut: "En retard" }, 30, "2026-05-01")).toBe(true);
  });
});
