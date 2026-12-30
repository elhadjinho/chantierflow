import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import {
  DEVIS_SELECT,
  STATUTS_DEVIS,
  messageRpc,
  toDevis,
} from "../../../../lib/api/documents";
import { logActivite, nomUtilisateur } from "../../../../lib/api/logActivite";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  // Vérifie que le devis appartient à cette entreprise.
  const { data: existant } = await ctx.supabase
    .from("devis")
    .select("id")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!existant) return jsonError("Devis introuvable.", 404);

  // --- Changement de statut ---
  if (body.statut !== undefined) {
    const statut = body.statut;
    if (
      typeof statut !== "string" ||
      !(STATUTS_DEVIS as readonly string[]).includes(statut)
    ) {
      return jsonError("Statut invalide.", 400);
    }

    const { error } = await ctx.supabase.rpc("changer_statut_devis", {
      p_devis_id: id,
      p_statut: statut,
    });

    if (error) {
      console.error("Erreur changement statut devis :", error.code, error.message);
      return jsonError(messageRpc(error, "Impossible de modifier le statut."), 400);
    }
  }

  // --- Changement de chantier ---
  const update: Record<string, unknown> = {};

  if (body.chantierId !== undefined) {
    if (body.chantierId === "" || body.chantierId === null) {
      update.chantier_id = null;
      update.chantier_nom = "";
    } else if (isUuid(body.chantierId)) {
      const { data: chantier } = await ctx.supabase
        .from("chantiers")
        .select("id, nom")
        .eq("id", body.chantierId)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle();

      if (!chantier) return jsonError("Ce chantier n'existe pas.", 400);
      update.chantier_id = chantier.id;
      update.chantier_nom = chantier.nom;
    } else {
      return jsonError("Identifiant de chantier invalide.", 400);
    }
  }

  if (Object.keys(update).length > 0) {
    const { error: updateError } = await ctx.supabase
      .from("devis")
      .update(update)
      .eq("id", id)
      .eq("organization_id", ctx.organizationId);

    if (updateError) {
      console.error("Erreur mise à jour devis :", updateError.code);
      return jsonError("Impossible de modifier ce devis.", 400);
    }
  }

  if (body.statut === undefined && Object.keys(update).length === 0) {
    return jsonError("Aucune modification fournie.", 400);
  }

  // Relit le devis mis à jour.
  const { data, error: lectureError } = await ctx.supabase
    .from("devis")
    .select(DEVIS_SELECT)
    .eq("id", id)
    .single();

  if (lectureError) return jsonError("Modification enregistrée, rechargez la page.", 500);

  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: body.statut !== undefined ? "devis.statut_modifie" : "devis.modifie",
    entityType: "devis",
    entityId: id,
    entityLabel: data.numero as string,
    meta: body.statut !== undefined ? { statut: body.statut } : undefined,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ devis: toDevis(data as any) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un devis.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("devis")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Erreur suppression devis :", error.code);
    return jsonError("Impossible de supprimer ce devis.", 400);
  }
  if (!data) return jsonError("Devis introuvable.", 404);

  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: "devis.supprime",
    entityType: "devis",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}