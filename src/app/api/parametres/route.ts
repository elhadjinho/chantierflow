import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import { fromRow, parseParametres } from "../../../lib/api/parametres";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("organization_settings")
    .select("*")
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (error) {
    console.error("Erreur lecture paramètres :", error.code);
    return jsonError("Impossible de charger les paramètres.", 500);
  }

  const parametres = fromRow(data);

  // Première visite : on préremplit le nom avec celui de l'entreprise.
  if (!data) {
    const { data: org } = await ctx.supabase
      .from("organizations")
      .select("name")
      .eq("id", ctx.organizationId)
      .maybeSingle();
    if (org?.name) parametres.nom = org.name as string;
  }

  return NextResponse.json({
    parametres,
    peutModifier: ["owner", "admin"].includes(ctx.role),
  });
}

export async function PUT(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseParametres(body);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin"].includes(ctx.role)) {
    return jsonError("Seul un propriétaire ou un administrateur peut modifier les paramètres.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("organization_settings")
    .upsert(
      { ...parsed.row, organization_id: ctx.organizationId },
      { onConflict: "organization_id" },
    )
    .select("*")
    .single();

  if (error) {
    console.error("Erreur enregistrement paramètres :", error.code);
    return jsonError("Impossible d'enregistrer les paramètres.", 400);
  }

  return NextResponse.json({ parametres: fromRow(data) });
}

// Réinitialisation : supprime la ligne, les valeurs par défaut reviennent.
export async function DELETE() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin"].includes(ctx.role)) {
    return jsonError("Seul un propriétaire ou un administrateur peut réinitialiser les paramètres.", 403);
  }

  const { error } = await ctx.supabase
    .from("organization_settings")
    .delete()
    .eq("organization_id", ctx.organizationId);

  if (error) {
    console.error("Erreur réinitialisation paramètres :", error.code);
    return jsonError("Impossible de réinitialiser les paramètres.", 400);
  }

  return NextResponse.json({ success: true });
}
