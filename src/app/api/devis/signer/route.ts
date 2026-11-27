import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  }

  const values = body as Record<string, unknown>;
  const token = typeof values.token === "string" ? values.token.trim() : "";
  const nom = typeof values.nom === "string" ? values.nom.trim() : "";

  if (!token) {
    return NextResponse.json({ error: "Token manquant." }, { status: 400 });
  }
  if (token.length > 512) {
    return NextResponse.json({ error: "Lien de signature invalide." }, { status: 400 });
  }
  if (!nom || nom.length < 2 || nom.length > 160) {
    return NextResponse.json(
      { error: "Votre nom complet est requis (2 à 160 caractères)." },
      { status: 400 },
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "";

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("signer_devis", {
    p_token: token,
    p_nom: nom,
    p_ip: ip,
  });

  if (error) {
    console.error("Erreur signature devis :", error.code, error.message);
    return NextResponse.json(
      { error: "Impossible de signer ce devis. Le lien est peut-être invalide ou expiré." },
      { status: 400 },
    );
  }

  return NextResponse.json({ success: true, ...data });
}
