import { describe, expect, it } from "vitest";
import { messageRpc, parseLignes } from "./documents";

const ligne = { designation: "Mur en parpaing", quantite: 10, prixUnitaire: 100, tauxTVA: 20 };

describe("parseLignes", () => {
  it("accepte une ligne valide et numérote les lignes", () => {
    const r = parseLignes([ligne, { ...ligne, designation: "Enduit" }]);
    expect(r).toEqual({
      lignes: [
        { id: 1, designation: "Mur en parpaing", quantite: 10, prixUnitaire: 100, tauxTVA: 20 },
        { id: 2, designation: "Enduit", quantite: 10, prixUnitaire: 100, tauxTVA: 20 },
      ],
    });
  });

  it("applique 20 % de TVA par défaut", () => {
    const r = parseLignes([{ designation: "x", quantite: 1, prixUnitaire: 5 }]);
    expect(r).toMatchObject({ lignes: [{ tauxTVA: 20 }] });
  });

  it("nettoie la désignation", () => {
    const r = parseLignes([{ ...ligne, designation: "   Carrelage  " }]);
    expect(r).toMatchObject({ lignes: [{ designation: "Carrelage" }] });
  });

  it("accepte un prix unitaire à 0 (prestation offerte)", () => {
    expect(parseLignes([{ ...ligne, prixUnitaire: 0 }])).toHaveProperty("lignes");
  });

  it.each([0, 5.5, 10, 20])("accepte le taux de TVA %s %%", (taux) => {
    expect(parseLignes([{ ...ligne, tauxTVA: taux }])).toHaveProperty("lignes");
  });

  it.each([[7], [19.6], [-5], [21]])("refuse le taux de TVA %s %%", (taux) => {
    expect(parseLignes([{ ...ligne, tauxTVA: taux }])).toHaveProperty("error");
  });

  it.each([
    ["non-tableau", "abc"],
    ["tableau vide", []],
    ["null", null],
  ])("refuse %s", (_nom, valeur) => {
    expect(parseLignes(valeur)).toHaveProperty("error");
  });

  it("refuse plus de 100 lignes", () => {
    expect(parseLignes(Array.from({ length: 101 }, () => ligne))).toHaveProperty("error");
    expect(parseLignes(Array.from({ length: 100 }, () => ligne))).toHaveProperty("lignes");
  });

  it.each([
    ["désignation vide", { ...ligne, designation: "  " }],
    ["désignation trop longue", { ...ligne, designation: "a".repeat(301) }],
    ["quantité nulle", { ...ligne, quantite: 0 }],
    ["quantité négative", { ...ligne, quantite: -1 }],
    ["quantité NaN", { ...ligne, quantite: "abc" }],
    ["quantité énorme", { ...ligne, quantite: 1_000_001 }],
    ["prix négatif", { ...ligne, prixUnitaire: -0.01 }],
    ["prix Infinity", { ...ligne, prixUnitaire: Infinity }],
    ["ligne null", null],
    ["ligne non-objet", 42],
  ])("refuse une ligne invalide : %s", (_nom, brut) => {
    expect(parseLignes([brut])).toHaveProperty("error");
  });

  it("indique le numéro de la ligne fautive", () => {
    const r = parseLignes([ligne, { ...ligne, quantite: 0 }]);
    expect(r).toEqual({ error: expect.stringContaining("Ligne 2") });
  });

  it("convertit les nombres reçus en texte", () => {
    const r = parseLignes([{ ...ligne, quantite: "3", prixUnitaire: "12.5" }]);
    expect(r).toMatchObject({ lignes: [{ quantite: 3, prixUnitaire: 12.5 }] });
  });
});

describe("messageRpc", () => {
  it("affiche les messages métier levés par la base (P0001)", () => {
    expect(messageRpc({ code: "P0001", message: "Stock insuffisant." }, "Erreur")).toBe(
      "Stock insuffisant.",
    );
  });

  it("masque les erreurs techniques", () => {
    expect(messageRpc({ code: "42501", message: "permission denied for table x" }, "Erreur")).toBe(
      "Erreur",
    );
    expect(messageRpc({}, "Erreur")).toBe("Erreur");
  });
});
