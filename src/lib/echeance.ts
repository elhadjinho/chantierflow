import type { SupabaseClient } from "@supabase/supabase-js";

// La table `factures` n'a pas de colonne d'échéance : elle se calcule à partir de
// la date de la facture et du délai de paiement des réglages (30 jours par défaut).

const DELAI_PAR_DEFAUT = 30;

/** Date d'échéance (AAAA-MM-JJ) = date de la facture + délai en jours. */
export function dateEcheance(dateFacture: string, delaiJours: number): string {
  const d = new Date(`${dateFacture.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delaiJours);
  return d.toISOString().slice(0, 10);
}

/** Une facture impayée est en retard une fois son échéance strictement dépassée. */
export function estEnRetard(
  facture: { statut: string; date: string },
  delaiJours: number,
  aujourdhui: string,
): boolean {
  if (facture.statut !== "À payer" && facture.statut !== "En retard") return false;
  return dateEcheance(facture.date, delaiJours) < aujourdhui;
}

export async function chargerDelaiPaiement(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const { data } = await supabase
    .from("organization_settings")
    .select("delai_paiement")
    .eq("organization_id", organizationId)
    .maybeSingle();
  const delai = Number(data?.delai_paiement);
  return Number.isFinite(delai) && delai >= 0 ? delai : DELAI_PAR_DEFAUT;
}
