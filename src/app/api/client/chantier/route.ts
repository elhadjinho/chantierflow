import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";

  if (!token) {
    return NextResponse.json({ error: "Token manquant." }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: chantier, error } = await supabase
    .from("chantiers")
    .select(`
      id, nom, adresse, date_debut, date_fin, budget,
      avancement, statut, description,
      partage_client, partage_avancement, partage_factures,
      organization_id,
      clients(nom, entreprise)
    `)
    .eq("token_client", token)
    .maybeSingle();

  if (error || !chantier) {
    return NextResponse.json(
      { error: "Lien invalide ou chantier introuvable." },
      { status: 404 },
    );
  }

  if (!chantier.partage_client) {
    return NextResponse.json(
      { error: "Ce lien de partage n'est plus actif." },
      { status: 403 },
    );
  }

  // Paramètres de l'entreprise
  const { data: settings } = await supabase
    .from("organization_settings")
    .select("nom, telephone, email, couleur, adresse, ville")
    .eq("organization_id", chantier.organization_id as string)
    .maybeSingle();

  const { data: org } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", chantier.organization_id as string)
    .maybeSingle();

  // Factures si activé
  let factures: unknown[] = [];
  if (chantier.partage_factures) {
    const { data: facturesData } = await supabase
      .from("factures")
      .select("numero, date, montant, statut")
      .eq("organization_id", chantier.organization_id as string)
      .eq("chantier_id", chantier.id as string)
      .order("date", { ascending: false });

    factures = (facturesData ?? []).map((f) => ({
      numero:  f.numero,
      date:    f.date,
      montant: Number(f.montant) || 0,
      statut:  f.statut,
    }));
  }

  // Pointages (heures) agrégés par semaine ? toujours visibles
  const { data: pointagesData } = await supabase
    .from("pointages")
    .select("date, heures, description, user_nom")
    .eq("organization_id", chantier.organization_id as string)
    .eq("chantier_id", chantier.id as string)
    .order("date", { ascending: false })
    .limit(50);

  const totalHeures = (pointagesData ?? []).reduce(
    (s, p) => s + (Number(p.heures) || 0), 0
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clientRaw = chantier.clients as any;
  const client = Array.isArray(clientRaw) ? clientRaw[0] : clientRaw;

  return NextResponse.json({
    chantier: {
      nom:         chantier.nom,
      adresse:     chantier.adresse ?? "",
      dateDebut:   chantier.date_debut ?? "",
      dateFin:     chantier.date_fin ?? "",
      budget:      chantier.partage_factures ? Number(chantier.budget) || 0 : null,
      avancement:  chantier.partage_avancement ? chantier.avancement : null,
      statut:      chantier.statut,
      description: chantier.description ?? "",
      clientNom:   client?.entreprise || client?.nom || "",
    },
    entreprise: {
      nom:       settings?.nom || (org?.name as string) || "",
      telephone: settings?.telephone ?? "",
      email:     settings?.email ?? "",
      couleur:   (settings?.couleur as string) || "#0F172A",
      adresse:   settings?.adresse ?? "",
      ville:     settings?.ville ?? "",
    },
    factures:    chantier.partage_factures ? factures : [],
    totalHeures: chantier.partage_avancement ? totalHeures : null,
    pointages:   chantier.partage_avancement
      ? (pointagesData ?? []).slice(0, 10).map((p) => ({
          date:        p.date,
          heures:      Number(p.heures) || 0,
          description: p.description ?? "",
          userNom:     p.user_nom ?? "",
        }))
      : [],
    options: {
      avancement: chantier.partage_avancement,
      factures:   chantier.partage_factures,
    },
  });
}