import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import { MATERIAU_SELECT, parseMateriauBody, toMateriau } from "../../../../lib/api/stocks";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("materiaux")
    .select(MATERIAU_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture matériaux :", error.code);
    return jsonError("Impossible de charger le stock.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ materiaux: (data ?? []).map((r: any) => toMateriau(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseMateriauBody(body, false);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("materiaux")
    .insert({ ...parsed.data, organization_id: ctx.organizationId })
    .select(MATERIAU_SELECT)
    .single();

  if (error) {
    console.error("Erreur création matériau :", error.code);
    if (error.code === "23505") return jsonError("Cette référence existe déjà.", 409);
    if (error.code === "42501") {
      return jsonError("Votre rôle ne permet pas d'ajouter un matériau.", 403);
    }
    return jsonError("Impossible d'ajouter ce matériau.", 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ materiau: toMateriau(data as any) }, { status: 201 });
}
