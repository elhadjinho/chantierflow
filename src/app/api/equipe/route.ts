import { NextRequest, NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError, readJsonObject } from "../../../lib/api/context";
import { messageRpc } from "../../../lib/api/documents";
import { json } from "stream/consumers";
import { verifierLimite } from "../../../lib/api/limites";
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("organization_members")
    .select("id, user_id, role, created_at")
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Erreur lecture membres :", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    return jsonError("Impossible de charger l'équipe.", 500);
  }

  const membres = (data ?? []).map((m) => ({
    id: m.id,
    userId: m.user_id,
    role: m.role,
    createdAt: m.created_at,
    fullName: null,
    avatarUrl: null,
    isCurrentUser: m.user_id === ctx.user.id,
  }));

  return NextResponse.json({ membres });
}

export async function POST(request:NextRequest) {
    const body = await readJsonObject(request);
    if(!body) return jsonError("Données invalides :", 400);

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonError("Adresse e-mail invalide.", 400);
    }

    // L'interface envoie « collaborateur » ; la base utilise « collaborator ».
    const roleBrut = typeof body.role === "string" ? body.role : "collaborator";
    const role = roleBrut === "collaborateur" ? "collaborator" : roleBrut;
    if(!["admin", "manager", "accountant", "collaborator"].includes(role)){
        return jsonError("Rôle invalide.",400);
    }
    const ctx = await getAuthContext();
    if(isResponse(ctx)) return ctx.response;
    const limite = await verifierLimite(ctx.supabase, ctx.organizationId, "organization_members");
    if (limite) return limite;

    if(!["owner","admin"].includes(ctx.role)){
        return jsonError("Seul un propriétaire ou un administrateur peut inviter des membres", 400)
    }

    const {data: invId, error} = await ctx.supabase.rpc("inviter_membre",{
        p_org: ctx.organizationId,
        p_email: email,
        p_role: role,
    });

    if (error) {
        console.error("Erreur invitation :", error.code, error.message);
        return jsonError(messageRpc(error, "Impossible d'envoyer l'invitation."), 400);

    }

    const { data: inv } = await ctx.supabase
        .from("invitations")
        .select("token, email, role, expires_at")
        .eq("id", invId)
        .single();

    return NextResponse.json({invitation: inv}, {status: 201});
}