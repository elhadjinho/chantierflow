// Règles des notifications (fonctions pures, testables).

type Materiau = {
  stock_actuel: number | string | null;
  seuil_alerte: number | string | null;
};

/** Matériaux dont le stock est au niveau du seuil d'alerte ou en dessous (seuil > 0 uniquement). */
export function stocksSousSeuil<T extends Materiau>(materiaux: T[] | null | undefined): T[] {
  return (materiaux ?? []).filter((m) => {
    const seuil = Number(m.seuil_alerte);
    return seuil > 0 && Number(m.stock_actuel) <= seuil;
  });
}
