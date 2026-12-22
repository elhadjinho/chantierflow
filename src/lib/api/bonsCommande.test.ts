import { describe, expect, it } from "vitest";
import {
  parseBonCommandeBody,
  parseLignesCommande,
  totalCommande,
} from "./bonsCommande";

const ligneValide = { designation: "Sacs de ciment", quantite: 10, prixUnitaire: 8.5 };

describe("parseLignesCommande", () => {
  it("accepte des lignes valides", () => {
    const resultat = parseLignesCommande([ligneValide]);
    expect(resultat).toHaveProperty("lignes");
    if ("lignes" in resultat) {
      expect(resultat.lignes).toEqual([{ id: 1, ...ligneValide }]);
    }
  });

  it("rejette une liste vide", () => {
    expect(parseLignesCommande([])).toHaveProperty("error");
  });

  it("rejette plus de 100 lignes", () => {
    const lignes = Array.from({ length: 101 }, () => ligneValide);
    expect(parseLignesCommande(lignes)).toHaveProperty("error");
  });

  it("rejette une désignation vide", () => {
    expect(parseLignesCommande([{ ...ligneValide, designation: "" }])).toHaveProperty("error");
  });

  it("rejette une quantité négative ou nulle", () => {
    expect(parseLignesCommande([{ ...ligneValide, quantite: 0 }])).toHaveProperty("error");
    expect(parseLignesCommande([{ ...ligneValide, quantite: -1 }])).toHaveProperty("error");
  });

  it("rejette un prix unitaire négatif", () => {
    expect(parseLignesCommande([{ ...ligneValide, prixUnitaire: -1 }])).toHaveProperty("error");
  });

  it("accepte un prix unitaire nul", () => {
    const resultat = parseLignesCommande([{ ...ligneValide, prixUnitaire: 0 }]);
    expect(resultat).toHaveProperty("lignes");
  });
});

describe("totalCommande", () => {
  it("additionne quantité × prix unitaire pour chaque ligne", () => {
    expect(
      totalCommande([
        { id: 1, designation: "A", quantite: 2, prixUnitaire: 10 },
        { id: 2, designation: "B", quantite: 3, prixUnitaire: 5 },
      ]),
    ).toBe(35);
  });

  it("retourne 0 pour une liste vide", () => {
    expect(totalCommande([])).toBe(0);
  });
});

describe("parseBonCommandeBody", () => {
  it("accepte un bon de commande complet valide", () => {
    const resultat = parseBonCommandeBody(
      {
        fournisseur: "Point P",
        date: "2026-01-15",
        lignes: [ligneValide],
      },
      false,
    );
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) {
      expect(resultat.data.fournisseur).toBe("Point P");
      expect(resultat.data.date).toBe("2026-01-15");
      expect(resultat.data.lignes).toHaveLength(1);
    }
  });

  it("rejette un fournisseur absent en création", () => {
    expect(
      parseBonCommandeBody({ date: "2026-01-15", lignes: [ligneValide] }, false),
    ).toHaveProperty("error");
  });

  it("laisse la date absente quand non fournie (la base applique current_date)", () => {
    const resultat = parseBonCommandeBody({ fournisseur: "Point P", lignes: [ligneValide] }, false);
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) expect(resultat.data.date).toBeUndefined();
  });

  it("rejette une date vide explicitement fournie", () => {
    expect(
      parseBonCommandeBody({ fournisseur: "Point P", date: "", lignes: [ligneValide] }, false),
    ).toHaveProperty("error");
  });

  it("rejette un format de date invalide", () => {
    const resultat = parseBonCommandeBody(
      { fournisseur: "Point P", date: "15/01/2026", lignes: [ligneValide] },
      false,
    );
    expect(resultat).toHaveProperty("error");
  });

  it("rejette une livraison prévue avant la date du bon", () => {
    const resultat = parseBonCommandeBody(
      {
        fournisseur: "Point P",
        date: "2026-01-15",
        dateLivraisonPrevue: "2026-01-10",
        lignes: [ligneValide],
      },
      false,
    );
    expect(resultat).toHaveProperty("error");
  });

  it("accepte une livraison prévue après la date du bon", () => {
    const resultat = parseBonCommandeBody(
      {
        fournisseur: "Point P",
        date: "2026-01-15",
        dateLivraisonPrevue: "2026-01-20",
        lignes: [ligneValide],
      },
      false,
    );
    expect(resultat).toHaveProperty("data");
  });

  it("rejette un statut invalide", () => {
    const resultat = parseBonCommandeBody(
      { fournisseur: "Point P", date: "2026-01-15", lignes: [ligneValide], statut: "Inconnu" },
      false,
    );
    expect(resultat).toHaveProperty("error");
  });

  it("rejette un chantierId mal formé", () => {
    const resultat = parseBonCommandeBody(
      { fournisseur: "Point P", date: "2026-01-15", lignes: [ligneValide], chantierId: "pas-un-uuid" },
      false,
    );
    expect(resultat).toHaveProperty("error");
  });

  it("autorise une mise à jour partielle (statut seul)", () => {
    const resultat = parseBonCommandeBody({ statut: "Envoyé" }, true);
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) {
      expect(resultat.data.statut).toBe("Envoyé");
      expect(resultat.data.fournisseur).toBeUndefined();
      expect(resultat.data.lignes).toBeUndefined();
    }
  });

  it("efface le chantier associé quand chantierId est vide", () => {
    const resultat = parseBonCommandeBody({ chantierId: "" }, true);
    expect(resultat).toHaveProperty("data");
    if ("data" in resultat) expect(resultat.data.chantier_id).toBeNull();
  });
});
