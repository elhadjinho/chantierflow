/**
 * Lit TOUTES les lignes d'une requête Supabase, page par page.
 * Sans cela, une requête s'arrête silencieusement à 1 000 lignes (limite de l'API) et
 * les totaux calculés dessus seraient faux dès qu'une entreprise a beaucoup de données.
 *
 * `page(debut, fin)` doit lancer la requête (triée de façon stable) sur cette tranche.
 */
export async function lireTout<T>(
  page: (debut: number, fin: number) => PromiseLike<{ data: T[] | null; error: { code?: string } | null }>,
  taille = 1000,
  pagesMax = 50,
): Promise<{ data: T[]; error: { code?: string } | null }> {
  const lignes: T[] = [];
  for (let i = 0; i < pagesMax; i++) {
    const { data, error } = await page(i * taille, i * taille + taille - 1);
    if (error) return { data: [], error };
    const recu = data ?? [];
    lignes.push(...recu);
    if (recu.length < taille) break;
  }
  return { data: lignes, error: null };
}
