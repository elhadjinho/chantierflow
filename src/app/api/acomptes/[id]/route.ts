import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
} from "../../../../lib/api/context";

type RouteContext = { params: Promise<{ id: string }> };

/** Supprime un acompte qui n'a pas été encaissé. */
export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Seul un propriétaire, un administrateur ou un gestionnaire peut supprimer un acompte.", 403);
  }

  const { data: acompte } = await ctx.supabase
    .from("acomptes")
    .select("id, statut")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!acompte) return jsonError("Acompte introuvable.", 404);
  if (acompte.statut === "Payé") {
    return jsonError("Cet acompte est déjà encaissé : il ne peut pas être supprimé.", 409);
  }

  const { data, error } = await ctx.supabase
    .from("acomptes")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression acompte :", error.code);
    return jsonError("Impossible de supprimer cet acompte.", 400);
  }
  if (!data) return jsonError("Acompte introuvable.", 404);

  return NextResponse.json({ success: true });
}
