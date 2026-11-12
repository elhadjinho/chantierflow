import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";

  if (!token) {
    return NextResponse.json({ error: "Token manquant." }, { status: 400 });
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("devis")
    .select(`
      id, numero, date, statut, lignes,
      signature_nom, signe_le, lien_expire_le,
      clients(nom, entreprise, email, telephone, adresse),
      organization_id
    `)
    .eq("signature_token", token)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: "Devis introuvable ou lien invalide." },
      { status: 404 },
    );
  }

  // Récupère les infos de l'entreprise (nom, logo, coordonnées)
  const { data: settings } = await supabase
    .from("organization_settings")
    .select("nom, adresse, ville, telephone, email, couleur, identifiant_legal, numero_tva")
    .eq("organization_id", data.organization_id as string)
    .maybeSingle();

  const { data: org } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", data.organization_id as string)
    .maybeSingle();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = Array.isArray(data.clients)
    ? (data.clients as any[])[0]
    : data.clients;

  const expire = data.lien_expire_le
    ? new Date(data.lien_expire_le as string) < new Date()
    : false;

  return NextResponse.json({
    devis: {
      id:          data.id,
      numero:      data.numero,
      date:        data.date,
      statut:      data.statut,
      lignes:      Array.isArray(data.lignes) ? data.lignes : [],
      signatureNom: data.signature_nom ?? null,
      signeLe:     data.signe_le ?? null,
      lienExpire:  expire,
      client: {
        nom:       client?.entreprise || client?.nom || "",
        email:     client?.email ?? "",
        telephone: client?.telephone ?? "",
        adresse:   client?.adresse ?? "",
      },
    },
    entreprise: {
      nom:            settings?.nom || (org?.name as string) || "",
      adresse:        settings?.adresse ?? "",
      ville:          settings?.ville ?? "",
      telephone:      settings?.telephone ?? "",
      email:          settings?.email ?? "",
      couleur:        (settings?.couleur as string) || "#173D3A",
      identifiantLegal: settings?.identifiant_legal ?? "",
      numeroTVA:      settings?.numero_tva ?? "",
    },
  });
}