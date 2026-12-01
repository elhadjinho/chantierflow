import { describe, expect, it } from "vitest";
import { stocksSousSeuil } from "./notifications";

describe("stocksSousSeuil", () => {
  it("retient les matériaux au seuil ou en dessous", () => {
    const r = stocksSousSeuil([
      { id: 1, stock_actuel: 5, seuil_alerte: 10 },
      { id: 2, stock_actuel: 10, seuil_alerte: 10 },
      { id: 3, stock_actuel: 11, seuil_alerte: 10 },
    ]);
    expect(r.map((m) => m.id)).toEqual([1, 2]);
  });

  it("ignore les matériaux sans seuil d'alerte", () => {
    expect(stocksSousSeuil([{ stock_actuel: 0, seuil_alerte: 0 }, { stock_actuel: 0, seuil_alerte: null }])).toEqual([]);
  });

  it("accepte les nombres renvoyés en texte par la base (numeric)", () => {
    expect(stocksSousSeuil([{ stock_actuel: "3.500", seuil_alerte: "4.000" }])).toHaveLength(1);
  });

  it("un stock vide avec un seuil est en alerte", () => {
    expect(stocksSousSeuil([{ stock_actuel: null, seuil_alerte: 2 }])).toHaveLength(1);
  });

  it("gère l'absence de données", () => {
    expect(stocksSousSeuil(null)).toEqual([]);
    expect(stocksSousSeuil(undefined)).toEqual([]);
  });
});
