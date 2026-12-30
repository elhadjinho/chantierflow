import { describe, expect, it } from "vitest";
import {
  libelleAction,
  categorieIcone,
  formatRelatif,
  cleJour,
  filtrerActivite,
  grouperParJour,
  type EntreeActivite,
} from "./activite";

describe("libelleAction", () => {
  it("retourne le libellé connu pour une action du catalogue", () => {
    expect(libelleAction("devis.signe")).toBe("Devis signé par le client");
    expect(libelleAction("paiement.enregistre")).toBe("Paiement enregistré");
  });

  it("retombe sur l'action brute, lisible, pour une action inconnue", () => {
    expect(libelleAction("chantier.archive")).toBe("chantier · archive");
  });
});

describe("categorieIcone", () => {
  it("détecte une signature (devis ou facture)", () => {
    expect(categorieIcone("devis.signe")).toBe("signature");
    expect(categorieIcone("facture.signee")).toBe("signature");
  });

  it("détecte un paiement, une relance, une suppression et une création", () => {
    expect(categorieIcone("paiement.enregistre")).toBe("paiement");
    expect(categorieIcone("relance.envoyee")).toBe("relance");
    expect(categorieIcone("devis.supprime")).toBe("suppression");
    expect(categorieIcone("client.cree")).toBe("creation");
  });

  it("retombe sur 'type' pour une action neutre", () => {
    expect(categorieIcone("devis.modifie")).toBe("type");
  });
});

describe("formatRelatif", () => {
  const maintenant = new Date("2026-12-24T12:00:00Z").getTime();

  it("affiche « à l'instant » pour moins d'une minute", () => {
    expect(formatRelatif(new Date(maintenant - 30_000).toISOString(), maintenant)).toBe("à l'instant");
  });

  it("affiche les minutes puis les heures puis les jours", () => {
    expect(formatRelatif(new Date(maintenant - 5 * 60_000).toISOString(), maintenant)).toBe("il y a 5 min");
    expect(formatRelatif(new Date(maintenant - 3 * 3_600_000).toISOString(), maintenant)).toBe("il y a 3 h");
    expect(formatRelatif(new Date(maintenant - 2 * 86_400_000).toISOString(), maintenant)).toBe("il y a 2 j");
  });

  it("affiche la date complète au-delà d'une semaine", () => {
    const resultat = formatRelatif(new Date(maintenant - 10 * 86_400_000).toISOString(), maintenant);
    expect(resultat).not.toMatch(/il y a|instant/);
  });
});

describe("cleJour", () => {
  it("formate une date en jour complet français", () => {
    expect(cleJour("2026-12-24T10:00:00Z")).toContain("2026");
  });

  it("regroupe deux horaires du même jour sous la même clé", () => {
    expect(cleJour("2026-12-24T08:00:00Z")).toBe(cleJour("2026-12-24T20:00:00Z"));
  });
});

function entree(partial: Partial<EntreeActivite>): EntreeActivite {
  return {
    id: "1",
    userName: null,
    action: "devis.cree",
    entityType: "devis",
    entityLabel: null,
    createdAt: "2026-12-24T10:00:00Z",
    ...partial,
  };
}

describe("filtrerActivite", () => {
  const entrees = [
    entree({ id: "1", entityType: "devis", entityLabel: "DEV-2026-0001", userName: "Alice" }),
    entree({ id: "2", entityType: "facture", entityLabel: "FAC-2026-0001", userName: "Bob" }),
    entree({ id: "3", entityType: "client", entityLabel: "Jean Dupont", userName: "Alice" }),
  ];

  it("ne filtre rien quand le type est 'tous' et la recherche est vide", () => {
    expect(filtrerActivite(entrees, "tous", "")).toHaveLength(3);
  });

  it("filtre par type d'entité", () => {
    const resultat = filtrerActivite(entrees, "facture", "");
    expect(resultat.map((e) => e.id)).toEqual(["2"]);
  });

  it("filtre par texte sur le libellé de l'entité", () => {
    const resultat = filtrerActivite(entrees, "tous", "dupont");
    expect(resultat.map((e) => e.id)).toEqual(["3"]);
  });

  it("filtre par texte sur le nom de l'utilisateur", () => {
    const resultat = filtrerActivite(entrees, "tous", "bob");
    expect(resultat.map((e) => e.id)).toEqual(["2"]);
  });

  it("combine le filtre de type et la recherche texte", () => {
    const resultat = filtrerActivite(entrees, "devis", "alice");
    expect(resultat.map((e) => e.id)).toEqual(["1"]);
  });
});

describe("grouperParJour", () => {
  it("regroupe les entrées par jour en conservant l'ordre", () => {
    const entrees = [
      entree({ id: "1", createdAt: "2026-12-24T08:00:00Z" }),
      entree({ id: "2", createdAt: "2026-12-24T20:00:00Z" }),
      entree({ id: "3", createdAt: "2026-12-23T08:00:00Z" }),
    ];
    const groupes = grouperParJour(entrees);
    expect(groupes).toHaveLength(2);
    expect(groupes[0][1].map((e) => e.id)).toEqual(["1", "2"]);
    expect(groupes[1][1].map((e) => e.id)).toEqual(["3"]);
  });

  it("retourne une liste vide pour une liste vide", () => {
    expect(grouperParJour([])).toEqual([]);
  });
});
