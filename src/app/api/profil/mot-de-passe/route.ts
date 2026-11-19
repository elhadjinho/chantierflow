import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError, readJsonObject } from "../../../../lib/api/context";

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const mdp = typeof body.motDePasse === "string" ? body.motDePasse : "";
  if (mdp.length < 8) {
    return jsonError("Le mot de passe doit contenir au moins 8 caractères.", 400);
  }
  if (mdp.length > 72) {
    return jsonError("Le mot de passe est trop long.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { error } = await ctx.supabase.auth.updateUser({ password: mdp });

  if (error) {
    console.error("Erreur changement mot de passe :", error.message);
    return jsonError("Impossible de modifier le mot de passe.", 400);
  }

  return NextResponse.json({ success: true });
}