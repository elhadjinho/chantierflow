import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import { messageRpc } from "../../../lib/api/documents";

const AVOIR_SELECT =
  "id, facture_id, numero, client_nom, date, montant, motif, lignes";

type AvoirRow = {
  id: string;
  facture_id: string;
  numero: string;
  client_nom: string;
  date: string;
  montant: number | string;
  motif: string;
  lignes: unknown[];
};

function toAvoir(row: AvoirRow) {
  return {
    id:         row.id,
    factureId:  row.facture_id,
    numero:     row.numero,
    clientNom:  row.client_nom,
    date:       row.date,
    montant:    Number(row.montant) || 0,
    motif:      row.motif ?? "",
    lignes:     Array.isArray(row.lignes) ? row.lignes : [],
  };
}

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("avoirs")
    .select(AVOIR_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("date", { ascending: false });

  if (error) {
    console.error("Erreur lecture avoirs :", error.code);
    return jsonError("Impossible de charger les avoirs.", 500);
  }

  return NextResponse.json({
    avoirs: (data ?? []).map((r) => toAvoir(r as AvoirRow)),
  });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (!isUuid(body.factureId)) {
    return jsonError("Sélectionne une facture.", 400);
  }

  const montant = Number(body.montant);
  if (!Number.isFinite(montant) || montant <= 0) {
    return jsonError("Le montant de l'avoir doit être supérieur à zéro.", 400);
  }

  const motif =
    typeof body.motif === "string" ? body.motif.trim().slice(0, 500) : "";
  if (!motif) {
    return jsonError("Le motif de l'avoir est obligatoire.", 400);
  }

  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return jsonError("La date est obligatoire.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de créer un avoir.", 403);
  }

  // Vérifie que la facture appartient à cette entreprise
  const { data: facture } = await ctx.supabase
    .from("factures")
    .select("id, client_id, client_nom, montant, lignes")
    .eq("id", body.factureId)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!facture) return jsonError("Facture introuvable.", 404);

  // Vérifie que le montant ne dépasse pas la facture
  const { data: avoirsExistants } = await ctx.supabase
    .from("avoirs")
    .select("montant")
    .eq("facture_id", body.factureId);

  const totalAvoirs = (avoirsExistants ?? []).reduce(
    (s, a) => s + (Number(a.montant) || 0), 0
  );

  if (montant + totalAvoirs > Number(facture.montant) + 0.01) {
    return jsonError(
      `Le total des avoirs (${montant + totalAvoirs} €) ne peut pas dépasser le montant de la facture (${facture.montant} €).`,
      400,
    );
  }

  // Génère le numéro
  const { data: numero, error: numError } = await ctx.supabase.rpc(
    "next_document_number",
    { p_org: ctx.organizationId, p_kind: "AV" },
  );

  if (numError || typeof numero !== "string") {
    return jsonError("Impossible de générer le numéro de l'avoir.", 500);
  }

  // Les lignes de l'avoir sont celles de la facture (partielles ou totales)
  const lignes = Array.isArray(body.lignes) && body.lignes.length > 0
    ? body.lignes
    : facture.lignes;

  const { data, error } = await ctx.supabase
    .from("avoirs")
    .insert({
      organization_id: ctx.organizationId,
      facture_id:      body.factureId,
      numero,
      client_id:       facture.client_id,
      client_nom:      facture.client_nom,
      date:            body.date,
      montant:         Math.round(montant * 100) / 100,
      motif,
      lignes,
    })
    .select(AVOIR_SELECT)
    .single();

  if (error) {
    console.error("Erreur création avoir :", error.code);
    return jsonError(messageRpc(error, "Impossible de créer l'avoir."), 400);
  }

  return NextResponse.json(
    { avoir: toAvoir(data as AvoirRow) },
    { status: 201 },
  );
}