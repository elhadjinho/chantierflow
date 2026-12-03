import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Noms affichables des membres d'une entreprise (user_id → nom).
 * `organization_members` ne contient pas le nom : il vient de `profiles`
 * (lisible par les membres d'une même entreprise grâce à la politique RLS).
 */
export async function nomsMembres(
  supabase: SupabaseClient,
  organizationId: string,
  userIds?: string[],
): Promise<Map<string, string>> {
  let requete = supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId);
  if (userIds && userIds.length > 0) requete = requete.in("user_id", userIds);

  const { data: membres } = await requete;
  const ids = (membres ?? []).map((m: { user_id: string }) => m.user_id);
  const noms = new Map<string, string>(ids.map((id) => [id, "Membre"]));
  if (ids.length === 0) return noms;

  const { data: profils } = await supabase.from("profiles").select("id, full_name").in("id", ids);
  for (const p of (profils ?? []) as { id: string; full_name: string | null }[]) {
    if (p.full_name?.trim()) noms.set(p.id, p.full_name.trim());
  }
  return noms;
}
