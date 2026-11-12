import { type NextRequest } from "next/server";

import { getAuthContext, isResponse, isUuid, jsonError, readJsonObject } from "../../../../lib/api/context";

type RouteContext = { params: Promise<{memberId: string}>};

export async function PATCH(request: NextRequest, { params }: RouteContext){
    const { memberId } = await params;
    if(!isUuid(memberId)) return jsonError("Identifiant invalide.", 400);

    const body = await readJsonObject(request);
    if (!body) return jsonError("Données invalides.",400);

    const role = body.role;
    if(typeof role !== "string" || !["admin", "manager", "accountant", "collaborator"].includes(role)){
        return jsonError("Rôle invalide.",400)
    }

    const ctx = await getAuthContext();
    if(isResponse(ctx)) return ctx.response;

    if(!["owner", "admin"].includes(ctx.role)) {
        return jsonError("Seul un propriétaire ou un administrateur peut modifier les rôles.", 403)
    }

    const { data: cible } = await ctx.supabase
        .from("organization_members")
        .select("role, user_id")
        .eq("id", memberId)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle();
    if (!cible) return jsonError("Membre introuvable.",404);
    if(cible.role === "owner") return jsonError("Le propriétaire ne peut pas être retiré.", 403);
    if (cible.user_id === ctx.user.id) return jsonError("Vous ne pouvez pas vous retirer vous-même.", 403);

    const {error} = await ctx.supabase
        .from("organization_members")
        .delete()
        .eq("id", memberId)
        .eq("organization_id", ctx.organizationId)
    if (error) {
        console.error("Erreur suppression membre :", error.code);
        return jsonError("Impossible de retirer ce membre.", 400)
    }

    return Response.json({ success: true});

    


}