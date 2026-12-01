import { describe, expect, it } from "vitest";
import { genererFEC, nomFichierFEC } from "./fec";

type Facture = Parameters<typeof genererFEC>[0]["factures"][number];

const facture = (over: Partial<Facture> = {}): Facture => ({
  numero: "FAC-0001",
  clientNom: "SARL Dupont",
  date: "2026-03-15",
  montant: 0,
  lignes: [{ quantite: 10, prixUnitaire: 100, tauxTVA: 20 }],
  ...over,
});

function fec(params: Partial<Parameters<typeof genererFEC>[0]> = {}) {
  const sortie = genererFEC({
    factures: [], paiements: [], depenses: [], annee: 2026, siren: "123456789", ...params,
  });
  const [entete, ...lignes] = sortie.replace("\uFEFF", "").split("\r\n");
  const colonnes = entete.split("\t");
  const lignesObj = lignes.map((l) => {
    const v = l.split("\t");
    return Object.fromEntries(colonnes.map((c, i) => [c, v[i]]));
  });
  return { sortie, colonnes, lignes: lignesObj };
}

const nombre = (s: string) => Number(s.replace(",", "."));

/** Somme débit − crédit par écriture, en centimes. */
function desequilibres(lignes: Record<string, string>[]) {
  const soldes = new Map<string, number>();
  for (const l of lignes) {
    const solde = Math.round(nombre(l.Debit) * 100) - Math.round(nombre(l.Credit) * 100);
    soldes.set(l.EcritureNum, (soldes.get(l.EcritureNum) ?? 0) + solde);
  }
  return [...soldes.entries()].filter(([, s]) => s !== 0);
}

describe("genererFEC — format", () => {
  it("écrit les 18 colonnes réglementaires dans l'ordre, séparées par des tabulations", () => {
    const { colonnes } = fec();
    expect(colonnes).toEqual([
      "JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib",
      "CompAuxNum", "CompAuxLib", "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit",
      "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise",
    ]);
  });

  it("commence par un BOM UTF-8 et sépare les lignes par CRLF", () => {
    const { sortie } = fec({ factures: [facture()] });
    expect(sortie.startsWith("\uFEFF")).toBe(true);
    expect(sortie).toContain("\r\n");
  });

  it("garde 18 champs sur chaque ligne, même avec des caractères parasites", () => {
    const { sortie, colonnes } = fec({
      factures: [facture({ clientNom: "Dupont\tet\nfils | SARL", numero: "FAC|0001" })],
    });
    for (const l of sortie.replace("\uFEFF", "").split("\r\n")) {
      expect(l.split("\t")).toHaveLength(colonnes.length);
    }
  });

  it("formate dates en AAAAMMJJ et montants avec une virgule", () => {
    const { lignes } = fec({ factures: [facture()] });
    expect(lignes[0].EcritureDate).toBe("20260315");
    expect(lignes[0].Debit).toBe("1200,00");
  });

  it("numérote les écritures de façon continue", () => {
    const { lignes } = fec({ factures: [facture(), facture({ numero: "FAC-0002" })] });
    expect([...new Set(lignes.map((l) => l.EcritureNum))]).toEqual(["2026000001", "2026000002"]);
  });
});

describe("genererFEC — ventes", () => {
  it("débite le client du TTC et crédite les ventes (HT) et la TVA", () => {
    const { lignes } = fec({ factures: [facture()] });
    expect(lignes.map((l) => [l.CompteNum, l.Debit, l.Credit])).toEqual([
      ["411000", "1200,00", "0,00"],
      ["706000", "0,00", "1000,00"],
      ["445710", "0,00", "200,00"],
    ]);
  });

  it("ventile la TVA par taux", () => {
    const { lignes } = fec({
      factures: [facture({ lignes: [
        { quantite: 1, prixUnitaire: 100, tauxTVA: 20 },
        { quantite: 1, prixUnitaire: 100, tauxTVA: 10 },
        { quantite: 1, prixUnitaire: 100, tauxTVA: 5.5 },
      ] })],
    });
    const tva = Object.fromEntries(
      lignes.filter((l) => l.CompteNum.startsWith("4457")).map((l) => [l.CompteNum, l.Credit]),
    );
    expect(tva).toEqual({ "445710": "20,00", "445711": "10,00", "445712": "5,50" });
  });

  it("n'écrit pas de ligne de TVA pour un taux à 0 %", () => {
    const { lignes } = fec({
      factures: [facture({ lignes: [{ quantite: 1, prixUnitaire: 100, tauxTVA: 0 }] })],
    });
    expect(lignes).toHaveLength(2);
  });

  it("équilibre débit et crédit sur des cas simples", () => {
    const { lignes } = fec({ factures: [facture(), facture({ numero: "FAC-0002" })] });
    expect(desequilibres(lignes)).toEqual([]);
  });

  // Une écriture comptable doit TOUJOURS être équilibrée au centime près.
  it("équilibre débit et crédit malgré les arrondis (500 factures aléatoires)", () => {
    let graine = 42;
    const alea = () => ((graine = (graine * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const taux = [0, 5.5, 10, 20];
    const factures = Array.from({ length: 500 }, (_, i) =>
      facture({
        numero: `FAC-${i}`,
        lignes: Array.from({ length: 1 + Math.floor(alea() * 4) }, () => ({
          quantite: Math.round(alea() * 1000) / 100 + 0.01,
          prixUnitaire: Math.round(alea() * 100000) / 100,
          tauxTVA: taux[Math.floor(alea() * 4)],
        })),
      }),
    );
    expect(desequilibres(fec({ factures }).lignes)).toEqual([]);
  });
});

describe("genererFEC — cohérence avec la facture", () => {
  // Même règle que la base (total_ttc_lignes) : arrondi du total TTC, pas ligne à ligne.
  it("le débit client égale le TTC arrondi de la facture", () => {
    const { lignes } = fec({
      factures: [facture({ lignes: [
        { quantite: 3, prixUnitaire: 33.33, tauxTVA: 5.5 },
        { quantite: 7, prixUnitaire: 12.99, tauxTVA: 10 },
        { quantite: 1, prixUnitaire: 0.37, tauxTVA: 20 },
      ] })],
    });
    const ttc = 3 * 33.33 * 1.055 + 7 * 12.99 * 1.1 + 0.37 * 1.2;
    expect(nombre(lignes[0].Debit)).toBeCloseTo(Math.round(ttc * 100) / 100, 2);
    expect(desequilibres(lignes)).toEqual([]);
  });
});

describe("genererFEC — encaissements et achats", () => {
  it("débite la banque et crédite le client pour un virement", () => {
    const { lignes } = fec({
      paiements: [{ id: "p1", factureNumero: "FAC-0001", clientNom: "Dupont", montant: 500,
        date: "2026-04-01", mode: "Virement", reference: "" }],
    });
    expect(lignes.map((l) => [l.JournalCode, l.CompteNum, l.Debit, l.Credit])).toEqual([
      ["BQ", "512000", "500,00", "0,00"],
      ["BQ", "411000", "0,00", "500,00"],
    ]);
  });

  it("utilise la caisse pour les espèces", () => {
    const { lignes } = fec({
      paiements: [{ id: "p1", factureNumero: "FAC-1", clientNom: "D", montant: 10,
        date: "2026-04-01", mode: "Espèces", reference: "" }],
    });
    expect(lignes[0].CompteNum).toBe("530000");
  });

  it.each([
    ["Matériaux", "601000"], ["Main-d'oeuvre", "641000"], ["Transport", "624000"],
    ["Location de matériel", "613000"], ["Sous-traitance", "611000"], ["Autre", "628000"],
  ])("impute la catégorie « %s » au compte %s", (categorie, compte) => {
    const { lignes } = fec({
      depenses: [{ id: "abcdef123456", description: "x", categorie, fournisseur: "F",
        montant: 100, date: "2026-02-01", reference: "" }],
    });
    expect(lignes[0].CompteNum).toBe(compte);
    expect(desequilibres(lignes)).toEqual([]);
  });

  // Régression : toute catégorie acceptée par l'API doit avoir un compte dédié.
  it("ne laisse aucune catégorie de dépense sur le compte par défaut sauf « Autre »", async () => {
    const { CATEGORIES_DEPENSE } = await import("./api/depenses");
    for (const categorie of CATEGORIES_DEPENSE.filter((c) => c !== "Autre")) {
      const { lignes } = fec({
        depenses: [{ id: "abcdef123456", description: "x", categorie, fournisseur: "F",
          montant: 1, date: "2026-02-01", reference: "" }],
      });
      expect(lignes[0].CompteNum, categorie).not.toBe("628000");
    }
  });
});

describe("nomFichierFEC", () => {
  it("suit le format SIRENFECAAAAMMJJ.txt (clôture au 31/12)", () => {
    expect(nomFichierFEC("123456789", 2026)).toBe("123456789FEC20261231.txt");
  });
});
