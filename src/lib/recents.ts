// Logique pure de la liste des « accès récents » affichée dans la sidebar et
// dans la palette de commandes. Le stockage (localStorage) reste côté
// composant ; cette fonction ne fait que calculer la nouvelle liste.

export type RecentItem = { href: string; label: string; ts: number };

export const MAX_RECENTS = 6;

/**
 * Ajoute (ou remonte en tête si déjà présent) un élément dans la liste des
 * accès récents, sans doublon, plafonnée à MAX_RECENTS éléments.
 */
export function ajouterRecent(
  liste: RecentItem[],
  item: { href: string; label: string },
  maintenant: number = Date.now(),
): RecentItem[] {
  if (!item.href) return liste;
  const sansDoublon = liste.filter((r) => r.href !== item.href);
  return [{ href: item.href, label: item.label, ts: maintenant }, ...sansDoublon].slice(
    0,
    MAX_RECENTS,
  );
}

/** Valide la forme d'une valeur lue depuis localStorage avant de l'utiliser. */
export function parseRecents(value: unknown): RecentItem[] {
  if (!Array.isArray(value)) return [];
  const liste: RecentItem[] = [];
  for (const brut of value) {
    if (
      brut &&
      typeof brut === "object" &&
      typeof (brut as Record<string, unknown>).href === "string" &&
      typeof (brut as Record<string, unknown>).label === "string"
    ) {
      const ts = (brut as Record<string, unknown>).ts;
      liste.push({
        href: (brut as Record<string, unknown>).href as string,
        label: (brut as Record<string, unknown>).label as string,
        ts: typeof ts === "number" ? ts : 0,
      });
    }
  }
  return liste.slice(0, MAX_RECENTS);
}
