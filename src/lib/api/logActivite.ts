// Utilitaire pour enregistrer une entrée dans le journal d'activité, depuis
// n'importe quelle route API. L'écriture est volontairement non bloquante :
// une erreur de log ne doit jamais faire échouer la requête principale.

import type { User } from "@supabase/supabase-js";
import type { createClient } from "../supabase/server";
import type { createAdminClient } from "../supabase/admin";

/** Nom d'affichage le plus simple disponible pour un utilisateur authentifié (sans aller lire profiles). */
export function nomUtilisateur(user: User): string | null {
  const meta = user.user_metadata?.full_name;
  return (typeof meta === "string" && meta) || user.email || null;
}

type SupabaseClient = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

export interface LogActiviteOptions {
  supabase: SupabaseClient;
  organizationId: string;
  userId?: string | null;
  userName?: string | null;
  action: string; // ex: "devis.cree", "facture.signee", "relance.envoyee"
  entityType?: string; // ex: "devis", "facture", "client", "chantier"
  entityId?: string;
  entityLabel?: string; // ex: "DEV-2026-0042"
  meta?: Record<string, unknown>;
}

export async function logActivite({
  supabase,
  organizationId,
  userId,
  userName,
  action,
  entityType,
  entityId,
  entityLabel,
  meta,
}: LogActiviteOptions): Promise<void> {
  try {
    await supabase.from("activity_logs").insert({
      organization_id: organizationId,
      user_id: userId ?? null,
      user_name: userName ?? null,
      action,
      entity_type: entityType ?? null,
      entity_id: entityId ?? null,
      entity_label: entityLabel ?? null,
      meta: meta ?? {},
    });
  } catch {
    // Log silencieux : ne doit jamais faire échouer la requête principale.
  }
}
