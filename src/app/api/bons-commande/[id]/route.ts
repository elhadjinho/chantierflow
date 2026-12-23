import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import {
  BON_COMMANDE_SELECT,
  parseBonCommandeBody,
  toBonCommande,
} from "../../../../lib/api/bonsCommande";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseBonCommandeBody(body, true);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  // Le chantier est résolu séparément plus bas (pour recalculer chantier_nom).
  const update: Record<string, unknown> = { ...parsed.data };
  delete update.chantier_id;

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (body.chantierId !== undefined) {
    if (body.chantierId === "" || body.chantierId === null) {
      update.chantier_id = null;
      update.chantier_nom = "";
    } else if (isUuid(body.chantierId)) {
      const { data: chantier } = await ctx.supabase
        .from("chantiers")
        .select("id, nom")
        .eq("id", body.chantierId)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle();

      if (!chantier) return jsonError("Ce chantier n'existe pas.", 400);
      update.chantier_id = chantier.id;
      update.chantier_nom = chantier.nom;
    } else {
      return jsonError("Identifiant de chantier invalide.", 400);
    }
  }

  if (Object.keys(update).length === 0) {
    return jsonError("Aucune modification fournie.", 400);
  }

  const { data, error } = await ctx.supabase
    .from("bons_commande")
    .update(update)
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select(BON_COMMANDE_SELECT)
    .maybeSingle();

  if (error) {
    console.error("Erreur modification bon de commande :", error.code);
    return jsonError("Impossible de modifier ce bon de commande.", 400);
  }
  if (!data) return jsonError("Bon de commande introuvable.", 404);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ bonCommande: toBonCommande(data as any) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un bon de commande.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("bons_commande")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression bon de commande :", error.code);
    return jsonError("Impossible de supprimer ce bon de commande.", 400);
  }
  if (!data) return jsonError("Bon de commande introuvable.", 404);

  return NextResponse.json({ success: true });
}
