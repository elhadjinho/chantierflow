import { isUuid, optionalText } from "./context";

export const CATEGORIES_DEPENSE = [
  "Matériaux",
  "Main-d’œuvre",
  "Transport",
  "Location de matériel",
  "Sous-traitance",
  "Autre",
] as const;

/**
 * Ramène une catégorie à sa forme enregistrée en base : « Main-d’œuvre »
 * (apostrophe typographique et œ, comme dans la contrainte CHECK de la table
 * `depenses` et dans l'interface). Les graphies ASCII sont acceptées et converties.
 * Retourne null si la catégorie est inconnue.
 */
export function normaliserCategorieDepense(valeur: unknown): (typeof CATEGORIES_DEPENSE)[number] | null {
  if (typeof valeur !== "string") return null;
  const propre = valeur.trim();
  if (/^Main-d['’](oe|œ)uvre$/.test(propre)) return "Main-d’œuvre";
  return (CATEGORIES_DEPENSE as readonly string[]).includes(propre)
    ? (propre as (typeof CATEGORIES_DEPENSE)[number])
    : null;
}

export const TAUX_TVA_AUTORISES = [0, 5.5, 10, 20] as const;

// Pas de jointure ici : on récupère les noms de chantiers séparément
// pour éviter les ambiguïtés possibles entre les relations SQL.
export const DEPENSE_SELECT =
  "id, organization_id, chantier_id, description, categorie, fournisseur, montant, montant_ht, taux_tva, montant_tva, montant_ttc, date, reference";

type DepenseRow = {
  id: string;
  organization_id: string;
  chantier_id: string;
  description: string;
  categorie: string;
  fournisseur: string | null;
  montant: number | string;
  montant_ht: number | string | null;
  taux_tva: number | string;
  montant_tva: number | string | null;
  montant_ttc: number | string | null;
  date: string;
  reference: string | null;
};

export function toDepense(row: DepenseRow, chantierNom = "Chantier inconnu") {
  return {
    id: row.id,
    chantierId: row.chantier_id,
    chantierNom,
    description: row.description,
    categorie: row.categorie,
    fournisseur: row.fournisseur ?? "",
    // montant reste le TTC pour préserver les anciens calculs.
    montant: Number(row.montant_ttc ?? row.montant) || 0,
    montantHt: Number(row.montant_ht) || 0,
    tauxTva: Number(row.taux_tva) || 0,
    montantTva: Number(row.montant_tva) || 0,
    montantTtc: Number(row.montant_ttc ?? row.montant) || 0,
    date: row.date,
    reference: row.reference ?? "",
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type DepensePayload = {
  chantier_id: string;
  description: string;
  categorie: string;
  fournisseur: string;
  montant: number;
  montant_ht: number;
  taux_tva: number;
  montant_tva: number;
  montant_ttc: number;
  date: string;
  reference: string;
};

type ParseResult =
  | { data: DepensePayload }
  | { error: string };

export function parseDepenseBody(
  body: Record<string, unknown>,
  partial: boolean,
): ParseResult {
  // Cette route crée une dépense complète. Le mode partial est conservé
  // pour compatibilité avec les éventuelles routes de modification.
  if (partial) {
    return { error: "La modification partielle n'est pas prise en charge ici." };
  }

  if (!isUuid(body.chantierId)) {
    return { error: "Sélectionne un chantier valide." };
  }

  const description =
    typeof body.description === "string" ? body.description.trim() : "";

  if (description.length < 1 || description.length > 500) {
    return {
      error: "La description est obligatoire (500 caractères maximum).",
    };
  }

  const montantBrut = body.montantHt ?? body.montant_ht ?? body.montant;
  const montantHt =
    typeof montantBrut === "number"
      ? montantBrut
      : Number(String(montantBrut ?? "").replace(",", "."));

  if (
    !Number.isFinite(montantHt) ||
    montantHt <= 0 ||
    montantHt > 100_000_000
  ) {
    return { error: "Le montant HT doit être un nombre supérieur à zéro." };
  }

  const tauxBrut = body.tauxTva ?? body.taux_tva ?? 20;
  const tauxTva =
    typeof tauxBrut === "number"
      ? tauxBrut
      : Number(String(tauxBrut).replace(",", "."));

  if (
    !TAUX_TVA_AUTORISES.includes(
      tauxTva as (typeof TAUX_TVA_AUTORISES)[number],
    )
  ) {
    return { error: "Le taux de TVA doit être 0, 5,5, 10 ou 20 %." };
  }

  const montantHtArrondi = Math.round(montantHt * 100) / 100;
  const montantTva = Math.round(montantHtArrondi * tauxTva) / 100;
  const montantTtc = Math.round((montantHtArrondi + montantTva) * 100) / 100;

  const date = body.date;
  if (typeof date !== "string" || !DATE_RE.test(date)) {
    return { error: "La date de la dépense est obligatoire." };
  }

  const categorie = normaliserCategorieDepense(
    body.categorie === undefined ? "Autre" : body.categorie,
  );

  if (categorie === null) {
    return { error: "Catégorie invalide." };
  }

  const fournisseur = optionalText(body.fournisseur, 200);
  const reference = optionalText(body.reference, 200);

  return {
    data: {
      chantier_id: body.chantierId,
      description,
      categorie,
      fournisseur: fournisseur ?? "",
      montant: montantTtc,
      montant_ht: montantHtArrondi,
      taux_tva: tauxTva,
      montant_tva: montantTva,
      montant_ttc: montantTtc,
      date,
      reference: reference ?? "",
    },
  };
}