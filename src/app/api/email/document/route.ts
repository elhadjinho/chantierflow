import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, isUuid, jsonError, readJsonObject } from "../../../../lib/api/context";
import { envoyerEmail, htmlDevisFacture } from "../../../../lib/email";

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const type = body.type;
  if (type !== "devis" && type !== "facture") {
    return jsonError("Type invalide (devis ou facture).", 400);
  }

  if (!isUuid(body.documentId)) {
    return jsonError("Identifiant de document invalide.", 400);
  }

  const messagePersonnalise =
    typeof body.message === "string" ? body.message.trim() : "";

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas d'envoyer des documents.", 403);
  }

  // Récupère le document et l'e-mail du client.
  const table = type === "devis" ? "devis" : "factures";
  const { data: doc } = await ctx.supabase
    .from(table)
    .select("numero, montant, client_id, clients(nom, email, entreprise)")
    .eq("id", body.documentId)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!doc) return jsonError("Document introuvable.", 404);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clientData = doc.clients as any;
  const client = Array.isArray(clientData) ? clientData[0] : clientData;
  const clientEmail =
    typeof body.emailDestinataire === "string" && body.emailDestinataire.trim()
      ? body.emailDestinataire.trim()
      : (client?.email as string | null);

  if (!clientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
    return jsonError(
      "Aucune adresse e-mail pour ce client. Ajoutez-en une dans la fiche client ou renseignez-la manuellement.",
      400,
    );
  }

  const { data: org } = await ctx.supabase
    .from("organizations")
    .select("name")
    .eq("id", ctx.organizationId)
    .single();

  const clientNom =
    (client?.entreprise as string | null) ||
    (client?.nom as string | null) ||
    "Client";

  const montant = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(Number(doc.montant) || 0);

  try {
    await envoyerEmail({
      destinataire: clientEmail,
      sujet: `${type === "devis" ? "Devis" : "Facture"} n° ${doc.numero as string} ? ${(org?.name as string) ?? ""}`,
      html: htmlDevisFacture({
        type,
        numero: doc.numero as string,
        nomEntreprise: (org?.name as string) ?? "",
        clientNom,
        montant,
        message: messagePersonnalise || undefined,
      }),
    });
  } catch (error) {
    console.error("Erreur d'envoi e-mail :", error);
    return jsonError("L'envoi de l'e-mail a échoué. Vérifiez votre configuration Resend.", 500);
  }

  return NextResponse.json({ success: true, destinataire: clientEmail });
}