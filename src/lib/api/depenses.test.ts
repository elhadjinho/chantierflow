import { describe, expect, it } from "vitest";
import { CATEGORIES_DEPENSE, normaliserCategorieDepense } from "./depenses";

describe("normaliserCategorieDepense", () => {
  it("accepte toutes les catégories de l'API", () => {
    for (const c of CATEGORIES_DEPENSE) expect(normaliserCategorieDepense(c)).toBe(c);
  });

  // La contrainte CHECK de la base et l'interface utilisent « Main-d’œuvre » (apostrophe typographique).
  it("garde la graphie de la base : « Main-d’œuvre »", () => {
    expect(normaliserCategorieDepense("Main-d’œuvre")).toBe("Main-d’œuvre");
  });

  it("convertit les graphies ASCII vers celle de la base", () => {
    expect(normaliserCategorieDepense("Main-d'oeuvre")).toBe("Main-d’œuvre");
    expect(normaliserCategorieDepense("Main-d'œuvre")).toBe("Main-d’œuvre");
    expect(normaliserCategorieDepense("  Main-d’oeuvre ")).toBe("Main-d’œuvre");
  });

  it.each(["", "Inconnue", "main-d'oeuvre", null, undefined, 42])("refuse %j", (v) => {
    expect(normaliserCategorieDepense(v)).toBeNull();
  });
});
