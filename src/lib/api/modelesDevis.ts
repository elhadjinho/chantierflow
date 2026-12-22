import { optionalText } from "./context";
import { parseLignes, type Ligne } from "./documents";

export const MODELE_DEVIS_SELECT = "id, nom, description, lignes, created_at, updated_at";

export function toModeleDevis(row: {
  id: string;
  nom: string;
  description: string;
  lignes: Ligne[];
  created_at: string;
  updated_at: string;
}) {
  return {
    id: row.id,
    nom: row.nom,
    description: row.description ?? "",
    lignes: Array.isArray(row.lignes) ? row.lignes : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type ModeleDevisPayload = {
  nom?: string;
  description?: string;
  lignes?: Ligne[];
};

/**
 * Valide le corps de la requête.
 * - partial = false (création) : nom et lignes obligatoires.
 * - partial = true (modification) : seuls les champs fournis sont contrôlés.
 */
export function parseModeleDevisBody(
  body: Record<string, unknown>,
  partial: boolean,
): { data: ModeleDevisPayload } | { error: string } {
  const out: ModeleDevisPayload = {};

  if (!partial || body.nom !== undefined) {
    const nom = typeof body.nom === "string" ? body.nom.trim() : "";
    if (nom.length < 2 || nom.length > 150) {
      return { error: "Le nom du modèle doit contenir entre 2 et 150 caractères." };
    }
    out.nom = nom;
  }

  if (!partial || body.lignes !== undefined) {
    const parsed = parseLignes(body.lignes);
    if ("error" in parsed) return parsed;
    out.lignes = parsed.lignes;
  }

  const description = optionalText(body.description, 500);
  if (description !== undefined) out.description = description ?? "";

  return { data: out };
}
