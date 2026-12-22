import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import {
  MODELE_DEVIS_SELECT,
  parseModeleDevisBody,
  toModeleDevis,
} from "../../../../lib/api/modelesDevis";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseModeleDevisBody(body, true);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  if (Object.keys(parsed.data).length === 0) {
    return jsonError("Aucune modification fournie.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("modeles_devis")
    .update(parsed.data)
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select(MODELE_DEVIS_SELECT)
    .maybeSingle();

  if (error) {
    console.error("Erreur modification modèle de devis :", error.code);
    if (error.code === "23505") return jsonError("Un modèle porte déjà ce nom.", 409);
    return jsonError("Impossible de modifier ce modèle de devis.", 400);
  }
  if (!data) return jsonError("Modèle de devis introuvable.", 404);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ modele: toModeleDevis(data as any) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un modèle de devis.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("modeles_devis")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression modèle de devis :", error.code);
    return jsonError("Impossible de supprimer ce modèle de devis.", 400);
  }
  if (!data) return jsonError("Modèle de devis introuvable.", 404);

  return NextResponse.json({ success: true });
}
