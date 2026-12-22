// Logique pure : décide si une relance de paiement doit être envoyée pour une
// facture donnée. Séparée de l'accès aux données (src/lib/api/relances.ts) pour
// rester facilement testable, sur le modèle de src/lib/echeance.ts.

import { dateEcheance, estEnRetard } from "./echeance";

export const COOLDOWN_JOURS_PAR_DEFAUT = 7;

export type FactureRelance = {
  statut: string;
  date: string;
  relanceEnvoyeeLe: string | null;
  clientEmail: string | null;
};

export type DecisionRelance =
  | { envoyer: true; nbJoursRetard: number }
  | { envoyer: false; raison: "pas_en_retard" | "pas_email" | "trop_recent" };

/**
 * Décide si une relance doit être envoyée aujourd'hui pour cette facture :
 * - la facture doit être en retard (échéance = date + délai de paiement dépassée) ;
 * - le client doit avoir une adresse e-mail ;
 * - la dernière relance (le cas échéant) doit dater d'au moins `cooldownJours`.
 */
export function decisionRelance(
  facture: FactureRelance,
  delaiPaiement: number,
  aujourdhui: string,
  cooldownJours: number = COOLDOWN_JOURS_PAR_DEFAUT,
): DecisionRelance {
  if (!estEnRetard({ statut: facture.statut, date: facture.date }, delaiPaiement, aujourdhui)) {
    return { envoyer: false, raison: "pas_en_retard" };
  }

  if (!facture.clientEmail) {
    return { envoyer: false, raison: "pas_email" };
  }

  if (facture.relanceEnvoyeeLe) {
    const joursDepuis =
      (new Date(`${aujourdhui}T00:00:00Z`).getTime() -
        new Date(`${facture.relanceEnvoyeeLe.slice(0, 10)}T00:00:00Z`).getTime()) /
      86_400_000;
    if (joursDepuis < cooldownJours) {
      return { envoyer: false, raison: "trop_recent" };
    }
  }

  const nbJoursRetard = Math.max(
    0,
    Math.floor(
      (new Date(`${aujourdhui}T00:00:00Z`).getTime() -
        new Date(`${dateEcheance(facture.date, delaiPaiement)}T00:00:00Z`).getTime()) /
        86_400_000,
    ),
  );

  return { envoyer: true, nbJoursRetard };
}
