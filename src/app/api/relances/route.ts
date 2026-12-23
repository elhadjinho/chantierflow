// Relances manuelles, groupées, de toutes les factures en retard de
// l'organisation courante. Complète le bouton de relance facture par facture
// (/api/email/relance) et partage sa logique avec la route cron
// (/api/cron/relances) qui fait la même chose automatiquement, pour toutes
// les organisations qui l'ont activé.

import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
import { envoyerRelancesOrganisation } from "../../../lib/api/relances";

export async function POST() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  // Seul owner/admin peut déclencher des relances groupées.
  if (!["owner", "admin"].includes(ctx.role)) {
    return jsonError("Accès refusé.", 403);
  }

  const resultat = await envoyerRelancesOrganisation(ctx.supabase, ctx.organizationId);

  return NextResponse.json(resultat);
}
