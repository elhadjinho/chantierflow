import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import {
  FACTURE_SELECT,
  STATUTS_FACTURE_MODIFIABLES,
  toFacture,
} from "../../../../lib/api/documents";

type RouteContext = { params: Promise<{ id: string }> };

// Seul le statut « À payer » / « En retard » est modifiable à la main.
// « Payée » est posé automatiquement quand le solde est réglé.
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const statut = body.statut;
  if (
    typeof statut !== "string" ||
    !(STATUTS_FACTURE_MODIFIABLES as readonly string[]).includes(statut)
  ) {
    return jsonError("Statut invalide.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "collaborator") {
    return jsonError("Votre rôle ne permet pas de modifier une facture.", 403);
  }

  // Une facture déjà soldée ne repasse pas « En retard ».
  const { data: actuelle } = await ctx.supabase
    .from("factures")
    .select("id, statut")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!actuelle) return jsonError("Facture introuvable.", 404);
  if (actuelle.statut === "Payée") {
    return jsonError("Cette facture est déjà réglée.", 409);
  }

  const { data, error } = await ctx.supabase
    .from("factures")
    .update({ statut })
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select(FACTURE_SELECT)
    .maybeSingle();

  if (error) {
    console.error("Erreur modification facture :", error.code);
    return jsonError("Impossible de modifier cette facture.", 400);
  }
  if (!data) return jsonError("Facture introuvable.", 404);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ facture: toFacture(data as any) });
}
