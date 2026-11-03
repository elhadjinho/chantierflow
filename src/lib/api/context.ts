import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "../supabase/server";

export type Role =
  | "owner"
  | "admin"
  | "manager"
  | "accountant"
  | "collaborator";

export type AuthContext = {
  supabase: SupabaseClient;
  user: User;
  organizationId: string;
  role: Role;
};

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Vérifie la session et retrouve l'entreprise active de l'utilisateur.
 * Retourne soit le contexte, soit directement une réponse d'erreur.
 */
export async function getAuthContext(): Promise<
  AuthContext | { response: NextResponse }
> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { response: jsonError("Connexion requise.", 401) };
  }

  const { data: membership, error } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Erreur de lecture de l'adhésion :", error.code);
    return { response: jsonError("Impossible de vérifier votre entreprise.", 500) };
  }

  if (!membership) {
    return {
      response: jsonError("Aucune entreprise associée à ce compte.", 404),
    };
  }

  return {
    supabase,
    user,
    organizationId: membership.organization_id as string,
    role: membership.role as Role,
  };
}

export function isResponse(
  value: AuthContext | { response: NextResponse },
): value is { response: NextResponse } {
  return "response" in value;
}

export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Texte optionnel : chaîne nettoyée ou null si vide. */
export function optionalText(value: unknown, max = 500): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const t = value.trim();
  return t === "" ? null : t.slice(0, max);
}
