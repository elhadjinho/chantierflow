import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
import { FACTURE_SELECT, toFacture } from "../../../lib/api/documents";
import { verifierLimite } from "../../../lib/api/limites";
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("factures")
    .select(FACTURE_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture factures :", error.code);
    return jsonError("Impossible de charger les factures.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ factures: (data ?? []).map((r: any) => toFacture(r)) });
}
