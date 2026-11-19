import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
 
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
function toPointage(r: any, userNom: string) {
  return {
    id:          r.id as string,
    chantierId:  r.chantier_id as string,
    chantierNom: (r.chantier?.nom ?? "") as string,
    userId:      r.user_id as string,
    userNom,
    date:        r.date as string,
    heures:      Number(r.heures),
    tauxHoraire: Number(r.taux_horaire ?? 0),
    description: (r.description ?? "") as string,
  };
}
 
async function getUserNom(ctx: Awaited<ReturnType<typeof getAuthContext>> & { supabase: unknown }, userId: string): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (ctx as any).supabase
    .from("organization_members")
    .select("full_name")
    .eq("organization_id", (ctx as any).organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.full_name ?? userId;
}
 
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise< { id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);
 
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);
 
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  const { data: existant } = await ctx.supabase
    .from("pointages")
    .select("id, user_id")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
 
  if (!existant) return jsonError("Pointage introuvable.", 404);
 
  const peutGererEquipe = ["owner", "admin", "manager"].includes(ctx.role);
  if (!peutGererEquipe && existant.user_id !== ctx.user.id) {
    return jsonError("Vous ne pouvez modifier que vos propres pointages.", 403);
  }
 
  const heures = Number(body.heures);
  if (!Number.isFinite(heures) || heures <= 0 || heures > 24)
    return jsonError("Les heures doivent être entre 0 et 24.", 400);
 
  const tauxHoraire = Number(body.tauxHoraire ?? 0);
  if (!Number.isFinite(tauxHoraire) || tauxHoraire < 0)
    return jsonError("Taux horaire invalide.", 400);
 
  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date))
    return jsonError("Date invalide.", 400);
 
  if (!isUuid(body.chantierId as string))
    return jsonError("Chantier invalide.", 400);
 
  const { data, error } = await ctx.supabase
    .from("pointages")
    .update({
      chantier_id:  body.chantierId,
      date:         body.date,
      heures,
      taux_horaire: tauxHoraire,
      description:  typeof body.description === "string"
        ? body.description.trim().slice(0, 500)
        : "",
    })
    .eq("id", id)
    .select(POINTAGE_SELECT)
    .single();
 
  if (error) {
    console.error("Erreur modification pointage :", error.code);
    return jsonError("Impossible de modifier ce pointage.", 500);
  }
 
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userNom = await getUserNom(ctx as any, (data as any).user_id);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ pointage: toPointage(data as any, userNom) });
}
 
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);
 
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  const { data: existant } = await ctx.supabase
    .from("pointages")
    .select("id, user_id")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
 
  if (!existant) return jsonError("Pointage introuvable.", 404);
 
  const peutGererEquipe = ["owner", "admin", "manager"].includes(ctx.role);
  if (!peutGererEquipe && existant.user_id !== ctx.user.id) {
    return jsonError("Vous ne pouvez supprimer que vos propres pointages.", 403);
  }
 
  const { error } = await ctx.supabase
    .from("pointages")
    .delete()
    .eq("id", id);
 
  if (error) {
    console.error("Erreur suppression pointage :", error.code);
    return jsonError("Impossible de supprimer ce pointage.", 500);
  }
 
  return new NextResponse(null, { status: 204 });
}