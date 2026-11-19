import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
 

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  const url = new URL(request.url);
  const limite = Math.min(parseInt(url.searchParams.get("limite") ?? "20"), 50);
 
  const { data, error } = await ctx.supabase
    .from("activity_logs")
    .select("id, user_name, action, entity_type, entity_label, created_at")
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false })
    .limit(limite);
 
  if (error) return jsonError("Impossible de charger l'activité.", 500);
 
  return NextResponse.json({ activite: data ?? [] });
}
 
// Appelé en interne depuis les autres routes pour logger une action
export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);
 
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  await ctx.supabase.from("activity_logs").insert({
    organization_id: ctx.organizationId,
    user_id: ctx.user.id,
    user_name: body.userName ?? ctx.user.email,
    action: body.action,
    entity_type: body.entityType ?? null,
    entity_id: body.entityId ?? null,
    entity_label: body.entityLabel ?? null,
    meta: body.meta ?? {},
  });
 
  return NextResponse.json({ ok: true });
}
