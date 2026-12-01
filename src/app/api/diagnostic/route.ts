import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
import {
  verifierEnvironnement,
  verifierParametres,
  verifierSchema,
  type Check,
  type SchemaDiagnostic,
} from "../../../lib/diagnostic";

// Contrôle de configuration, réservé aux propriétaires et administrateurs.
// Ne renvoie jamais de valeur de variable d'environnement : seulement des noms et des états.
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin"].includes(ctx.role)) {
    return jsonError("Réservé aux propriétaires et aux administrateurs.", 403);
  }

  const checks: Check[] = [
    { label: "Connexion Supabase et entreprise", statut: "ok", detail: `Rôle : ${ctx.role}` },
  ];

  const { data: parametres } = await ctx.supabase
    .from("organization_settings")
    .select("nom, identifiant_legal, iban")
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  checks.push(verifierParametres(parametres));

  checks.push(...verifierEnvironnement(process.env, process.env.NODE_ENV === "production"));

  const { data: schema, error } = await ctx.supabase.rpc("diagnostic_schema");
  if (error) console.error("Erreur diagnostic_schema :", error.code);
  checks.push(...verifierSchema(error ? null : (schema as SchemaDiagnostic)));

  return NextResponse.json({ checks });
}
