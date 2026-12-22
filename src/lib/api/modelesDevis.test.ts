import { describe, expect, it } from "vitest";
import { parseModeleDevisBody, toModeleDevis } from "./modelesDevis";

const ligneValide = { id: 1, designation: "Peinture", quantite: 2, prixUnitaire: 150, tauxTVA: 20 as const };

describe("parseModeleDevisBody", () => {
  it("accepte un modèle complet valide", () => {
    const resultat = parseModeleDevisBody(
      { nom: "Peinture 2 pièces", description: "Modèle standard", lignes: [ligneValide] },
      false,
    );
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) {
      expect(resultat.data.nom).toBe("Peinture 2 pièces");
      expect(resultat.data.description).toBe("Modèle standard");
      expect(resultat.data.lignes).toHaveLength(1);
    }
  });

  it("rejette un nom trop court", () => {
    const resultat = parseModeleDevisBody({ nom: "A", lignes: [ligneValide] }, false);
    expect(resultat).toHaveProperty("error");
  });

  it("rejette un nom absent en création", () => {
    const resultat = parseModeleDevisBody({ lignes: [ligneValide] }, false);
    expect(resultat).toHaveProperty("error");
  });

  it("rejette des lignes vides en création", () => {
    const resultat = parseModeleDevisBody({ nom: "Modèle test", lignes: [] }, false);
    expect(resultat).toHaveProperty("error");
  });

  it("autorise une mise à jour partielle sans nom ni lignes", () => {
    const resultat = parseModeleDevisBody({ description: "Nouvelle description" }, true);
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) {
      expect(resultat.data.nom).toBeUndefined();
      expect(resultat.data.lignes).toBeUndefined();
      expect(resultat.data.description).toBe("Nouvelle description");
    }
  });

  it("laisse la description absente quand non fournie (la base applique son défaut)", () => {
    const resultat = parseModeleDevisBody({ nom: "Modèle test", lignes: [ligneValide] }, false);
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) expect(resultat.data.description).toBeUndefined();
  });
});

describe("toModeleDevis", () => {
  it("normalise une ligne de base de données", () => {
    const resultat = toModeleDevis({
      id: "id-1",
      nom: "Modèle test",
      description: "",
      lignes: [ligneValide],
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    });
    expect(resultat).toEqual({
      id: "id-1",
      nom: "Modèle test",
      description: "",
      lignes: [ligneValide],
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });
  });

  it("tolère un tableau de lignes manquant", () => {
    const resultat = toModeleDevis({
      id: "id-1",
      nom: "Modèle test",
      description: "",
      // @ts-expect-error -- cas défensif : valeur inattendue venant de la base
      lignes: null,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    });
    expect(resultat.lignes).toEqual([]);
  });
});
