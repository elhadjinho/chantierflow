import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";

const TYPES_CONNUS = ["devis", "facture", "client", "chantier"] as const;

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const url = new URL(request.url);
  const limite = Math.min(Math.max(parseInt(url.searchParams.get("limite") ?? "50") || 50, 1), 200);
  const entityType = url.searchParams.get("entityType");
  const entityId = url.searchParams.get("entityId");
  const action = url.searchParams.get("action");

  let requete = ctx.supabase
    .from("activity_logs")
    .select("id, user_name, action, entity_type, entity_id, entity_label, meta, created_at")
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false })
    .limit(limite);

  if (entityType && (TYPES_CONNUS as readonly string[]).includes(entityType)) {
    requete = requete.eq("entity_type", entityType);
  }
  if (entityId) {
    requete = requete.eq("entity_id", entityId);
  }
  if (action) {
    requete = requete.like("action", `${action}.%`);
  }

  const { data, error } = await requete;

  if (error) return jsonError("Impossible de charger l'activité.", 500);

  return NextResponse.json({ activite: data ?? [] });
}
