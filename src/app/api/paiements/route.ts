import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import {
  MODES_PAIEMENT,
  PAIEMENT_SELECT,
  messageRpc,
  toPaiement,
} from "../../../lib/api/documents";
import { logActivite, nomUtilisateur } from "../../../lib/api/logActivite";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("paiements")
    .select(PAIEMENT_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture paiements :", error.code);
    return jsonError("Impossible de charger les paiements.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ paiements: (data ?? []).map((r: any) => toPaiement(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (!isUuid(body.factureId)) return jsonError("Sélectionne une facture.", 400);

  const montant = Number(body.montant);
  if (!Number.isFinite(montant) || montant <= 0 || montant > 100_000_000) {
    return jsonError("Saisis un montant supérieur à zéro.", 400);
  }

  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return jsonError("Choisis une date de paiement valide.", 400);
  }

  const mode = typeof body.mode === "string" ? body.mode : "Virement";
  if (!(MODES_PAIEMENT as readonly string[]).includes(mode)) {
    return jsonError("Mode de paiement invalide.", 400);
  }

  const reference =
    typeof body.reference === "string" ? body.reference.trim().slice(0, 200) : "";

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas d'enregistrer un paiement.", 403);
  }

  const { data: facture } = await ctx.supabase
    .from("factures")
    .select("id, numero")
    .eq("id", body.factureId)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!facture) return jsonError("Facture introuvable.", 404);

  const { data: id, error } = await ctx.supabase.rpc("enregistrer_paiement", {
    p_facture_id: body.factureId,
    p_montant: montant,
    p_date: body.date,
    p_mode: mode,
    p_reference: reference,
  });

  if (error) {
    console.error("Erreur enregistrement paiement :", error.code, error.message);
    return jsonError(messageRpc(error, "Impossible d'enregistrer ce paiement."), 400);
  }

  const { data, error: lectureError } = await ctx.supabase
    .from("paiements")
    .select(PAIEMENT_SELECT)
    .eq("id", id)
    .single();

  if (lectureError) return jsonError("Paiement enregistré, rechargez la page.", 500);

  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: "paiement.enregistre",
    entityType: "facture",
    entityId: body.factureId,
    entityLabel: facture.numero as string,
    meta: { montant, mode },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ paiement: toPaiement(data as any) }, { status: 201 });
}
