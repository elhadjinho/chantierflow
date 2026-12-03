// Convertit un devis en facture.
//
// La facture est créée par la base elle-même (fonction SQL changer_statut_devis, via
// creer_facture_depuis_devis) : elle porte le montant TTC, un numéro valide et n'est
// créée qu'une fois par devis. Aucune politique INSERT n'existe volontairement sur
// `factures` : une facture ne peut naître que par cette voie contrôlée.

import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
} from "../../../../../lib/api/context";
import { FACTURE_SELECT, messageRpc, toFacture } from "../../../../../lib/api/documents";
import { verifierLimite } from "../../../../../lib/api/limites";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "collaborator"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de convertir un devis.", 403);
  }

  const chercherFacture = () =>
    ctx.supabase
      .from("factures")
      .select(FACTURE_SELECT)
      .eq("organization_id", ctx.organizationId)
      .eq("devis_id", id)
      .maybeSingle();

  // Déjà facturé : on renvoie la facture existante (opération répétable sans effet).
  const existante = await chercherFacture();
  if (existante.data) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return NextResponse.json({ facture: toFacture(existante.data as any) });
  }

  const limite = await verifierLimite(ctx.supabase, ctx.organizationId, "factures");
  if (limite) return limite;

  const { error } = await ctx.supabase.rpc("changer_statut_devis", {
    p_devis_id: id,
    p_statut: "Accepté",
  });
  if (error) {
    console.error("Erreur conversion devis :", error.code);
    return jsonError(messageRpc(error, "Impossible de créer la facture."), 400);
  }

  const { data, error: lectureError } = await chercherFacture();
  if (lectureError || !data) {
    return jsonError("La facture a été créée mais n'a pas pu être relue.", 500);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return NextResponse.json({ facture: toFacture(data as any) }, { status: 201 });
}
