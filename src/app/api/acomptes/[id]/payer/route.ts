import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../../lib/api/context";
import { messageRpc } from "../../../../../lib/api/documents";

const MODES = ["Virement", "Espèces", "Chèque", "Carte bancaire", "Autre"];

type RouteContext = { params: Promise<{ id: string }> };

/** Encaisse un acompte : enregistre le paiement sur la facture et passe l'acompte à « Payé ». */
export async function POST(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas d'enregistrer un paiement.", 403);
  }

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return jsonError("La date de paiement est obligatoire.", 400);
  }
  const mode = typeof body.mode === "string" ? body.mode : "Virement";
  if (!MODES.includes(mode)) return jsonError("Mode de paiement invalide.", 400);
  const reference =
    typeof body.reference === "string" ? body.reference.trim().slice(0, 200) : "";

  const { data, error } = await ctx.supabase.rpc("payer_acompte", {
    p_acompte_id: id,
    p_date: body.date,
    p_mode: mode,
    p_reference: reference,
  });

  if (error) {
    console.error("Erreur paiement acompte :", error.code);
    return jsonError(messageRpc(error, "Impossible d'enregistrer le paiement."), 400);
  }

  return NextResponse.json({ success: true, paiementId: data });
}
