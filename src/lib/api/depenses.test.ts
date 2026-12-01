import { describe, expect, it } from "vitest";
import { CATEGORIES_DEPENSE, normaliserCategorieDepense } from "./depenses";

describe("normaliserCategorieDepense", () => {
  it("accepte toutes les catégories de l'API", () => {
    for (const c of CATEGORIES_DEPENSE) expect(normaliserCategorieDepense(c)).toBe(c);
  });

  // Régression : l'interface envoie « Main-d’œuvre », la base attend « Main-d'oeuvre ».
  it("accepte la graphie typographique envoyée par l'interface", () => {
    expect(normaliserCategorieDepense("Main-d’œuvre")).toBe("Main-d'oeuvre");
    expect(normaliserCategorieDepense("Main-d'œuvre")).toBe("Main-d'oeuvre");
    expect(normaliserCategorieDepense("  Main-d’oeuvre ")).toBe("Main-d'oeuvre");
  });

  it.each(["", "Inconnue", "main-d'oeuvre", null, undefined, 42])("refuse %j", (v) => {
    expect(normaliserCategorieDepense(v)).toBeNull();
  });
});
