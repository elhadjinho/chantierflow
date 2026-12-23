import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

// Page publique de signature : l'accès se fait uniquement via la fonction SQL
// get_facture_public(), qui ne renvoie que la facture correspondant au jeton.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";

  if (!token) {
    return NextResponse.json({ error: "Token manquant." }, { status: 400 });
  }

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_facture_public", {
    p_token: token,
  });

  if (error || !data) {
    return NextResponse.json(
      { error: "Facture introuvable ou lien invalide." },
      { status: 404 },
    );
  }

  const client = data.client ?? {};
  const entreprise = data.entreprise ?? {};

  const expire = data.lien_expire_le
    ? new Date(data.lien_expire_le as string) < new Date()
    : false;

  return NextResponse.json({
    facture: {
      id:           data.id,
      numero:       data.numero,
      date:         data.date,
      statut:       data.statut,
      montant:      Number(data.montant) || 0,
      lignes:       Array.isArray(data.lignes) ? data.lignes : [],
      signatureNom: data.signature_nom ?? null,
      signeLe:      data.signe_le ?? null,
      lienExpire:   expire,
      client: {
        nom:       client.entreprise || client.nom || "",
        email:     client.email ?? "",
        telephone: client.telephone ?? "",
        adresse:   client.adresse ?? "",
      },
    },
    entreprise: {
      nom:              entreprise.nom ?? "",
      adresse:          entreprise.adresse ?? "",
      ville:            entreprise.ville ?? "",
      telephone:        entreprise.telephone ?? "",
      email:            entreprise.email ?? "",
      couleur:          entreprise.couleur || "#0F172A",
      identifiantLegal: entreprise.identifiant_legal ?? "",
      numeroTVA:        entreprise.numero_tva ?? "",
    },
  });
}
