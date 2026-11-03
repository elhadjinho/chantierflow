import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../../lib/api/context";
import { MATERIAU_SELECT, parseMateriauBody, toMateriau } from "../../../../../lib/api/stocks";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseMateriauBody(body, true);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  if (Object.keys(parsed.data).length === 0) {
    return jsonError("Aucune modification fournie.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("materiaux")
    .update(parsed.data)
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select(MATERIAU_SELECT)
    .maybeSingle();

  if (error) {
    console.error("Erreur modification matériau :", error.code);
    if (error.code === "23505") return jsonError("Cette référence existe déjà.", 409);
    return jsonError("Impossible de modifier ce matériau.", 400);
  }
  if (!data) return jsonError("Matériau introuvable.", 404);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ materiau: toMateriau(data as any) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un matériau.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("materiaux")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression matériau :", error.code);
    return jsonError("Impossible de supprimer ce matériau.", 400);
  }
  if (!data) return jsonError("Matériau introuvable.", 404);

  return NextResponse.json({ success: true });
}
