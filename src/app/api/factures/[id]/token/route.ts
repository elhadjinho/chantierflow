import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, isUuid, jsonError } from "../../../../../lib/api/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("factures")
    .select("signature_token, signe_le, lien_expire_le")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (error || !data) return jsonError("Facture introuvable.", 404);

  // Renouvelle le lien s'il a expiré
  if (data.lien_expire_le && new Date(data.lien_expire_le as string) < new Date()) {
    await ctx.supabase
      .from("factures")
      .update({ lien_expire_le: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() })
      .eq("id", id);
  }

  return NextResponse.json({ token: data.signature_token });
}
