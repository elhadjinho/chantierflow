import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import { DEPENSE_SELECT, parseDepenseBody, toDepense } from "../../../lib/api/depenses";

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
    console.error("Erreur lecture dÃ©penses :", error.code);
    return jsonError("Impossible de charger les dÃ©penses.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ depenses: (data ?? []).map((r: any) => toDepense(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("DonnÃ©es invalides.", 400);

  const parsed = parseDepenseBody(body, false);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("depenses")
    .insert({
      catégorie: "Autre",
      ...parsed.data,
      organization_id: ctx.organizationId,
      created_by: ctx.user.id,
    })
    .select(DEPENSE_SELECT)
    .single();

  if (error) {
    console.error("Erreur crÃ©ation dÃ©pense :", error.code);
    if (error.code === "23503") {
      return jsonError("Ce chantier n'existe pas dans votre entreprise.", 400);
    }
    if (error.code === "42501") {
      return jsonError("Votre rÃ´le ne permet pas d'ajouter une dÃ©pense.", 403);
    }
    return jsonError("Impossible d'enregistrer cette dÃ©pense.", 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ depense: toDepense(data as any) }, { status: 201 });
}
