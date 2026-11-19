const store = new Map<string, { count: number; reset: number }>();
 
/**
 * Vérifie si une clé dépasse la limite donnée sur la fenêtre en ms.
 * Retourne true si la requête est autorisée, false si elle est bloquée.
 *
 * Usage dans une route API :
 *   const autorisee = rateLimit(`stripe-checkout:${userId}`, 5, 60_000);
 *   if (!autorisee) return jsonError("Trop de requêtes.", 429);
 */
export function rateLimit(cle: string, limite: number, fenetreMs: number): boolean {
  const maintenant = Date.now();
 
  const entree = store.get(cle);
 
  if (!entree || maintenant > entree.reset) {
    store.set(cle, { count: 1, reset: maintenant + fenetreMs });
    return true;
  }
 
  if (entree.count >= limite) return false;
 
  entree.count++;
  return true;
}
 
// Nettoyage périodique pour éviter les fuites mémoire (si serveur long-lived)
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const maintenant = Date.now();
    for (const [cle, valeur] of store.entries()) {
      if (maintenant > valeur.reset) store.delete(cle);
    }
  }, 5 * 60 * 1000);
}
