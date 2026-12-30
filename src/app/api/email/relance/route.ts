import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../lib/api/context";
import { envoyerEmail, htmlRelanceFacture } from "../../../../lib/email";
import { logActivite, nomUtilisateur } from "../../../../lib/api/logActivite";

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (!isUuid(body.factureId)) {
    return jsonError("Identifiant de facture invalide.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas d'envoyer des relances.", 403);
  }

  // Récupère la facture avec le client et les paramètres
  const [resFacture, resSettings, resOrg] = await Promise.all([
    ctx.supabase
      .from("factures")
      .select("id, numero, date, montant, statut, client_id, clients(nom, entreprise, email)")
      .eq("id", body.factureId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle(),

    ctx.supabase
      .from("organization_settings")
      .select("nom, email, iban, conditions_paiement, couleur")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle(),

    ctx.supabase
      .from("organizations")
      .select("name")
      .eq("id", ctx.organizationId)
      .single(),
  ]);

  if (!resFacture.data) return jsonError("Facture introuvable.", 404);

  const facture = resFacture.data;

  if (facture.statut === "Payée") {
    return jsonError("Cette facture est déjà réglée.", 400);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clientRaw = facture.clients as any;
  const client = Array.isArray(clientRaw) ? clientRaw[0] : clientRaw;

  const emailDestinataire =
    typeof body.email === "string" && body.email.trim()
      ? body.email.trim()
      : (client?.email as string | null);

  if (!emailDestinataire || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDestinataire)) {
    return jsonError(
      "Aucune adresse e-mail pour ce client. Renseignez-en une dans la fiche client.",
      400,
    );
  }

  const nomEntreprise =
    resSettings.data?.nom || (resOrg.data?.name as string) || "Votre prestataire";

  const clientNom =
    (client?.entreprise as string | null) || (client?.nom as string | null) || "Client";

  const dateFacture = new Date(
    (facture.date as string) + "T12:00:00"
  ).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const nbJoursRetard = Math.max(
    0,
    Math.floor(
      (Date.now() - new Date((facture.date as string) + "T12:00:00").getTime()) /
      86400000
    ),
  );

  const montantFormate = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(Number(facture.montant) || 0);

  try {
    await envoyerEmail({
      destinataire: emailDestinataire,
      sujet: `Relance – Facture ${facture.numero as string} – ${nomEntreprise}`,
      html: htmlRelanceFacture({
        clientNom,
        nomEntreprise,
        numeroFacture: facture.numero as string,
        montant:       montantFormate,
        dateFacture,
        nbJoursRetard,
        iban:              resSettings.data?.iban ?? "",
        conditionsPaiement: resSettings.data?.conditions_paiement ?? "",
      }),
    });
  } catch (error) {
    console.error("Erreur envoi relance :", error);
    return jsonError("L'envoi de la relance a échoué. Vérifiez votre configuration Resend.", 500);
  }

  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: "relance.envoyee",
    entityType: "facture",
    entityId: body.factureId,
    entityLabel: facture.numero as string,
    meta: { automatique: false, nbJoursRetard },
  });

  return NextResponse.json({
    success: true,
    destinataire: emailDestinataire,
  });
}