import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import {
  DEVIS_SELECT,
  STATUTS_DEVIS,
  messageRpc,
  toDevis,
} from "../../../../lib/api/documents";

type RouteContext = { params: Promise<{ id: string }> };

// Change le statut. Accepter un devis crée aussi la facture (côté base).
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const statut = body.statut;
  if (
    typeof statut !== "string" ||
    !(STATUTS_DEVIS as readonly string[]).includes(statut)
  ) {
    return jsonError("Statut invalide.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  // Vérifie d'abord que le devis appartient bien à cette entreprise.
  const { data: existant } = await ctx.supabase
    .from("devis")
    .select("id")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!existant) return jsonError("Devis introuvable.", 404);

  const { error } = await ctx.supabase.rpc("changer_statut_devis", {
    p_devis_id: id,
    p_statut: statut,
  });

  if (error) {
    console.error("Erreur changement statut devis :", error.code, error.message);
    return jsonError(messageRpc(error, "Impossible de modifier le statut."), 400);
  }

  const { data, error: lectureError } = await ctx.supabase
    .from("devis")
    .select(DEVIS_SELECT)
    .eq("id", id)
    .single();

  if (lectureError) return jsonError("Statut modifié, rechargez la page.", 500);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ devis: toDevis(data as any) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un devis.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("devis")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression devis :", error.code);
    return jsonError("Impossible de supprimer ce devis.", 400);
  }
  if (!data) return jsonError("Devis introuvable.", 404);

  return NextResponse.json({ success: true });
}
