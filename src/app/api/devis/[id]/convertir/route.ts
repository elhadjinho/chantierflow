// Convertit un devis accepté en facture en un clic
 
import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
} from "../../../../../lib/api/context";
import { DEVIS_SELECT, FACTURE_SELECT, toFacture } from "../../../../../lib/api/documents";
import { verifierLimite } from "../../../../../lib/api/limites";
 
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);
 
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de créer une facture.", 403);
  }
 
  // Vérifie la limite factures
  const limite = await verifierLimite(ctx.supabase, ctx.organizationId, "factures");
  if (limite) return limite;
 
  // Récupère le devis
  const { data: devis, error: devisError } = await ctx.supabase
    .from("devis")
    .select(DEVIS_SELECT)
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .single();
 
  if (devisError || !devis) return jsonError("Devis introuvable.", 404);
 
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = devis as any;
 
  if (!["Accepté", "Envoyé"].includes(d.statut)) {
    return jsonError(
      "Seul un devis accepté ou envoyé peut être converti en facture.",
      400
    );
  }
 
  // Génère le numéro de facture
  const { data: numero, error: numError } = await ctx.supabase.rpc(
    "next_document_number",
    { p_org: ctx.organizationId, p_kind: "FAC" }
  );
 
  if (numError || typeof numero !== "string") {
    return jsonError("Impossible de générer le numéro de facture.", 500);
  }
 
  const aujd = new Date().toISOString().split("T")[0];
 
  // Crée la facture à partir du devis
  const { data: facture, error: factureError } = await ctx.supabase
    .from("factures")
    .insert({
      organization_id: ctx.organizationId,
      numero,
      devis_id: d.id,
      client_id: d.client_id,
      chantier_id: d.chantier_id ?? null,
      chantier_nom: d.chantier_nom ?? "",
      date: aujd,
      statut: "À payer",
      lignes: d.lignes,
      notes: d.notes ?? "",
    })
    .select(FACTURE_SELECT)
    .single();
 
  if (factureError || !facture) {
    console.error("Erreur création facture depuis devis :", factureError?.code);
    return jsonError("Impossible de créer la facture.", 500);
  }
 
  // Marque le devis comme facturé
  await ctx.supabase
    .from("devis")
    .update({ statut: "Facturé" })
    .eq("id", id);
 
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ facture: toFacture(facture as any) }, { status: 201 });
}
