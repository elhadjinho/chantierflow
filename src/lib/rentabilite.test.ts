import { describe, expect, it } from "vitest";
import { calculerRentabilite, totalHtLignes, type EntreesRentabilite } from "./rentabilite";

const vide: EntreesRentabilite = { chantiers: [], factures: [], avoirs: [], paiements: [], depenses: [], pointages: [], devis: [] };
const chantier = (over = {}) => ({ id: "c1", nom: "Villa Dupont", clientNom: "Dupont", budget: 0, avancement: 0, statut: "En cours", ...over });
const lignes = (ht: number, tauxTVA = 20) => [{ quantite: 1, prixUnitaire: ht, tauxTVA }];
const depense = (ht: number, over = {}) => ({ chantierId: "c1", montant: ht * 1.2, montantHt: ht, montantTtc: ht * 1.2, tauxTva: 20, ...over });

function un(entrees: Partial<EntreesRentabilite>) {
  const r = calculerRentabilite({ ...vide, chantiers: [chantier()], ...entrees });
  return { ...r.chantiers[0], totaux: r.totaux };
}

describe("totalHtLignes", () => {
  it("somme quantité × prix, sans TVA", () => {
    expect(totalHtLignes([{ quantite: 10, prixUnitaire: 100 }, { quantite: 2, prixUnitaire: 50.5 }])).toBe(1101);
  });
  it("supporte l'absence de lignes", () => {
    expect(totalHtLignes(null)).toBe(0);
    expect(totalHtLignes([null, { quantite: "x" }])).toBe(0);
  });
});

describe("marge d'un chantier", () => {
  it("marge = CA net HT − dépenses HT − main-d'œuvre", () => {
    const r = un({
      factures: [{ id: "f1", chantierId: "c1", montant: 12000, lignes: lignes(10000) }],
      depenses: [depense(3000), depense(1000)],
      pointages: [{ chantierId: "c1", heures: 40, tauxHoraire: 25 }],
    });
    expect(r.caNetHt).toBe(10000);
    expect(r.coutDepenses).toBe(4000);
    expect(r.coutMainOeuvre).toBe(1000);
    expect(r.coutTotal).toBe(5000);
    expect(r.marge).toBe(5000);
    expect(r.margePct).toBe(50);
    expect(r.niveau).toBe("bon");
    expect(r.alertes).toEqual([]);
  });

  it("utilise le HT des lignes : le montant enregistré (HT ou TTC) importe peu", () => {
    const ttc = un({ factures: [{ id: "f1", chantierId: "c1", montant: 1200, lignes: lignes(1000) }] });
    const ht = un({ factures: [{ id: "f1", chantierId: "c1", montant: 1000, lignes: lignes(1000) }] });
    expect(ttc.caNetHt).toBe(1000);
    expect(ht.caNetHt).toBe(1000);
  });

  it("retombe sur le montant TTC converti quand une facture n'a pas de lignes", () => {
    expect(un({ factures: [{ id: "f1", chantierId: "c1", montant: 1200, lignes: [] }] }).caNetHt).toBe(1000);
  });

  it("déduit les avoirs (convertis en HT avec la TVA de la facture)", () => {
    const r = un({
      factures: [{ id: "f1", chantierId: "c1", montant: 1200, lignes: lignes(1000) }],
      avoirs: [{ factureId: "f1", montant: 120 }],
    });
    expect(r.caNetHt).toBe(900);
  });

  it("convertit une dépense saisie en TTC quand le HT est absent (anciennes lignes)", () => {
    const r = un({ depenses: [{ chantierId: "c1", montant: 120, montantHt: 0, montantTtc: 120, tauxTva: 20 }] });
    expect(r.coutDepenses).toBe(100);
  });

  it("ignore les factures, dépenses et pointages des autres chantiers", () => {
    const r = un({
      factures: [{ id: "f9", chantierId: "autre", montant: 999, lignes: lignes(999) }],
      depenses: [depense(500, { chantierId: "autre" })],
      pointages: [{ chantierId: "autre", heures: 10, tauxHoraire: 10 }],
    });
    expect(r.caNetHt).toBe(0);
    expect(r.coutTotal).toBe(0);
  });
});

describe("encaissements", () => {
  it("calcule l'encaissé et le reste à encaisser en TTC", () => {
    const r = un({
      factures: [{ id: "f1", chantierId: "c1", montant: 1200, lignes: lignes(1000) }],
      paiements: [{ factureId: "f1", montant: 500 }],
    });
    expect(r.encaisse).toBe(500);
    expect(r.resteAEncaisser).toBe(700);
  });
  it("un avoir réduit ce qu'il reste à encaisser, jamais sous zéro", () => {
    const r = un({
      factures: [{ id: "f1", chantierId: "c1", montant: 1200, lignes: lignes(1000) }],
      avoirs: [{ factureId: "f1", montant: 1500 }],
    });
    expect(r.resteAEncaisser).toBe(0);
  });
});

describe("niveaux et alertes", () => {
  it("perte : marge négative, alerte « danger »", () => {
    const r = un({
      factures: [{ id: "f1", chantierId: "c1", montant: 1200, lignes: lignes(1000) }],
      depenses: [depense(1500)],
    });
    expect(r.niveau).toBe("perte");
    expect(r.marge).toBe(-500);
    expect(r.alertes[0]).toMatchObject({ niveau: "danger" });
    expect(r.alertes[0].message).toContain("en perte");
  });

  it("marge faible sous 15 %, correcte à 15 % pile", () => {
    const faible = un({ factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(1000) }], depenses: [depense(900)] });
    expect(faible.niveau).toBe("faible");
    expect(faible.alertes[0].message).toContain("Marge faible");
    const limite = un({ factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(1000) }], depenses: [depense(850)] });
    expect(limite.niveau).toBe("bon");
  });

  it("des coûts sans facture : niveau inconnu mais alerte", () => {
    const r = un({ depenses: [depense(800)] });
    expect(r.niveau).toBe("inconnu");
    expect(r.margePct).toBeNull();
    expect(r.alertes[0].message).toContain("aucune facture");
  });

  it("rien du tout : aucune alerte", () => {
    const r = un({});
    expect(r.niveau).toBe("inconnu");
    expect(r.alertes).toEqual([]);
  });

  it("budget dépassé : danger avec le montant du dépassement", () => {
    const r = un({
      chantiers: [chantier({ budget: 1000 })],
      factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(5000) }],
      depenses: [depense(1300)],
    });
    expect(r.alertes.find((a) => a.message.includes("Budget dépassé"))).toMatchObject({ niveau: "danger" });
    expect(r.alertes.find((a) => a.message.includes("Budget dépassé"))?.message).toContain("300");
  });

  it("budget consommé à 80 % : attention", () => {
    const r = un({
      chantiers: [chantier({ budget: 1000, avancement: 80 })],
      factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(5000) }],
      depenses: [depense(800)],
    });
    expect(r.consommationPct).toBe(80);
    expect(r.alertes.some((a) => a.message.includes("80 % du budget"))).toBe(true);
  });

  it("dérive : le budget part plus vite que l'avancement (chantier en cours seulement)", () => {
    const entrees = {
      factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(5000) }],
      depenses: [depense(500)],
    };
    const encours = un({ ...entrees, chantiers: [chantier({ budget: 1000, avancement: 10 })] });
    expect(encours.alertes.some((a) => a.message.includes("plus vite que l'avancement"))).toBe(true);
    const termine = un({ ...entrees, chantiers: [chantier({ budget: 1000, avancement: 10, statut: "Terminer" })] });
    expect(termine.alertes.some((a) => a.message.includes("plus vite"))).toBe(false);
  });

  it("pas d'alerte de budget sans budget saisi", () => {
    const r = un({ factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(5000) }], depenses: [depense(4000)] });
    expect(r.consommationPct).toBeNull();
    expect(r.alertes.some((a) => a.message.includes("budget"))).toBe(false);
  });

  it("signale les heures sans taux horaire : la main-d'œuvre est sous-estimée", () => {
    const r = un({
      factures: [{ id: "f", chantierId: "c1", montant: 0, lignes: lignes(5000) }],
      pointages: [{ chantierId: "c1", heures: 8, tauxHoraire: 0 }, { chantierId: "c1", heures: 2, tauxHoraire: 30 }],
    });
    expect(r.heures).toBe(10);
    expect(r.heuresSansTaux).toBe(8);
    expect(r.coutMainOeuvre).toBe(60);
    expect(r.alertes.some((a) => a.message.includes("8 h pointées sans taux horaire"))).toBe(true);
  });

  it("compte les devis envoyés ou en brouillon comme « en attente »", () => {
    const r = un({
      devis: [
        { chantierId: "c1", statut: "Envoyé", lignes: lignes(2000) },
        { chantierId: "c1", statut: "Brouillon", lignes: lignes(500) },
        { chantierId: "c1", statut: "Accepté", lignes: lignes(9999) },
        { chantierId: null, statut: "Envoyé", lignes: lignes(7777) },
      ],
    });
    expect(r.devisEnAttenteHt).toBe(2500);
  });
});

describe("tri et totaux", () => {
  const entrees: EntreesRentabilite = {
    ...vide,
    chantiers: [
      chantier({ id: "bon", nom: "B Bon" }), chantier({ id: "perte", nom: "A Perte" }),
      chantier({ id: "faible", nom: "C Faible" }), chantier({ id: "vide", nom: "D Vide" }),
    ],
    factures: [
      { id: "f1", chantierId: "bon", montant: 0, lignes: lignes(1000) },
      { id: "f2", chantierId: "perte", montant: 0, lignes: lignes(1000) },
      { id: "f3", chantierId: "faible", montant: 0, lignes: lignes(1000) },
    ],
    depenses: [
      depense(100, { chantierId: "bon" }), depense(1200, { chantierId: "perte" }), depense(900, { chantierId: "faible" }),
    ],
  };

  it("place les pertes en premier, puis les marges faibles, puis le reste", () => {
    const { chantiers } = calculerRentabilite(entrees);
    expect(chantiers.map((c) => c.id)).toEqual(["perte", "faible", "vide", "bon"]);
  });

  it("totalise CA, coûts, marge et alertes", () => {
    const { totaux } = calculerRentabilite(entrees);
    expect(totaux).toMatchObject({ caNetHt: 3000, coutTotal: 2200, marge: 800, margePct: 26.7, nbEnPerte: 1, nbAvecAlerte: 2 });
  });

  it("sans chantier : totaux à zéro", () => {
    expect(calculerRentabilite(vide).totaux).toMatchObject({ caNetHt: 0, marge: 0, margePct: null, nbEnPerte: 0 });
  });
});
