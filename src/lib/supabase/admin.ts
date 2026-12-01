// Client Supabase avec la clé service_role : CONTOURNE la sécurité (RLS).
// À utiliser uniquement côté serveur, pour des tâches sans session utilisateur
// (webhook Stripe) ou réservées au système (écriture de l'abonnement).
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquante. Vérifie .env.local.",
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
