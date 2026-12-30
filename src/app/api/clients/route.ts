import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  jsonError,
  optionalText,
  readJsonObject,
} from "../../../lib/api/context";
import { CLIENT_COLUMNS, toClient } from "../../../lib/api/clients";
import { logActivite, nomUtilisateur } from "../../../lib/api/logActivite";

export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("clients")
    .select(CLIENT_COLUMNS)
    .eq("organization_id", ctx.organizationId)
    .order("nom", { ascending: true });

  if (error) {
    console.error("Erreur lecture clients :", error.code);
    return jsonError("Impossible de charger les clients.", 500);
  }

  return NextResponse.json({ clients: (data ?? []).map(toClient) });
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const nom = typeof body.nom === "string" ? body.nom.trim() : "";
  if (nom.length < 2 || nom.length > 150) {
    return jsonError("Le nom doit contenir entre 2 et 150 caractères.", 400);
  }

  const email = optionalText(body.email, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Adresse e-mail invalide.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas d'ajouter un client.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("clients")
    .insert({
      organization_id: ctx.organizationId,
      nom,
      entreprise: optionalText(body.entreprise, 150) ?? null,
      email: email ?? null,
      telephone: optionalText(body.telephone, 40) ?? null,
      adresse: optionalText(body.adresse, 300) ?? null,
    })
    .select(CLIENT_COLUMNS)
    .single();

  if (error) {
    console.error("Erreur création client :", error.code);
    return jsonError("Impossible d'ajouter ce client.", 400);
  }

  void logActivite({
    supabase: ctx.supabase,
    organizationId: ctx.organizationId,
    userId: ctx.user.id,
    userName: nomUtilisateur(ctx.user),
    action: "client.cree",
    entityType: "client",
    entityId: data.id as string,
    entityLabel: nom,
  });

  return NextResponse.json({ client: toClient(data) }, { status: 201 });
}
