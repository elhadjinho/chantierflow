import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import { DEVIS_SELECT, parseLignes, toDevis } from "../../../lib/api/documents";
import { logActivite, nomUtilisateur } from "../../../lib/api/logActivite";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("devis")
    .select(DEVIS_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture devis :", error.code);
    return jsonError("Impossible de charger les devis.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ devis: (data ?? []).map((r: any) => toDevis(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (!isUuid(body.clientId)) return jsonError("Sélectionne un client existant.", 400);

  const parsed = parseLignes(body.lignes);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  let date: string | undefined;
  if (body.date !== undefined && body.date !== "") {
    if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return jsonError("Date invalide.", 400);
    }
    date = body.date;
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de créer un devis.", 403);
  }

  const { data: numero, error: numError } = await ctx.supabase.rpc(
    "next_document_number",
    { p_org: ctx.organizationId, p_kind: "DEV" },
  );

  if (numError || typeof numero !== "string") {
    console.error("Erreur numérotation devis :", numError?.code);
    return jsonError("Impossible de générer le numéro du devis.", 500);
  }
  // Le chantier doit être résolu AVANT l'insertion pour être enregistré avec le devis.
  let chantierId: string | null = null;
  let chantierNom = "";

  if (body.chantierId && isUuid(body.chantierId)) {
    const { data: chantier } = await ctx.supabase
      .from("chantiers")
      .select("id, nom")
      .eq("id", body.chantierId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();
    if (!chantier) return jsonError("Ce chantier n'existe pas.", 400);
    chantierId = chantier.id as string;
    chantierNom = chantier.nom as string;
  }

  const { data, error } = await ctx.supabase
    .from("devis")
    .insert({
      organization_id: ctx.organizationId,
      numero,
      client_id: body.clientId,
      chantier_id: chantierId,
      chantier_nom: chantierNom,
      ...(date ? { date } : {}),
      statut: "Brouillon",
      lignes: parsed.lignes,
    })
    .select(DEVIS_SELECT)
    .single();

  if (error) {
    console.error("Erreur création devis :", error.code);
    if (error.code === "23503") {
      return jsonError("Ce client n'existe pas dans votre entreprise.", 400);
    }
    return jsonError("Impossible de créer ce devis.", 400);
  }


  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: "devis.cree",
    entityType: "devis",
    entityId: data.id as string,
    entityLabel: data.numero as string,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ devis: toDevis(data as any) }, { status: 201 });
}
