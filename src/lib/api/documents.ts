import { isUuid } from "./context";

export const STATUTS_DEVIS = ["Brouillon", "Envoyé", "Accepté", "Refusé"] as const;
// « Facturé » est posé par la conversion en facture, pas modifiable à la main.
export type StatutDevis = (typeof STATUTS_DEVIS)[number] | "Facturé";

export const STATUTS_FACTURE_MODIFIABLES = ["À payer", "En retard"] as const;
export const MODES_PAIEMENT = [
  "Virement",
  "Espèces",
  "Chèque",
  "Carte bancaire",
  "Autre",
] as const;

// Remplace l'ancien type Ligne (vers la ligne 18)
export const TAUX_TVA_VALIDES = [0, 5.5, 10, 20] as const;
export type TauxTVA = (typeof TAUX_TVA_VALIDES)[number];

export type Ligne = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
  tauxTVA: TauxTVA;  // ← nouveau
};

/** Valide et nettoie les lignes d'un devis. */
export function parseLignes(value: unknown): { lignes: Ligne[] } | { error: string } {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    return { error: "Un devis doit contenir entre 1 et 100 lignes." };
  }

  const lignes: Ligne[] = [];

  for (let i = 0; i < value.length; i++) {
    const brut = value[i];
    if (!brut || typeof brut !== "object") {
      return { error: `Ligne ${i + 1} invalide.` };
    }
    const l = brut as Record<string, unknown>;

    const designation =
      typeof l.designation === "string" ? l.designation.trim() : "";
    const quantite = Number(l.quantite);
    const prixUnitaire = Number(l.prixUnitaire);
    const tauxTVARaw = Number(l.tauxTVA ?? 20);

    if (designation.length < 1 || designation.length > 300) {
      return { error: `Ligne ${i + 1} : désignation obligatoire (300 caractères max).` };
    }
    if (!Number.isFinite(quantite) || quantite <= 0 || quantite > 1_000_000) {
      return { error: `Ligne ${i + 1} : quantité invalide.` };
    }
    if (!Number.isFinite(prixUnitaire) || prixUnitaire < 0 || prixUnitaire > 100_000_000) {
      return { error: `Ligne ${i + 1} : prix unitaire invalide.` };
    }
    if (!(TAUX_TVA_VALIDES as readonly number[]).includes(tauxTVARaw)) {
      return { error: `Ligne ${i + 1} : taux de TVA invalide (0, 5.5, 10 ou 20 %).` };
    }

    lignes.push({
      id: i + 1,
      designation,
      quantite,
      prixUnitaire,
      tauxTVA: tauxTVARaw as TauxTVA,
    });
  }

  return { lignes };
}

type ClientJoin =
  | { nom: string; entreprise: string | null }
  | { nom: string; entreprise: string | null }[]
  | null
  | undefined;

function nomClient(c: ClientJoin) {
  const client = Array.isArray(c) ? c[0] : c;
  return client ? client.entreprise || client.nom : "Client inconnu";
}

export const DEVIS_SELECT =
  "id, numero, client_id, chantier_id, chantier_nom, date, statut, lignes, clients(nom, entreprise)";

export function toDevis(row: {
  id: string;
  numero: string;
  client_id: string;
  chantier_id: string | null;
  chantier_nom: string;
  date: string;
  statut: string;
  lignes: Ligne[];
  clients?: ClientJoin;
}) {
  return {
    id: row.id,
    numero: row.numero,
    clientId: row.client_id,
    clientNom: nomClient(row.clients),
    chantierId: row.chantier_id ?? "",
    chantierNom: row.chantier_nom ?? "",
    date: row.date,
    statut: row.statut as StatutDevis,
    lignes: Array.isArray(row.lignes) ? row.lignes : [],
  };
}

export const FACTURE_SELECT =
  "id, numero, devis_id, devis_numero, client_id, client_nom, chantier_id, chantier_nom, date, montant, statut, lignes, signature_nom, signe_le";

export function toFacture(row: {
  id: string;
  numero: string;
  devis_id: string | null;
  devis_numero: string;
  client_id: string;
  client_nom: string;
  chantier_id: string | null;
  chantier_nom: string;
  date: string;
  montant: number | string;
  statut: string;
  lignes: Ligne[];
  signature_nom?: string | null;
  signe_le?: string | null;
}) {
  return {
    id: row.id,
    numero: row.numero,
    devisId: row.devis_id ?? "",
    devisNumero: row.devis_numero || "—",
    clientId: row.client_id,
    clientNom: row.client_nom,
    chantierId: row.chantier_id ?? "",
    chantierNom: row.chantier_nom ?? "",
    date: row.date,
    montant: Number(row.montant) || 0,
    statut: row.statut as "À payer" | "Payée" | "En retard",
    lignes: Array.isArray(row.lignes) ? row.lignes : [],
    signatureNom: row.signature_nom ?? null,
    signeLe: row.signe_le ?? null,
  };
}

export const PAIEMENT_SELECT =
  "id, facture_id, montant, date, mode, reference, factures(numero, client_nom)";

type FactureJoin =
  | { numero: string; client_nom: string }
  | { numero: string; client_nom: string }[]
  | null
  | undefined;

export function toPaiement(row: {
  id: string;
  facture_id: string;
  montant: number | string;
  date: string;
  mode: string;
  reference: string;
  factures?: FactureJoin;
}) {
  const f = Array.isArray(row.factures) ? row.factures[0] : row.factures;
  return {
    id: row.id,
    factureId: row.facture_id,
    factureNumero: f?.numero ?? "",
    clientNom: f?.client_nom ?? "Client inconnu",
    montant: Number(row.montant) || 0,
    date: row.date,
    mode: row.mode,
    reference: row.reference ?? "",
  };
}

export function messageRpc(error: { message?: string; code?: string }, defaut: string) {
  // Les fonctions SQL lèvent des messages métier lisibles (P0001).
  if (error.code === "P0001" && error.message) return error.message;
  return defaut;
}

export { isUuid };
