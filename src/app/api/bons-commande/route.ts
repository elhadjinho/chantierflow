import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import {
  BON_COMMANDE_SELECT,
  parseBonCommandeBody,
  toBonCommande,
} from "../../../lib/api/bonsCommande";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("bons_commande")
    .select(BON_COMMANDE_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture bons de commande :", error.code);
    return jsonError("Impossible de charger les bons de commande.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ bonsCommande: (data ?? []).map((r: any) => toBonCommande(r)) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const parsed = parseBonCommandeBody(body, false);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data: numero, error: numError } = await ctx.supabase.rpc(
    "next_document_number",
    { p_org: ctx.organizationId, p_kind: "BC" },
  );

  if (numError || typeof numero !== "string") {
    console.error("Erreur numérotation bon de commande :", numError?.code);
    return jsonError("Impossible de générer le numéro du bon de commande.", 500);
  }

  // Le chantier doit être résolu AVANT l'insertion pour être enregistré avec le bon de commande.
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
    .from("bons_commande")
    .insert({
      organization_id: ctx.organizationId,
      numero,
      fournisseur: parsed.data.fournisseur,
      chantier_id: chantierId,
      chantier_nom: chantierNom,
      ...(parsed.data.date ? { date: parsed.data.date } : {}),
      ...(parsed.data.date_livraison_prevue !== undefined
        ? { date_livraison_prevue: parsed.data.date_livraison_prevue }
        : {}),
      statut: "Brouillon",
      lignes: parsed.data.lignes,
      notes: parsed.data.notes ?? "",
    })
    .select(BON_COMMANDE_SELECT)
    .single();

  if (error) {
    console.error("Erreur création bon de commande :", error.code);
    if (error.code === "42501") {
      return jsonError("Votre rôle ne permet pas de créer un bon de commande.", 403);
    }
    return jsonError("Impossible de créer ce bon de commande.", 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ bonCommande: toBonCommande(data as any) }, { status: 201 });
}
