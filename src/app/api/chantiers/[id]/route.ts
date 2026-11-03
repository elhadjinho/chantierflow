import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import {
  CHANTIER_SELECT,
  parseChantierBody,
  toChantier,
} from "../../../../lib/api/chantiers";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseChantierBody(body, true);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  if (Object.keys(parsed.data).length === 0) {
    return jsonError("Aucune modification fournie.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de modifier un chantier.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("chantiers")
    .update(parsed.data)
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select(CHANTIER_SELECT)
    .maybeSingle();

  if (error) {
    console.error("Erreur modification chantier :", error.code);
    if (error.code === "23503") {
      return jsonError("Ce client n'existe pas dans votre entreprise.", 400);
    }
    if (error.code === "23514") {
      return jsonError("Valeurs incohérentes (dates, statut ou avancement).", 400);
    }
    return jsonError("Impossible de modifier ce chantier.", 400);
  }
  if (!data) return jsonError("Chantier introuvable.", 404);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ chantier: toChantier(data as any) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un chantier.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("chantiers")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression chantier :", error.code);
    if (error.code === "23503") {
      return jsonError(
        "Ce chantier a des dépenses enregistrées. Supprimez-les d'abord.",
        409,
      );
    }
    return jsonError("Impossible de supprimer ce chantier.", 400);
  }
  if (!data) return jsonError("Chantier introuvable.", 404);

  return NextResponse.json({ success: true });
}
