import { type NextRequest } from "next/server";

import {
    getAuthContext,
    isResponse,
    isUuid,
    jsonError
} from "../../../../lib/api/context";

type RouteContext = { params: Promise<{ id: string}>};

export async function DELETE(_request: NextRequest, { params} : RouteContext){
    const { id} = await params;

    if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

    const ctx = await getAuthContext();
    if (isResponse(ctx)) return ctx.response;

    if (!["owner", "admin"].includes(ctx.role)) {
        return jsonError("Seul un propriétaire ou administrateur peut supprimer un avoir.", 403);
    }

    const { data, error } = await ctx.supabase
        .from("avoirs")
        .delete()
        .eq("id", id)
        .eq("organization_id", ctx.organizationId)
        .select("id")
        .maybeSingle();

    if (error) {
        console.error("Erreur suppression avoir :", error.code);
        return jsonError("Impossible de supprimer cet avoir.", 400);
    }
    if (!data) return jsonError("Avoir introuvable.", 404);

    return Response.json({ success: true });
}
