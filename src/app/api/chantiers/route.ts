import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import {
  CHANTIER_SELECT,
  parseChantierBody,
  toChantier,
} from "../../../lib/api/chantiers";
import { logActivite, nomUtilisateur } from "../../../lib/api/logActivite";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("chantiers")
    .select(CHANTIER_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture chantiers :", error.code);
    return jsonError("Impossible de charger les chantiers.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ chantiers: (data ?? []).map((r: any) => toChantier(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseChantierBody(body, false);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de créer un chantier.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("chantiers")
    .insert({
      statut: "A planifier",
      avancement: 0,
      ...parsed.data,
      organization_id: ctx.organizationId,
    })
    .select(CHANTIER_SELECT)
    .single();

  if (error) {
    console.error("Erreur création chantier :", error.code);
    // 23503 : le client n'existe pas dans cette entreprise
    if (error.code === "23503") {
      return jsonError("Ce client n'existe pas dans votre entreprise.", 400);
    }
    return jsonError("Impossible de créer ce chantier.", 400);
  }

  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: "chantier.cree",
    entityType: "chantier",
    entityId: data.id as string,
    entityLabel: data.nom as string,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ chantier: toChantier(data as any) }, { status: 201 });
}
