import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  optionalText,
  readJsonObject,
} from "../../../../lib/api/context";
import { CLIENT_COLUMNS, toClient } from "../../../../lib/api/clients";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  const update: Record<string, string | null> = {};

  if (body.nom !== undefined) {
    const nom = typeof body.nom === "string" ? body.nom.trim() : "";
    if (nom.length < 2 || nom.length > 150) {
      return jsonError("Le nom doit contenir entre 2 et 150 caractères.", 400);
    }
    update.nom = nom;
  }

  if (body.email !== undefined) {
    const email = optionalText(body.email, 200);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonError("Adresse e-mail invalide.", 400);
    }
    update.email = email ?? null;
  }
  if (body.entreprise !== undefined)
    update.entreprise = optionalText(body.entreprise, 150) ?? null;
  if (body.telephone !== undefined)
    update.telephone = optionalText(body.telephone, 40) ?? null;
  if (body.adresse !== undefined)
    update.adresse = optionalText(body.adresse, 300) ?? null;

  if (Object.keys(update).length === 0) {
    return jsonError("Aucune modification fournie.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (ctx.role === "accountant") {
    return jsonError("Votre rôle ne permet pas de modifier un client.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("clients")
    .update(update)
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select(CLIENT_COLUMNS)
    .maybeSingle();

  if (error) {
    console.error("Erreur modification client :", error.code);
    return jsonError("Impossible de modifier ce client.", 400);
  }
  if (!data) return jsonError("Client introuvable.", 404);

  return NextResponse.json({ client: toClient(data) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!isUuid(id)) return jsonError("Identifiant invalide.", 400);

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de supprimer un client.", 403);
  }

  const { data, error } = await ctx.supabase
    .from("clients")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    // 23503 = violation de clé étrangère : le client a des chantiers
    if (error.code === "23503") {
      return jsonError(
        "Ce client est lié à des chantiers, devis ou factures. Supprimez-les ou changez leur client d'abord.",
        409,
      );
    }
    console.error("Erreur suppression client :", error.code);
    return jsonError("Impossible de supprimer ce client.", 400);
  }
  if (!data) return jsonError("Client introuvable.", 404);

  return NextResponse.json({ success: true });
}
