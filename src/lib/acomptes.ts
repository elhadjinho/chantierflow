// Règles des acomptes et situations de travaux (fonctions pures, testables).
// Elles servent à l'écran (aperçu en direct) ET à la route API (calcul qui fait foi).

import { dateEcheance } from "./echeance";

export const TAUX_TVA = [0, 5.5, 10, 20] as const;
export const TYPES_ACOMPTE = ["Acompte", "Situation"] as const;
export type TypeAcompte = (typeof TYPES_ACOMPTE)[number];
export type StatutAcompte = "À payer" | "En retard" | "Payé";

/** Arrondi au centime le plus proche (sans les pièges des flottants : 1,005 → 1,01). */
export const arrondi = (valeur: number) =>
  Math.round(parseFloat((valeur * 100).toPrecision(12))) / 100;

/** Taux de TVA qui pèse le plus dans les lignes d'une facture (20 % par défaut). */
export function tauxTvaDominant(lignes: unknown): number {
  const bases = new Map<number, number>();
  for (const l of Array.isArray(lignes) ? lignes : []) {
    const ligne = (l ?? {}) as { quantite?: unknown; prixUnitaire?: unknown; tauxTVA?: unknown };
    const ht = (Number(ligne.quantite) || 0) * (Number(ligne.prixUnitaire) || 0);
    const taux = Number(ligne.tauxTVA ?? 20);
    bases.set(taux, (bases.get(taux) ?? 0) + ht);
  }
  let meilleur = 20;
  let max = -1;
  for (const [taux, base] of bases) {
    if (base > max) { max = base; meilleur = taux; }
  }
  return (TAUX_TVA as readonly number[]).includes(meilleur) ? meilleur : 20;
}

export type CalculAcompte =
  | { montantHt: number; montantTva: number; montantTtc: number; pourcentage: number | null }
  | { erreur: string };

/**
 * Calcule un acompte à partir soit d'un pourcentage de la facture (TTC), soit d'un
 * montant HT. Le TTC renvoyé est celui que recalcule la base (HT × (1 + TVA)).
 */
export function calculerAcompte(p: {
  montantFacture: number;
  tauxTva: number;
  pourcentage?: number | null;
  montantHt?: number | null;
}): CalculAcompte {
  if (!(TAUX_TVA as readonly number[]).includes(p.tauxTva)) {
    return { erreur: "Taux de TVA invalide (0, 5,5, 10 ou 20 %)." };
  }
  if (!Number.isFinite(p.montantFacture) || p.montantFacture <= 0) {
    return { erreur: "Le montant de la facture est invalide." };
  }
  const coeff = 1 + p.tauxTva / 100;

  if (p.pourcentage !== null && p.pourcentage !== undefined) {
    if (!Number.isFinite(p.pourcentage) || p.pourcentage <= 0 || p.pourcentage > 100) {
      return { erreur: "Le pourcentage doit être compris entre 0 et 100." };
    }
    const cible = arrondi((p.montantFacture * p.pourcentage) / 100);
    const montantHt = arrondi(cible / coeff);
    const montantTtc = arrondi(montantHt * coeff);
    if (montantTtc <= 0) return { erreur: "Le montant de l'acompte est trop faible." };
    return { montantHt, montantTva: arrondi(montantTtc - montantHt), montantTtc, pourcentage: p.pourcentage };
  }

  const ht = Number(p.montantHt);
  if (!Number.isFinite(ht) || ht <= 0) {
    return { erreur: "Indiquez un pourcentage ou un montant HT supérieur à zéro." };
  }
  const montantHt = arrondi(ht);
  const montantTtc = arrondi(montantHt * coeff);
  if (montantTtc <= 0) return { erreur: "Le montant de l'acompte est trop faible." };
  const pourcentage = Math.min(100, arrondi((montantTtc / p.montantFacture) * 100));
  return { montantHt, montantTva: arrondi(montantTtc - montantHt), montantTtc, pourcentage };
}

/** Ce qu'il reste à demander sur une facture une fois les acomptes déjà émis déduits. */
export function resteADemander(montantFacture: number, dejaDemande: number): number {
  return Math.max(0, arrondi(montantFacture - dejaDemande));
}

/** Statut affiché : un acompte impayé dont l'échéance est dépassée est « En retard ». */
export function statutAffiche(
  acompte: { statut: string; date: string },
  delaiJours: number,
  aujourdhui: string,
): StatutAcompte {
  if (acompte.statut === "Payé") return "Payé";
  return dateEcheance(acompte.date, delaiJours) < aujourdhui ? "En retard" : "À payer";
}

/** Libellé proposé quand l'utilisateur n'en saisit pas. */
export function libelleParDefaut(
  type: TypeAcompte,
  pourcentage: number | null,
  numeroSituation: number,
): string {
  const pct = pourcentage === null ? "" : ` de ${String(pourcentage).replace(".", ",")} %`;
  return type === "Situation"
    ? `Situation de travaux n°${numeroSituation}${pourcentage === null ? "" : ` — ${String(pourcentage).replace(".", ",")} % de la facture`}`
    : `Acompte${pct}`;
}
