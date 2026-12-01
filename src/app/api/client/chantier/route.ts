import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

// Portail client public : l'accès se fait uniquement via la fonction SQL
// get_chantier_public(), qui ne renvoie le chantier que si le partage est actif.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";

  if (!token) {
    return NextResponse.json({ error: "Token manquant." }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: chantier, error } = await supabase.rpc("get_chantier_public", {
    p_token: token,
  });

  // La fonction renvoie null si le jeton est inconnu OU si le partage est désactivé.
  if (error || !chantier) {
    return NextResponse.json(
      { error: "Lien invalide ou partage désactivé." },
      { status: 404 },
    );
  }

  const client = chantier.client ?? {};
  const entreprise = chantier.entreprise ?? {};
  const pointagesData: { date: string; heures: number | string; description: string | null; user_nom: string | null }[] =
    Array.isArray(chantier.pointages) ? chantier.pointages : [];
  const factures: { numero: string; date: string; montant: number | string; statut: string }[] =
    Array.isArray(chantier.factures) ? chantier.factures : [];

  const totalHeures = pointagesData.reduce(
    (s, p) => s + (Number(p.heures) || 0),
    0,
  );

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
      clientNom:   client.entreprise || client.nom || "",
    },
    entreprise: {
      nom:       entreprise.nom ?? "",
      telephone: entreprise.telephone ?? "",
      email:     entreprise.email ?? "",
      couleur:   entreprise.couleur || "#0F172A",
      adresse:   entreprise.adresse ?? "",
      ville:     entreprise.ville ?? "",
    },
    factures: chantier.partage_factures
      ? factures.map((f) => ({
          numero:  f.numero,
          date:    f.date,
          montant: Number(f.montant) || 0,
          statut:  f.statut,
        }))
      : [],
    totalHeures: chantier.partage_avancement ? totalHeures : null,
    pointages:   chantier.partage_avancement
      ? pointagesData.slice(0, 10).map((p) => ({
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
