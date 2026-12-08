import { describe, expect, it } from "vitest";
import {
  arrondi, calculerAcompte, libelleParDefaut, resteADemander, statutAffiche, tauxTvaDominant,
} from "./acomptes";

describe("arrondi", () => {
  it("arrondit au centime sans erreur de flottant", () => {
    expect(arrondi(1.005)).toBe(1.01);
    expect(arrondi(2.675)).toBe(2.68);
    expect(arrondi(0.1 + 0.2)).toBe(0.3);
  });
});

describe("tauxTvaDominant", () => {
  it("prend le taux qui pèse le plus en montant HT", () => {
    const lignes = [
      { quantite: 1, prixUnitaire: 100, tauxTVA: 20 },
      { quantite: 10, prixUnitaire: 100, tauxTVA: 10 },
    ];
    expect(tauxTvaDominant(lignes)).toBe(10);
  });
  it("revient à 20 % sans lignes ou avec un taux inconnu", () => {
    expect(tauxTvaDominant([])).toBe(20);
    expect(tauxTvaDominant(null)).toBe(20);
    expect(tauxTvaDominant([{ quantite: 1, prixUnitaire: 10, tauxTVA: 7 }])).toBe(20);
  });
  it("applique 20 % quand le taux d'une ligne n'est pas renseigné", () => {
    expect(tauxTvaDominant([{ quantite: 1, prixUnitaire: 50 }])).toBe(20);
  });
});

describe("calculerAcompte — par pourcentage", () => {
  it("30 % d'une facture de 1 200 € TTC à 20 %", () => {
    expect(calculerAcompte({ montantFacture: 1200, tauxTva: 20, pourcentage: 30 })).toEqual({
      montantHt: 300, montantTva: 60, montantTtc: 360, pourcentage: 30,
    });
  });
  it("le total reste cohérent : HT + TVA = TTC", () => {
    for (const pct of [10, 25, 33.33, 40, 66.67, 100]) {
      for (const taux of [0, 5.5, 10, 20]) {
        const r = calculerAcompte({ montantFacture: 1310, tauxTva: taux, pourcentage: pct });
        if ("erreur" in r) throw new Error(r.erreur);
        expect(arrondi(r.montantHt + r.montantTva)).toBe(r.montantTtc);
      }
    }
  });
  it("100 % ne dépasse jamais la facture de plus d'un centime", () => {
    for (const montant of [1310, 99.99, 12345.67, 0.5]) {
      for (const taux of [0, 5.5, 10, 20]) {
        const r = calculerAcompte({ montantFacture: montant, tauxTva: taux, pourcentage: 100 });
        if ("erreur" in r) throw new Error(r.erreur);
        expect(r.montantTtc).toBeLessThanOrEqual(montant + 0.01);
      }
    }
  });
  it.each([0, -5, 100.01, Number.NaN])("refuse le pourcentage %s", (pct) => {
    expect(calculerAcompte({ montantFacture: 1000, tauxTva: 20, pourcentage: pct })).toHaveProperty("erreur");
  });
});

describe("calculerAcompte — par montant HT", () => {
  it("500 € HT à 10 % = 550 € TTC, soit 45,83 % d'une facture de 1 200 €", () => {
    expect(calculerAcompte({ montantFacture: 1200, tauxTva: 10, montantHt: 500 })).toEqual({
      montantHt: 500, montantTva: 50, montantTtc: 550, pourcentage: 45.83,
    });
  });
  it("plafonne le pourcentage à 100", () => {
    const r = calculerAcompte({ montantFacture: 1000, tauxTva: 20, montantHt: 833.34 });
    if ("erreur" in r) throw new Error(r.erreur);
    expect(r.pourcentage).toBeLessThanOrEqual(100);
  });
  it.each([0, -1, Number.NaN, null])("refuse le montant %s", (ht) => {
    expect(calculerAcompte({ montantFacture: 1000, tauxTva: 20, montantHt: ht as number })).toHaveProperty("erreur");
  });
});

describe("calculerAcompte — garde-fous", () => {
  it("refuse un taux de TVA inconnu", () => {
    expect(calculerAcompte({ montantFacture: 1000, tauxTva: 7, pourcentage: 10 })).toEqual({
      erreur: expect.stringContaining("TVA"),
    });
  });
  it("refuse une facture à zéro", () => {
    expect(calculerAcompte({ montantFacture: 0, tauxTva: 20, pourcentage: 10 })).toHaveProperty("erreur");
  });
});

describe("resteADemander", () => {
  it("déduit les acomptes déjà émis", () => {
    expect(resteADemander(1200, 360)).toBe(840);
    expect(resteADemander(1200, 1200)).toBe(0);
  });
  it("ne descend jamais sous zéro", () => {
    expect(resteADemander(1000, 1000.01)).toBe(0);
  });
});

describe("statutAffiche", () => {
  const a = { statut: "À payer", date: "2026-03-01" };
  it("« En retard » le lendemain de l'échéance", () => {
    expect(statutAffiche(a, 30, "2026-03-31")).toBe("À payer");
    expect(statutAffiche(a, 30, "2026-04-01")).toBe("En retard");
  });
  it("un acompte payé reste « Payé », même très ancien", () => {
    expect(statutAffiche({ ...a, statut: "Payé" }, 30, "2030-01-01")).toBe("Payé");
  });
});

describe("libelleParDefaut", () => {
  it("décrit un acompte et une situation", () => {
    expect(libelleParDefaut("Acompte", 30, 1)).toBe("Acompte de 30 %");
    expect(libelleParDefaut("Acompte", 33.33, 1)).toBe("Acompte de 33,33 %");
    expect(libelleParDefaut("Acompte", null, 1)).toBe("Acompte");
    expect(libelleParDefaut("Situation", 40, 2)).toBe("Situation de travaux n°2 — 40 % de la facture");
    expect(libelleParDefaut("Situation", null, 3)).toBe("Situation de travaux n°3");
  });
});
