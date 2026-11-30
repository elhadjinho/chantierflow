import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "../../../../lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim() ?? "";

  if (!token || token.length > 512) {
    return NextResponse.json({ error: "Lien invalide." }, { status: 400 });
  }

  try {
    // Public access is granted only through possession of the unguessable signature token.
    // The service-role client is used server-side and only the fields needed by the signing page are selected.
    const supabase = createAdminClient();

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
      if (error) console.error("Erreur lecture devis public :", error.message);
      return NextResponse.json(
        { error: "Devis introuvable ou lien invalide." },
        { status: 404 },
      );
    }

    const [{ data: settings, error: settingsError }, { data: org, error: orgError }] =
      await Promise.all([
        supabase
          .from("organization_settings")
          .select("nom, adresse, ville, telephone, email, couleur, identifiant_legal, numero_tva")
          .eq("organization_id", data.organization_id as string)
          .maybeSingle(),
        supabase
          .from("organizations")
          .select("name")
          .eq("id", data.organization_id as string)
          .maybeSingle(),
      ]);

    if (settingsError || orgError) {
      console.error("Erreur lecture informations entreprise :", settingsError ?? orgError);
      return NextResponse.json(
        { error: "Impossible de charger les informations du devis." },
        { status: 500 },
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client = Array.isArray(data.clients)
      ? (data.clients as any[])[0]
      : data.clients;

    const expire = data.lien_expire_le
      ? new Date(data.lien_expire_le as string) < new Date()
      : false;

    return NextResponse.json(
      {
        devis: {
          id: data.id,
          numero: data.numero,
          date: data.date,
          statut: data.statut,
          lignes: Array.isArray(data.lignes) ? data.lignes : [],
          signatureNom: data.signature_nom ?? null,
          signeLe: data.signe_le ?? null,
          lienExpire: expire,
          client: {
            nom: client?.entreprise || client?.nom || "",
            email: client?.email ?? "",
            telephone: client?.telephone ?? "",
            adresse: client?.adresse ?? "",
          },
        },
        entreprise: {
          nom: settings?.nom || (org?.name as string) || "",
          adresse: settings?.adresse ?? "",
          ville: settings?.ville ?? "",
          telephone: settings?.telephone ?? "",
          email: settings?.email ?? "",
          couleur: (settings?.couleur as string) || "#0F172A",
          identifiantLegal: settings?.identifiant_legal ?? "",
          numeroTVA: settings?.numero_tva ?? "",
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, private",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    console.error("Erreur API devis public :", error);
    return NextResponse.json(
      { error: "Impossible de charger ce devis." },
      { status: 500 },
    );
  }
}