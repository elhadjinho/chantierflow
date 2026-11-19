import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../../lib/api/context";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export async function DELETE() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  // 1. Anonymise les données et supprime les entreprises orphelines
  const { error: rpcError } = await ctx.supabase.rpc("supprimer_mon_compte");
  if (rpcError) {
    console.error("Erreur suppression compte :", rpcError.message);
    return jsonError("Impossible de supprimer le compte.", 500);
  }

  // 2. Supprime l'utilisateur dans Supabase Auth (nécessite la clé service)
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (serviceKey && supabaseUrl) {
    const adminClient = createAdminClient(supabaseUrl, serviceKey);
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(
      ctx.user.id,
    );
    if (deleteError) {
      console.error("Erreur suppression Auth :", deleteError.message);
      // On continue quand même ? les données sont anonymisées
    }
  }

  // 3. Déconnecte l'utilisateur
  await ctx.supabase.auth.signOut();

  return NextResponse.json({ success: true });
}