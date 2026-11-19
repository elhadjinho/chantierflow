import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../../../lib/api/context";

type RouteContext = { params: Promise<{ id: string}>};

export async function GET (_request: NextRequest, {params}: RouteContext){
    const { id } = await params;
    if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

    const ctx = await getAuthContext();
    if (isResponse(ctx)) return ctx.response;

    const { data, error } = await ctx.supabase
        .from("chantiers")
        .select("token_client, partage_client, partage_avancement, partage_factures")
        .eq("id", id)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle();

    if (error || !data) return jsonError("Chantier introuvable.", 404);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const lien = `${appUrl}/client/chantier?token=${data.token_client as string}`;

    return NextResponse.json({
        actif:             data.partage_client,
        partageAvancement: data.partage_avancement,
        partageFactures:   data.partage_factures,
        lien:              data.partage_client ? lien : null,
        token:             data.token_client,
  });
}

export async function PUT(request: NextRequest, {params}: RouteContext) {
    const { id } = await params;
    if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

    const body = await readJsonObject(request);
    if (!body) return jsonError("Données invalides.", 400);

    const ctx = await getAuthContext();
    if (isResponse(ctx)) return ctx.response;

    if (!["owner", "admin", "manager"].includes(ctx.role)) {
        return jsonError("Votre rôle ne permet pas de gérer le partage.", 403);
    }

    const update: Record<string, unknown> = {};

    if (typeof body.actif === "boolean")             update.partage_client    = body.actif;
    if (typeof body.partageAvancement === "boolean") update.partage_avancement = body.partageAvancement;
    if (typeof body.partageFactures === "boolean")   update.partage_factures  = body.partageFactures;

    if (Object.keys(update).length === 0) {
        return jsonError("Aucune modification.", 400);
    }

    const { data, error } = await ctx.supabase
        .from("chantiers")
        .update(update)
        .eq("id", id)
        .eq("organization_id", ctx.organizationId)
        .select("token_client, partage_client, partage_avancement, partage_factures")
        .maybeSingle();

    if (error || !data) return jsonError("Impossible de modifier le partage.", 400);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const lien = `${appUrl}/client/chantier?token=${data.token_client as string}`;

    return NextResponse.json({
        actif:             data.partage_client,
        partageAvancement: data.partage_avancement,
        partageFactures:   data.partage_factures,
        lien:              data.partage_client ? lien : null,
    });
    
}