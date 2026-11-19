import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
 
const POINTAGE_SELECT = `
  id,
  chantier_id,
  chantier:chantiers(nom),
  user_id,
  date,
  heures,
  taux_horaire,
  description,
  created_at
`;
 
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toPointage(r: any, membresMap: Map<string, string>) {
  return {
    id:          r.id as string,
    chantierId:  r.chantier_id as string,
    chantierNom: (r.chantier?.nom ?? "") as string,
    userId:      r.user_id as string,
    userNom:     membresMap.get(r.user_id) ?? r.user_id,
    date:        r.date as string,
    heures:      Number(r.heures),
    tauxHoraire: Number(r.taux_horaire ?? 0),
    description: (r.description ?? "") as string,
  };
}
 
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  // Récupère les membres pour mapper user_id → nom
  const { data: membres } = await ctx.supabase
    .from("organization_members")
    .select("user_id, full_name")
    .eq("organization_id", ctx.organizationId);
 
  const membresMap = new Map<string, string>(
    (membres ?? []).map((m: { user_id: string; full_name: string | null }) => [
      m.user_id,
      m.full_name ?? m.user_id,
    ])
  );
 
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
  return NextResponse.json({ pointages: (data ?? []).map((r: any) => toPointage(r, membresMap)) });
}
 
export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);
 
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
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
 
  const userId = body.userId as string | undefined;
  const peutGererEquipe = ["owner", "admin", "manager"].includes(ctx.role);
  const targetUserId = peutGererEquipe && userId && isUuid(userId)
    ? userId
    : ctx.user.id;
 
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
 
  // Récupère le nom du membre pour la réponse
  const { data: membre } = await ctx.supabase
    .from("organization_members")
    .select("full_name")
    .eq("organization_id", ctx.organizationId)
    .eq("user_id", targetUserId)
    .maybeSingle();
 
  const membresMap = new Map([[targetUserId, membre?.full_name ?? targetUserId]]);
 
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ pointage: toPointage(data as any, membresMap) }, { status: 201 });
}