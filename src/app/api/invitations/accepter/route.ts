import { NextResponse , type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";
import { messageRpc } from "../../../../lib/api/documents";


export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DonnÃ©es invalides." }, { status: 400 });
  }

  const token = typeof (body as Record<string, unknown>).token === "string"
    ? ((body as Record<string, unknown>).token as string).trim()
    : "";

  if (!token) {
    return NextResponse.json({ error: "Token manquant." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("accepter_invitation", {
    p_token: token,
  });

  if (error) {
    console.error("Erreur acceptation invitation :", error.code, error.message);
    return NextResponse.json(
      { error: messageRpc(error, "Invitation invalide ou expirÃ©e.") },
      { status: 400 },
    );
  }

  return NextResponse.json({ success: true, ...data });
}