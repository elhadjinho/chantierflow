import { describe, expect, it } from "vitest";
import { PLANS } from "./stripe";

describe("PLANS", () => {
  const cles = ["clients", "chantiers", "devis", "factures", "membres"] as const;

  it("les limites augmentent du plan Gratuit au plan Business", () => {
    for (const cle of cles) {
      expect(PLANS.gratuit.limites[cle]).toBeLessThan(PLANS.pro.limites[cle]);
      expect(PLANS.pro.limites[cle]).toBeLessThan(PLANS.business.limites[cle]);
    }
  });

  it("le plan Business est illimité", () => {
    for (const cle of cles) expect(PLANS.business.limites[cle]).toBe(Infinity);
  });

  it("l'abonnement annuel coûte moins que 12 mois", () => {
    expect(PLANS.pro.prixAnnuel).toBeLessThan(PLANS.pro.prixMensuel * 12);
    expect(PLANS.business.prixAnnuel).toBeLessThan(PLANS.business.prixMensuel * 12);
  });

  // Garde-fou : l'affichage commercial doit refléter la limite réellement appliquée.
  it("le nombre de clients affiché correspond à la limite", () => {
    expect(PLANS.gratuit.fonctionnalites[0]).toBe(`${PLANS.gratuit.limites.clients} clients`);
    expect(PLANS.pro.fonctionnalites[0]).toBe(`${PLANS.pro.limites.clients} clients`);
  });
});
