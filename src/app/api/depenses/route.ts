
import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import {
  DEPENSE_SELECT,
  parseDepenseBody,
  toDepense,
} from "../../../lib/api/depenses";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("depenses")
    .select(DEPENSE_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture dépenses :", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    return jsonError("Impossible de charger les dépenses.", 500);
  }

  return NextResponse.json({
    depenses: (data ?? []).map((row) => toDepense(row)),
  });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);

  if (!body) {
    return jsonError("Données invalides.", 400);
  }

  const parsed = parseDepenseBody(body, false);

  if ("error" in parsed) {
    return jsonError(parsed.error, 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("depenses")
    .insert({
      ...parsed.data,
      organization_id: ctx.organizationId,
      created_by: ctx.user.id,
    })
    .select(DEPENSE_SELECT)
    .single();

  if (error) {
    console.error("Erreur création dépense :", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    if (error.code === "23503") {
      return jsonError(
        "Ce chantier n'existe pas dans votre entreprise.",
        400,
      );
    }

    if (error.code === "42501") {
      return jsonError(
        "Votre rôle ne permet pas d'ajouter une dépense.",
        403,
      );
    }

    return jsonError("Impossible d'enregistrer cette dépense.", 400);
  }

  return NextResponse.json(
    { depense: toDepense(data) },
    { status: 201 },
  );
}
