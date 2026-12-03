// Relances automatiques des factures en retard ? à appeler depuis un cron ou manuellement
 
import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
import { chargerDelaiPaiement, dateEcheance, estEnRetard } from "../../../lib/echeance";
import { envoyerEmail } from "../../../lib/email";
 
export async function POST() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  // Seul owner/admin peut déclencher des relances
  if (!["owner", "admin"].includes(ctx.role)) {
    return jsonError("Accès refusé.", 403);
  }
 
  const aujd = new Date().toISOString().split("T")[0];
 
  // Récupère les factures en retard avec les infos client
  const { data: factures, error } = await ctx.supabase
    .from("factures")
    .select(`
      id, numero, montant, date, statut,
      client:clients(nom, email),
      relance_envoyee_le
    `)
    .eq("organization_id", ctx.organizationId)
    .in("statut", ["À payer", "En retard"]);
 
  if (error) return jsonError("Impossible de charger les factures.", 500);

  // Pas de colonne d'échéance en base : elle se calcule (date + délai des réglages).
  const delaiPaiement = await chargerDelaiPaiement(ctx.supabase, ctx.organizationId);
  const facturesEnRetard = (factures ?? []).filter((f) =>
    estEnRetard({ statut: f.statut as string, date: f.date as string }, delaiPaiement, aujd),
  );
 
  // Récupère les paramètres de l'organisation (nom, email expéditeur)
  const { data: params } = await ctx.supabase
    .from("organization_settings")
    .select("nom, email")
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
 
  const relancees: string[] = [];
  const ignorees: string[] = [];
 
  for (const facture of facturesEnRetard) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client = facture.client as any;
 
    if (!client?.email) {
      ignorees.push(facture.id);
      continue;
    }
 
    // Ne pas relancer plus d'une fois par 7 jours
    if (facture.relance_envoyee_le) {
      const derniere = new Date(facture.relance_envoyee_le as string);
      const joursSinceRelance =
        (Date.now() - derniere.getTime()) / (1000 * 60 * 60 * 24);
      if (joursSinceRelance < 7) {
        ignorees.push(facture.id);
        continue;
      }
    }
 
    try {
      await envoyerEmail({
        destinataire: client.email,
        sujet: `Rappel de paiement – Facture ${facture.numero}`,
        html: `
          <p>Bonjour ${client.nom},</p>
          <p>Nous vous rappelons que la facture <strong>${facture.numero}</strong>
          d'un montant de <strong>${new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number(facture.montant))}</strong>
          était due le ${new Date(dateEcheance(facture.date as string, delaiPaiement)).toLocaleDateString("fr-FR")}.</p>
          <p>Merci de bien vouloir procéder au règlement dans les meilleurs délais.</p>
          <p>Cordialement,<br>${params?.nom || "Votre prestataire"}</p>
        `,
      });
 
      // Met à jour la date de dernière relance
      await ctx.supabase
        .from("factures")
        .update({ relance_envoyee_le: aujd })
        .eq("id", facture.id);
 
      relancees.push(facture.id);
    } catch {
      ignorees.push(facture.id);
    }
  }
 
  return NextResponse.json({
    relancees: relancees.length,
    ignorees: ignorees.length,
  });
}
 
