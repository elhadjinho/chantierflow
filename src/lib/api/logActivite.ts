// Utilitaire pour logger une action depuis n'importe quelle route API
// Appel non bloquant : les erreurs de log ne font pas �chouer la requ�te principale.
 
import type { createClient } from "../supabase/server";
 
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
 
interface LogOptions {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  userName?: string;
  action: string;             // ex: "devis.cr��", "facture.envoy�e", "client.supprim�"
  entityType?: string;        // ex: "devis"
  entityId?: string;
  entityLabel?: string;       // ex: "DEV-0042"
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
}: LogOptions): Promise<void> {
  try {
    await supabase.from("activity_logs").insert({
      organization_id: organizationId,
      user_id: userId,
      user_name: userName ?? null,
      action,
      entity_type: entityType ?? null,
      entity_id: entityId ?? null,
      entity_label: entityLabel ?? null,
      meta: meta ?? {},
    });
  } catch {
    // Log silencieux ? ne pas faire �chouer la requ�te principale
  }
}
 
// ?? Usage dans une route ??????????????????????????????????????????????????????
// Exemple dans /api/devis/route.ts apr�s cr�ation :
//
// await logActivite({
//   supabase: ctx.supabase,
//   organizationId: ctx.organizationId,
//   userId: ctx.user.id,
//   action: "devis.cr��",
//   entityType: "devis",
//   entityId: data.id,
//   entityLabel: data.numero,
// });
 
