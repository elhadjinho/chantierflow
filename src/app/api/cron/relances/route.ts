// Relances automatiques, planifiées (voir vercel.json), pour toutes les
// organisations ayant activé l'option dans leurs paramètres. Appelée par le
// planificateur de Vercel (pas de session utilisateur), donc protégée par un
// secret partagé plutôt que par l'authentification habituelle.
//
// Documentation Vercel Cron : les requêtes planifiées envoient l'en-tête
// `Authorization: Bearer ${CRON_SECRET}`.

import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { envoyerRelancesOrganisation } from "../../../../lib/api/relances";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    console.error("CRON_SECRET non configuré : relances automatiques désactivées.");
    return NextResponse.json(
      { error: "CRON_SECRET non configuré." },
      { status: 500 },
    );
  }

  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: organisations, error } = await supabase
    .from("organization_settings")
    .select("organization_id")
    .eq("relances_auto_activees", true);

  if (error) {
    console.error("Erreur chargement des organisations à relancer :", error.message);
    return NextResponse.json({ error: "Impossible de charger les organisations." }, { status: 500 });
  }

  let relancees = 0;
  let ignorees = 0;
  let organisationsTraitees = 0;

  for (const { organization_id: organizationId } of organisations ?? []) {
    try {
      const resultat = await envoyerRelancesOrganisation(supabase, organizationId as string);
      relancees += resultat.relancees;
      ignorees += resultat.ignorees;
      organisationsTraitees++;
    } catch (err) {
      console.error(`Erreur relances automatiques (organisation ${organizationId}) :`, err);
    }
  }

  return NextResponse.json({ organisationsTraitees, relancees, ignorees });
}
