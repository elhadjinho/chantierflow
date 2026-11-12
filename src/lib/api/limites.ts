import { PLANS, type NomPlan } from "../stripe";
import type { createClient } from "../supabase/server";
import { jsonError } from "../api/context";

type Table = "clients" | "chantiers" | "devis" | "factures" | "organization_members";
type LimiteCle = keyof typeof PLANS.gratuit.limites;
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
const TABLE_VERS_LIMITE: Partial<Record<Table, LimiteCle>> = {
  clients: "clients",
  chantiers: "chantiers",
  devis: "devis",
  factures: "factures",
  organization_members: "membres",
};

const MESSAGES: Record<LimiteCle, string> = {
  clients: "clients",
  chantiers: "chantiers actifs",
  devis: "devis",
  factures: "factures",
  membres: "membres d'équipe",
};

export async function verifierLimite(
  supabase: SupabaseClient,
  organizationId: string,
  table: Table,
): Promise<ReturnType<typeof jsonError> | null> {
  // Récupère le plan de l'organisation.
  const { data: org } = await supabase
    .from("organizations")
    .select("plan, essai_termine_le")
    .eq("id", organizationId)
    .single();

  const plan = (org?.plan ?? "gratuit") as NomPlan;

  // Pendant l'essai, on applique les limites du plan Pro.
  const essaiActif =
    org?.essai_termine_le &&
    new Date(org.essai_termine_le as string) > new Date();

  const planEffectif: NomPlan = essaiActif && plan === "gratuit" ? "pro" : plan;

  const limiteCle = TABLE_VERS_LIMITE[table];
  if (!limiteCle) return null;

  const limite = PLANS[planEffectif].limites[limiteCle];
  if (limite === Infinity) return null;

  // Compte les enregistrements existants.
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId);

  if (error || count === null) return null;

  if (count >= limite) {
    return jsonError(
      `Limite atteinte : votre plan ${planEffectif === "gratuit" ? "gratuit" : planEffectif} permet ${limite} ${MESSAGES[limiteCle]}. Passez à un plan supérieur dans Abonnement.`,
      403,
    );
  }

  return null;
}