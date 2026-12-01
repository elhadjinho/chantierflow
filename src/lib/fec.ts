// lib/fec.ts
// Génère un fichier FEC conforme au format défini par l'arrêté du 29/07/2013
// (art. L47 A du LPF). Les colonnes sont fixes et dans l'ordre réglementaire.

export type LigneFEC = {
  JournalCode: string;
  JournalLib: string;
  EcritureNum: string;
  EcritureDate: string;      // YYYYMMDD
  CompteNum: string;
  CompteLib: string;
  CompAuxNum: string;
  CompAuxLib: string;
  PieceRef: string;
  PieceDate: string;         // YYYYMMDD
  EcritureLib: string;
  Debit: string;             // virgule décimale
  Credit: string;
  EcritureLet: string;
  DateLet: string;
  ValidDate: string;         // YYYYMMDD
  Montantdevise: string;
  Idevise: string;
};

const COLONNES: (keyof LigneFEC)[] = [
  "JournalCode", "JournalLib", "EcritureNum", "EcritureDate",
  "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib",
  "PieceRef", "PieceDate", "EcritureLib",
  "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate",
  "Montantdevise", "Idevise",
];

function dateToFEC(iso: string): string {
  // "2026-03-15" ? "20260315"
  return iso.replace(/-/g, "").slice(0, 8);
}

function montant(valeur: number): string {
  return valeur.toFixed(2).replace(".", ",");
}

/** Arrondit un montant en euros au centime le plus proche et le renvoie en centimes entiers. */
function centimes(valeur: number): number {
  return Math.round(parseFloat((valeur * 100).toPrecision(12)));
}

function nettoyer(texte: string): string {
  // Pas de tabulation ni retour chariot dans les champs
  return texte.replace(/[\t\r\n|]/g, " ").trim();
}

// Comptes PCG simplifiés
const COMPTES_MODE: Record<string, string> = {
  "Virement":        "512000",
  "Espèces":         "530000",
  "Chèque":          "512000",
  "Carte bancaire":  "512000",
  "Autre":           "512000",
};

const LIBELLES_MODE: Record<string, string> = {
  "Virement":        "Banque",
  "Espèces":         "Caisse",
  "Chèque":          "Banque",
  "Carte bancaire":  "Banque",
  "Autre":           "Banque",
};

const COMPTES_CHARGE: Record<string, string> = {
  "Matériaux":          "601000",
  "Main-d'oeuvre":       "641000",
  "Transport":          "624000",
  "Location de matériel": "613000",
  "Sous-traitance":     "611000",
  "Autre":              "628000",
};

const LIBELLES_CHARGE: Record<string, string> = {
  "Matériaux":          "Achats matériaux",
  "Main-d'oeuvre":       "Charges de personnel",
  "Transport":          "Transport",
  "Location de matériel": "Locations",
  "Sous-traitance":     "Sous-traitance",
  "Autre":              "Autres charges",
};

type FactureFEC = {
  numero: string;
  clientNom: string;
  date: string;
  montant: number;
  lignes: { prixUnitaire: number; quantite: number; tauxTVA?: number }[];
};

type PaiementFEC = {
  id: string;
  factureNumero: string;
  clientNom: string;
  montant: number;
  date: string;
  mode: string;
  reference: string;
};

type DepenseFEC = {
  id: string;
  description: string;
  categorie: string;
  fournisseur: string;
  montant: number;
  date: string;
  reference: string;
};

export function genererFEC(params: {
  factures: FactureFEC[];
  paiements: PaiementFEC[];
  depenses: DepenseFEC[];
  annee: number;
  siren: string;
}): string {
  const { factures, paiements, depenses, annee, siren } = params;
  const lignes: LigneFEC[] = [];
  let seq = 1;

  function numEcriture() {
    return `${annee}${String(seq++).padStart(6, "0")}`;
  }

  function vide(): LigneFEC {
    return {
      JournalCode: "", JournalLib: "", EcritureNum: "", EcritureDate: "",
      CompteNum: "", CompteLib: "", CompAuxNum: "", CompAuxLib: "",
      PieceRef: "", PieceDate: "", EcritureLib: "",
      Debit: "0,00", Credit: "0,00",
      EcritureLet: "", DateLet: "", ValidDate: "",
      Montantdevise: "", Idevise: "",
    };
  }

  // ----------------------------------------------------------------
  // Journal VT ? Ventes (factures)
  // ----------------------------------------------------------------
  for (const f of factures) {
    const dateF = dateToFEC(f.date);
    const num = numEcriture();

    // Calcul HT et TVA par taux, en centimes entiers : une écriture FEC doit être
    // équilibrée au centime près, et son TTC doit égaler celui de la facture
    // (arrondi du total, comme factures.montant en base).
    const tvaExacteParTaux = new Map<number, number>();
    let htExact = 0;

    for (const l of f.lignes) {
      const ht = (l.prixUnitaire ?? 0) * (l.quantite ?? 0);
      const taux = l.tauxTVA ?? 20;
      htExact += ht;
      tvaExacteParTaux.set(taux, (tvaExacteParTaux.get(taux) ?? 0) + ht * taux / 100);
    }

    const tvaExacte = Array.from(tvaExacteParTaux.values()).reduce((s, v) => s + v, 0);
    const htCentimes = centimes(htExact);
    const ttcCentimes = centimes(htExact + tvaExacte);
    const tvaCentimes: [number, number][] = Array.from(tvaExacteParTaux.entries()).map(
      ([taux, v]) => [taux, centimes(v)],
    );

    // L'arrondi par taux peut s'écarter du total : l'écart va sur le taux le plus élevé en montant.
    const ecart = ttcCentimes - htCentimes - tvaCentimes.reduce((s, [, c]) => s + c, 0);
    if (ecart !== 0 && tvaCentimes.length > 0) {
      let iMax = 0;
      tvaCentimes.forEach(([, c], i) => { if (c > tvaCentimes[iMax][1]) iMax = i; });
      tvaCentimes[iMax][1] += ecart;
    }

    const totalHT = htCentimes / 100;
    const totalTTC = ttcCentimes / 100;
    const groupesTVA = new Map<number, number>(tvaCentimes.map(([t, c]) => [t, c / 100]));

    // Débit client 411000
    lignes.push({
      ...vide(),
      JournalCode: "VT", JournalLib: "Ventes",
      EcritureNum: num, EcritureDate: dateF,
      CompteNum: "411000", CompteLib: "Clients",
      CompAuxNum: nettoyer(f.clientNom).slice(0, 17),
      CompAuxLib: nettoyer(f.clientNom),
      PieceRef: nettoyer(f.numero), PieceDate: dateF,
      EcritureLib: nettoyer(`Facture ${f.numero} - ${f.clientNom}`),
      Debit: montant(totalTTC), Credit: "0,00",
      ValidDate: dateF,
    });

    // Crédit ventes 706000 (HT)
    lignes.push({
      ...vide(),
      JournalCode: "VT", JournalLib: "Ventes",
      EcritureNum: num, EcritureDate: dateF,
      CompteNum: "706000", CompteLib: "Prestations de services",
      PieceRef: nettoyer(f.numero), PieceDate: dateF,
      EcritureLib: nettoyer(`Facture ${f.numero} - ${f.clientNom}`),
      Debit: "0,00", Credit: montant(totalHT),
      ValidDate: dateF,
    });

    // Crédit TVA collectée par taux
    for (const [taux, montantTVA] of Array.from(groupesTVA.entries())) {
      if (montantTVA === 0) continue;
      const compTVA = taux === 20 ? "445710" : taux === 10 ? "445711" : taux === 5.5 ? "445712" : "445730";
      const libTVA = taux === 0 ? "TVA autoliq." : `TVA ${taux}%`;
      lignes.push({
        ...vide(),
        JournalCode: "VT", JournalLib: "Ventes",
        EcritureNum: num, EcritureDate: dateF,
        CompteNum: compTVA, CompteLib: libTVA,
        PieceRef: nettoyer(f.numero), PieceDate: dateF,
        EcritureLib: nettoyer(`TVA ${f.numero}`),
        Debit: "0,00", Credit: montant(montantTVA),
        ValidDate: dateF,
      });
    }
  }

  // ----------------------------------------------------------------
  // Journal BQ ? Encaissements (paiements)
  // ----------------------------------------------------------------
  for (const p of paiements) {
    const dateP = dateToFEC(p.date);
    const num = numEcriture();
    const compBanque = COMPTES_MODE[p.mode] ?? "512000";
    const libBanque = LIBELLES_MODE[p.mode] ?? "Banque";

    // Débit banque/caisse
    lignes.push({
      ...vide(),
      JournalCode: "BQ", JournalLib: "Banque",
      EcritureNum: num, EcritureDate: dateP,
      CompteNum: compBanque, CompteLib: libBanque,
      PieceRef: nettoyer(p.reference || p.factureNumero), PieceDate: dateP,
      EcritureLib: nettoyer(`Encaissement ${p.factureNumero} - ${p.clientNom}`),
      Debit: montant(p.montant), Credit: "0,00",
      ValidDate: dateP,
    });

    // Crédit client 411000
    lignes.push({
      ...vide(),
      JournalCode: "BQ", JournalLib: "Banque",
      EcritureNum: num, EcritureDate: dateP,
      CompteNum: "411000", CompteLib: "Clients",
      CompAuxNum: nettoyer(p.clientNom).slice(0, 17),
      CompAuxLib: nettoyer(p.clientNom),
      PieceRef: nettoyer(p.reference || p.factureNumero), PieceDate: dateP,
      EcritureLib: nettoyer(`Encaissement ${p.factureNumero}`),
      Debit: "0,00", Credit: montant(p.montant),
      EcritureLet: nettoyer(p.factureNumero).slice(0, 3),
      ValidDate: dateP,
    });
  }

  // ----------------------------------------------------------------
  // Journal AC ? Achats (dépenses)
  // ----------------------------------------------------------------
  for (const d of depenses) {
    const dateD = dateToFEC(d.date);
    const num = numEcriture();
    const compCharge = COMPTES_CHARGE[d.categorie] ?? "628000";
    const libCharge = LIBELLES_CHARGE[d.categorie] ?? "Autres charges";

    // Débit charge
    lignes.push({
      ...vide(),
      JournalCode: "AC", JournalLib: "Achats",
      EcritureNum: num, EcritureDate: dateD,
      CompteNum: compCharge, CompteLib: libCharge,
      CompAuxNum: nettoyer(d.fournisseur || "Divers").slice(0, 17),
      CompAuxLib: nettoyer(d.fournisseur || "Divers"),
      PieceRef: nettoyer(d.reference || d.id.slice(0, 8)), PieceDate: dateD,
      EcritureLib: nettoyer(d.description),
      Debit: montant(d.montant), Credit: "0,00",
      ValidDate: dateD,
    });

    // Crédit fournisseur 401000
    lignes.push({
      ...vide(),
      JournalCode: "AC", JournalLib: "Achats",
      EcritureNum: num, EcritureDate: dateD,
      CompteNum: "401000", CompteLib: "Fournisseurs",
      CompAuxNum: nettoyer(d.fournisseur || "Divers").slice(0, 17),
      CompAuxLib: nettoyer(d.fournisseur || "Divers"),
      PieceRef: nettoyer(d.reference || d.id.slice(0, 8)), PieceDate: dateD,
      EcritureLib: nettoyer(d.description),
      Debit: "0,00", Credit: montant(d.montant),
      ValidDate: dateD,
    });
  }

  // ----------------------------------------------------------------
  // Construction du CSV avec tabulation comme séparateur (norme FEC)
  // ----------------------------------------------------------------
  const entete = COLONNES.join("\t");
  const rows = lignes.map((l) =>
    COLONNES.map((col) => l[col] ?? "").join("\t")
  );

  // Encodage Windows-1252 simulé : on retourne UTF-8 avec BOM
  // L'expert-comptable doit importer en UTF-8 si son logiciel le supporte,
  // sinon convertir avec Notepad++ ou iconv.
  return "\uFEFF" + [entete, ...rows].join("\r\n");
}

export function nomFichierFEC(siren: string, annee: number): string {
  // Format réglementaire : SIRENFECyyyymmdd.txt
  const aujourd_hui = new Date();
  const date = `${annee}1231`; // clôture au 31/12
  return `${siren}FEC${date}.txt`;
}