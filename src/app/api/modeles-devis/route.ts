import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import {
  MODELE_DEVIS_SELECT,
  parseModeleDevisBody,
  toModeleDevis,
} from "../../../lib/api/modelesDevis";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("modeles_devis")
    .select(MODELE_DEVIS_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("nom", { ascending: true });

  if (error) {
    console.error("Erreur lecture modèles de devis :", error.code);
    return jsonError("Impossible de charger les modèles de devis.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ modeles: (data ?? []).map((r: any) => toModeleDevis(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseModeleDevisBody(body, false);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de créer un modèle de devis.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("modeles_devis")
    .insert({ ...parsed.data, organization_id: ctx.organizationId })
    .select(MODELE_DEVIS_SELECT)
    .single();

  if (error) {
    console.error("Erreur création modèle de devis :", error.code);
    if (error.code === "23505") return jsonError("Un modèle porte déjà ce nom.", 409);
    if (error.code === "42501") {
      return jsonError("Votre rôle ne permet pas de créer un modèle de devis.", 403);
    }
    return jsonError("Impossible de créer ce modèle de devis.", 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ modele: toModeleDevis(data as any) }, { status: 201 });
}
