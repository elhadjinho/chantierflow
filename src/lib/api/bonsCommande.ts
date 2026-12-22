import { isUuid, optionalText } from "./context";

export const STATUTS_BON_COMMANDE = [
  "Brouillon",
  "Envoyé",
  "Confirmé",
  "Reçu",
  "Annulé",
] as const;
export type StatutBonCommande = (typeof STATUTS_BON_COMMANDE)[number];

export type LigneCommande = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
};

/** Valide et nettoie les lignes d'un bon de commande (pas de TVA : ce n'est pas un document de facturation). */
export function parseLignesCommande(
  value: unknown,
): { lignes: LigneCommande[] } | { error: string } {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    return { error: "Un bon de commande doit contenir entre 1 et 100 lignes." };
  }

  const lignes: LigneCommande[] = [];

  for (let i = 0; i < value.length; i++) {
    const brut = value[i];
    if (!brut || typeof brut !== "object") {
      return { error: `Ligne ${i + 1} invalide.` };
    }
    const l = brut as Record<string, unknown>;

    const designation = typeof l.designation === "string" ? l.designation.trim() : "";
    const quantite = Number(l.quantite);
    const prixUnitaire = Number(l.prixUnitaire);

    if (designation.length < 1 || designation.length > 300) {
      return { error: `Ligne ${i + 1} : désignation obligatoire (300 caractères max).` };
    }
    if (!Number.isFinite(quantite) || quantite <= 0 || quantite > 1_000_000) {
      return { error: `Ligne ${i + 1} : quantité invalide.` };
    }
    if (!Number.isFinite(prixUnitaire) || prixUnitaire < 0 || prixUnitaire > 100_000_000) {
      return { error: `Ligne ${i + 1} : prix unitaire invalide.` };
    }

    lignes.push({ id: i + 1, designation, quantite, prixUnitaire });
  }

  return { lignes };
}

export function totalCommande(lignes: LigneCommande[]) {
  return lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0);
}

export const BON_COMMANDE_SELECT =
  "id, numero, fournisseur, chantier_id, chantier_nom, date, date_livraison_prevue, statut, lignes, notes, created_at";

export function toBonCommande(row: {
  id: string;
  numero: string;
  fournisseur: string;
  chantier_id: string | null;
  chantier_nom: string;
  date: string;
  date_livraison_prevue: string | null;
  statut: string;
  lignes: LigneCommande[];
  notes: string;
  created_at: string;
}) {
  return {
    id: row.id,
    numero: row.numero,
    fournisseur: row.fournisseur,
    chantierId: row.chantier_id ?? "",
    chantierNom: row.chantier_nom ?? "",
    date: row.date,
    dateLivraisonPrevue: row.date_livraison_prevue ?? "",
    statut: row.statut as StatutBonCommande,
    lignes: Array.isArray(row.lignes) ? row.lignes : [],
    notes: row.notes ?? "",
    createdAt: row.created_at,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string) {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export type BonCommandePayload = {
  fournisseur?: string;
  chantier_id?: string | null;
  date?: string;
  date_livraison_prevue?: string | null;
  statut?: StatutBonCommande;
  lignes?: LigneCommande[];
  notes?: string;
};

/**
 * Valide le corps de la requête.
 * - partial = false (création) : fournisseur et lignes obligatoires.
 * - partial = true (modification) : seuls les champs fournis sont contrôlés.
 */
export function parseBonCommandeBody(
  body: Record<string, unknown>,
  partial: boolean,
): { data: BonCommandePayload } | { error: string } {
  const out: BonCommandePayload = {};

  if (!partial || body.fournisseur !== undefined) {
    const fournisseur = typeof body.fournisseur === "string" ? body.fournisseur.trim() : "";
    if (fournisseur.length < 1 || fournisseur.length > 200) {
      return { error: "Le nom du fournisseur est obligatoire (200 caractères max)." };
    }
    out.fournisseur = fournisseur;
  }

  if (!partial || body.lignes !== undefined) {
    const parsed = parseLignesCommande(body.lignes);
    if ("error" in parsed) return parsed;
    out.lignes = parsed.lignes;
  }

  if (body.chantierId !== undefined) {
    if (body.chantierId === null || body.chantierId === "") {
      out.chantier_id = null;
    } else if (isUuid(body.chantierId)) {
      out.chantier_id = body.chantierId;
    } else {
      return { error: "Chantier invalide." };
    }
  }

  if (body.statut !== undefined) {
    if (
      typeof body.statut !== "string" ||
      !(STATUTS_BON_COMMANDE as readonly string[]).includes(body.statut)
    ) {
      return { error: "Statut invalide." };
    }
    out.statut = body.statut as StatutBonCommande;
  }

  for (const [key, col] of [
    ["date", "date"],
    ["dateLivraisonPrevue", "date_livraison_prevue"],
  ] as const) {
    const v = body[key];
    if (v === undefined) continue;
    if (v === null || v === "") {
      if (col === "date") return { error: "La date du bon de commande est obligatoire." };
      out[col] = null;
    } else if (typeof v === "string" && validDate(v)) {
      out[col] = v;
    } else {
      return { error: "Date invalide (format attendu : AAAA-MM-JJ)." };
    }
  }

  if (out.date && out.date_livraison_prevue && out.date_livraison_prevue < out.date) {
    return { error: "La date de livraison prévue doit être postérieure à la date du bon de commande." };
  }

  const notes = optionalText(body.notes, 2000);
  if (notes !== undefined) out.notes = notes ?? "";

  return { data: out };
}
