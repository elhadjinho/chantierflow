import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  optionalText,
  readJsonObject,
} from "../../../../lib/api/context";
import { messageRpc } from "../../../../lib/api/documents";
import {
  MATERIAU_SELECT,
  MOUVEMENT_SELECT,
  TYPES_MOUVEMENT,
  toMateriau,
  toMouvement,
} from "../../../../lib/api/stocks";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("mouvements_stock")
    .select(MOUVEMENT_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("Erreur lecture mouvements :", error.code);
    return jsonError("Impossible de charger les mouvements.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ mouvements: (data ?? []).map((r: any) => toMouvement(r)) });
}

// Enregistre un mouvement et met à jour le stock dans la même transaction.
export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (!isUuid(body.materiauId)) return jsonError("Sélectionne un matériau.", 400);

  if (
    typeof body.type !== "string" ||
    !(TYPES_MOUVEMENT as readonly string[]).includes(body.type)
  ) {
    return jsonError("Type de mouvement invalide.", 400);
  }

  const quantite = Number(body.quantite);
  if (!Number.isFinite(quantite) || quantite <= 0 || quantite > 1_000_000_000) {
    return jsonError("La quantité doit être supérieure à zéro.", 400);
  }

  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return jsonError("La date du mouvement est obligatoire.", 400);
  }

  let chantierId: string | null = null;
  if (body.chantierId !== undefined && body.chantierId !== "" && body.chantierId !== null) {
    if (!isUuid(body.chantierId)) return jsonError("Chantier invalide.", 400);
    chantierId = body.chantierId;
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de modifier le stock.", 403);
  }

  const { data: existant } = await ctx.supabase
    .from("materiaux")
    .select("id")
    .eq("id", body.materiauId)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!existant) return jsonError("Matériau introuvable.", 404);

  const { data: id, error } = await ctx.supabase.rpc("enregistrer_mouvement_stock", {
    p_materiau_id: body.materiauId,
    p_type: body.type,
    p_quantite: quantite,
    p_date: body.date,
    p_chantier_id: chantierId,
    p_reference: optionalText(body.reference, 200) ?? "",
    p_notes: optionalText(body.notes, 1000) ?? "",
  });

  if (error) {
    console.error("Erreur mouvement de stock :", error.code, error.message);
    return jsonError(messageRpc(error, "Impossible d'enregistrer ce mouvement."), 400);
  }

  const [{ data: mouvement }, { data: materiau }] = await Promise.all([
    ctx.supabase.from("mouvements_stock").select(MOUVEMENT_SELECT).eq("id", id).single(),
    ctx.supabase.from("materiaux").select(MATERIAU_SELECT).eq("id", body.materiauId).single(),
  ]);

  if (!mouvement || !materiau) {
    return jsonError("Mouvement enregistré, rechargez la page.", 500);
  }

  return NextResponse.json(
    {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mouvement: toMouvement(mouvement as any),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      materiau: toMateriau(materiau as any),
    },
    { status: 201 },
  );
}
