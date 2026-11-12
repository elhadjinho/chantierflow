import { NextResponse, type NextRequest} from "next/server";

import {
    getAuthContext,
    isResponse,
    isUuid,
    jsonError,
    readJsonObject,
}from "../../../lib/api/context";
import { json } from "stream/consumers";

const POINTAGE_SELECT = `
  id,
  chantier_id,
  chantier:chantiers(nom),
  user_id,
  user:organization_members!inner(full_name),
  date,
  heures,
  taux_horaire,
  description,
  created_at
`;
 
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toPointage(r: any) {
  return {
    id:           r.id as string,
    chantierId:   r.chantier_id as string,
    chantierNom:  (r.chantier?.nom ?? "") as string,
    userId:       r.user_id as string,
    userNom:      (r.user?.full_name ?? r.user_id) as string,
    date:         r.date as string,
    heures:       Number(r.heures),
    tauxHoraire:  Number(r.taux_horaire ?? 0),
    description:  (r.description ?? "") as string,
  };
}
 
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  const { data, error } = await ctx.supabase
    .from("pointages")
    .select(POINTAGE_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
 
  if (error) {
    console.error("Erreur lecture pointages :", error.code);
    return jsonError("Impossible de charger les pointages.", 500);
  }
 
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ pointages: (data ?? []).map((r: any) => toPointage(r)) });
}
 
export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);
 
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  // Validation
  if (!isUuid(body.chantierId as string))
    return jsonError("Chantier invalide.", 400);
 
  const heures = Number(body.heures);
  if (!Number.isFinite(heures) || heures <= 0 || heures > 24)
    return jsonError("Les heures doivent être entre 0 et 24.", 400);
 
  const tauxHoraire = Number(body.tauxHoraire ?? 0);
  if (!Number.isFinite(tauxHoraire) || tauxHoraire < 0)
    return jsonError("Taux horaire invalide.", 400);
 
  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date))
    return jsonError("Date invalide.", 400);
 
  // Un collaborateur ne peut pointer que pour lui-même
  const userId = body.userId as string | undefined;
  const peutGererEquipe = ["owner", "admin", "manager"].includes(ctx.role);
  const targetUserId = peutGererEquipe && userId && isUuid(userId)
    ? userId
    : ctx.user.id;
 
  // Vérifie que le chantier appartient à l'organisation
  const { data: chantier } = await ctx.supabase
    .from("chantiers")
    .select("id, nom")
    .eq("id", body.chantierId)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
 
  if (!chantier) return jsonError("Chantier introuvable.", 404);
 
  const { data, error } = await ctx.supabase
    .from("pointages")
    .insert({
      organization_id: ctx.organizationId,
      chantier_id:     body.chantierId,
      user_id:         targetUserId,
      date:            body.date,
      heures,
      taux_horaire:    tauxHoraire,
      description:     typeof body.description === "string"
        ? body.description.trim().slice(0, 500)
        : "",
    })
    .select(POINTAGE_SELECT)
    .single();
 
  if (error) {
    console.error("Erreur création pointage :", error.code, error.message);
    return jsonError("Impossible d'enregistrer ce pointage.", 500);
  }
 
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ pointage: toPointage(data as any) }, { status: 201 });
}
