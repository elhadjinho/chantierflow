import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError, readJsonObject } from "../../../lib/api/context";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("profiles")
    .select("full_name, avatar_url, created_at")
    .eq("id", ctx.user.id)
    .maybeSingle();

  if (error) return jsonError("Impossible de charger le profil.", 500);

  return NextResponse.json({
    profil: {
      id:        ctx.user.id,
      email:     ctx.user.email ?? "",
      fullName:  data?.full_name ?? "",
      avatarUrl: data?.avatar_url ?? null,
      createdAt: data?.created_at ?? "",
    },
  });
}

export async function PATCH(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const update: Record<string, string> = {};

  if (typeof body.fullName === "string") {
    const nom = body.fullName.trim();
    if (nom.length > 100) return jsonError("Nom trop long (100 caractères max).", 400);
    update.full_name = nom;
  }

  if (typeof body.avatarUrl === "string") {
    update.avatar_url = body.avatarUrl.trim().slice(0, 500);
  }

  if (Object.keys(update).length === 0) {
    return jsonError("Aucune modification.", 400);
  }

  const { error } = await ctx.supabase
    .from("profiles")
    .update(update)
    .eq("id", ctx.user.id);

  if (error) return jsonError("Impossible de mettre à jour le profil.", 500);

  // Met aussi à jour les métadonnées Auth si le nom change
  if (update.full_name) {
    await ctx.supabase.auth.updateUser({
      data: { full_name: update.full_name },
    });
  }

  return NextResponse.json({ success: true });
}