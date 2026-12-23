import { describe, expect, it } from "vitest";
import { decisionRelance } from "./relances";

const DELAI = 30; // jours
const AUJOURDHUI = "2026-06-30";

describe("decisionRelance", () => {
  it("n'envoie rien si la facture n'est pas en retard", () => {
    const resultat = decisionRelance(
      { statut: "À payer", date: "2026-06-15", relanceEnvoyeeLe: null, clientEmail: "a@b.fr" },
      DELAI,
      AUJOURDHUI,
    );
    expect(resultat).toEqual({ envoyer: false, raison: "pas_en_retard" });
  });

  it("n'envoie rien si la facture est payée, même en retard de date", () => {
    const resultat = decisionRelance(
      { statut: "Payée", date: "2026-01-01", relanceEnvoyeeLe: null, clientEmail: "a@b.fr" },
      DELAI,
      AUJOURDHUI,
    );
    expect(resultat).toEqual({ envoyer: false, raison: "pas_en_retard" });
  });

  it("n'envoie rien si le client n'a pas d'e-mail", () => {
    const resultat = decisionRelance(
      { statut: "À payer", date: "2026-01-01", relanceEnvoyeeLe: null, clientEmail: null },
      DELAI,
      AUJOURDHUI,
    );
    expect(resultat).toEqual({ envoyer: false, raison: "pas_email" });
  });

  it("envoie une relance pour une facture en retard jamais relancée", () => {
    const resultat = decisionRelance(
      { statut: "À payer", date: "2026-01-01", relanceEnvoyeeLe: null, clientEmail: "a@b.fr" },
      DELAI,
      AUJOURDHUI,
    );
    expect(resultat.envoyer).toBe(true);
    if (resultat.envoyer) expect(resultat.nbJoursRetard).toBeGreaterThan(0);
  });

  it("n'envoie rien si la dernière relance date de moins de 7 jours", () => {
    const resultat = decisionRelance(
      { statut: "En retard", date: "2026-01-01", relanceEnvoyeeLe: "2026-06-25", clientEmail: "a@b.fr" },
      DELAI,
      AUJOURDHUI,
    );
    expect(resultat).toEqual({ envoyer: false, raison: "trop_recent" });
  });

  it("envoie une nouvelle relance si la dernière date d'au moins 7 jours", () => {
    const resultat = decisionRelance(
      { statut: "En retard", date: "2026-01-01", relanceEnvoyeeLe: "2026-06-23", clientEmail: "a@b.fr" },
      DELAI,
      AUJOURDHUI,
    );
    expect(resultat.envoyer).toBe(true);
  });

  it("respecte un cooldown personnalisé", () => {
    const resultat = decisionRelance(
      { statut: "En retard", date: "2026-01-01", relanceEnvoyeeLe: "2026-06-25", clientEmail: "a@b.fr" },
      DELAI,
      AUJOURDHUI,
      3,
    );
    expect(resultat.envoyer).toBe(true);
  });

  it("calcule un nombre de jours de retard croissant avec le temps", () => {
    const resultat = decisionRelance(
      { statut: "À payer", date: "2026-01-01", relanceEnvoyeeLe: null, clientEmail: "a@b.fr" },
      DELAI,
      "2026-12-01",
    );
    expect(resultat.envoyer).toBe(true);
    if (resultat.envoyer) expect(resultat.nbJoursRetard).toBeGreaterThan(150);
  });
});
