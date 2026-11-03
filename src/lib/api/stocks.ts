import { optionalText } from "./context";

export const CATEGORIES_MATERIAU = [
  "Matériaux",
  "Électricité",
  "Plomberie",
  "Peinture",
  "Outillage",
  "Équipement",
  "Autre",
] as const;

export const UNITES = ["unité", "kg", "tonne", "m", "m²", "m³", "litre", "sac"] as const;
export const TYPES_MOUVEMENT = ["Entrée", "Sortie", "Ajustement"] as const;

export const MATERIAU_SELECT =
  "id, reference, nom, categorie, unite, fournisseur, prix_unitaire, stock_actuel, seuil_alerte, created_at";

export function toMateriau(row: {
  id: string;
  reference: string;
  nom: string;
  categorie: string;
  unite: string;
  fournisseur: string;
  prix_unitaire: number | string;
  stock_actuel: number | string;
  seuil_alerte: number | string;
  created_at: string;
}) {
  return {
    id: row.id,
    reference: row.reference,
    nom: row.nom,
    categorie: row.categorie,
    unite: row.unite,
    fournisseur: row.fournisseur ?? "",
    prixUnitaire: Number(row.prix_unitaire) || 0,
    stockActuel: Number(row.stock_actuel) || 0,
    seuilAlerte: Number(row.seuil_alerte) || 0,
    createdAt: String(row.created_at).slice(0, 10),
  };
}

export const MOUVEMENT_SELECT =
  "id, materiau_id, materiau_nom, type, quantite, date, chantier_id, chantier_nom, reference, notes";

export function toMouvement(row: {
  id: string;
  materiau_id: string | null;
  materiau_nom: string;
  type: string;
  quantite: number | string;
  date: string;
  chantier_id: string | null;
  chantier_nom: string;
  reference: string;
  notes: string;
}) {
  return {
    id: row.id,
    materiauId: row.materiau_id ?? "",
    materiauNom: row.materiau_nom,
    type: row.type,
    quantite: Number(row.quantite) || 0,
    date: row.date,
    chantierId: row.chantier_id ?? "",
    chantierNom: row.chantier_nom ?? "",
    reference: row.reference ?? "",
    notes: row.notes ?? "",
  };
}

export type MateriauPayload = {
  reference?: string;
  nom?: string;
  categorie?: string;
  unite?: string;
  fournisseur?: string;
  prix_unitaire?: number;
  stock_actuel?: number;
  seuil_alerte?: number;
};

function nombrePositif(valeur: unknown, max: number): number | null {
  if (valeur === "" || valeur === null || valeur === undefined) return null;
  const n = Number(valeur);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
}

export function parseMateriauBody(
  body: Record<string, unknown>,
  partial: boolean,
): { data: MateriauPayload } | { error: string } {
  const out: MateriauPayload = {};

  if (!partial || body.reference !== undefined) {
    const r = typeof body.reference === "string" ? body.reference.trim() : "";
    if (r.length < 1 || r.length > 80) return { error: "La référence est obligatoire." };
    out.reference = r;
  }
  if (!partial || body.nom !== undefined) {
    const n = typeof body.nom === "string" ? body.nom.trim() : "";
    if (n.length < 1 || n.length > 200) return { error: "Le nom est obligatoire." };
    out.nom = n;
  }
  if (body.categorie !== undefined) {
    if (
      typeof body.categorie !== "string" ||
      !(CATEGORIES_MATERIAU as readonly string[]).includes(body.categorie)
    ) {
      return { error: "Catégorie invalide." };
    }
    out.categorie = body.categorie;
  }
  if (body.unite !== undefined) {
    if (typeof body.unite !== "string" || !(UNITES as readonly string[]).includes(body.unite)) {
      return { error: "Unité invalide." };
    }
    out.unite = body.unite;
  }

  for (const [cle, col, label] of [
    ["prixUnitaire", "prix_unitaire", "prix"],
    ["stockActuel", "stock_actuel", "stock"],
    ["seuilAlerte", "seuil_alerte", "seuil d'alerte"],
  ] as const) {
    if (!partial || body[cle] !== undefined) {
      const n = nombrePositif(body[cle], 1_000_000_000);
      if (n === null) return { error: `Vérifie le ${label} (nombre positif ou nul).` };
      out[col] = n;
    }
  }

  const fournisseur = optionalText(body.fournisseur, 200);
  if (fournisseur !== undefined) out.fournisseur = fournisseur ?? "";

  return { data: out };
}
