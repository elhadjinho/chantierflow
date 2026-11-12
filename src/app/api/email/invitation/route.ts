import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, isUuid, jsonError, readJsonObject } from "../../../../lib/api/context";
import { messageRpc } from "../../../../lib/api/documents";
import { envoyerEmail, htmlInvitation } from "../../../../lib/email";

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role =
    typeof body.role === "string" ? body.role : "collaborator";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Adresse e-mail invalide.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin"].includes(ctx.role)) {
    return jsonError("Seul un propriétaire ou un administrateur peut inviter des membres.", 403);
  }

  // Crée ou renouvelle l'invitation.
  const { data: invId, error: invError } = await ctx.supabase.rpc(
    "inviter_membre",
    { p_org: ctx.organizationId, p_email: email, p_role: role },
  );

  if (invError) {
    return jsonError(messageRpc(invError, "Impossible de créer l'invitation."), 400);
  }

  const { data: inv } = await ctx.supabase
    .from("invitations")
    .select("token, email, role, expires_at")
    .eq("id", invId)
    .single();

  if (!inv) return jsonError("Invitation créée mais introuvable.", 500);

  // Récupère le nom de l'entreprise.
  const { data: org } = await ctx.supabase
    .from("organizations")
    .select("name")
    .eq("id", ctx.organizationId)
    .single();

  const lien = `${process.env.NEXT_PUBLIC_APP_URL ?? "https://chantierflow.fr"}/rejoindre?token=${inv.token as string}`;

  try {
    await envoyerEmail({
      destinataire: inv.email as string,
      sujet: `Invitation à rejoindre ${(org?.name as string) ?? "une entreprise"} sur ChantierFlow`,
      html: htmlInvitation({
        nomEntreprise: (org?.name as string) ?? "votre entreprise",
        role: inv.role as string,
        lien,
        expiresDans: "7 jours",
      }),
    });
  } catch (error) {
    console.error("Erreur d'envoi e-mail :", error);
    // L'invitation est créée même si l'e-mail échoue.
    return NextResponse.json({
      success: false,
      lien,
      warning: "L'invitation a été créée mais l'e-mail n'a pas pu être envoyé. Copiez le lien manuellement.",
    });
  }
  

  return NextResponse.json({ success: true, lien });
}