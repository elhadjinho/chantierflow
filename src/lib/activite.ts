// Logique pure d'affichage du journal d'activité (libellés, icônes, dates
// relatives) : séparée de la page pour rester testable sans rendu React.

export const LIBELLES_ACTION: Record<string, string> = {
  "devis.cree": "Devis créé",
  "devis.modifie": "Devis modifié",
  "devis.statut_modifie": "Statut du devis modifié",
  "devis.signe": "Devis signé par le client",
  "devis.supprime": "Devis supprimé",
  "facture.creee": "Facture créée",
  "facture.signee": "Facture accusée réception par le client",
  "paiement.enregistre": "Paiement enregistré",
  "relance.envoyee": "Relance envoyée",
  "client.cree": "Client ajouté",
  "chantier.cree": "Chantier créé",
};

/** Libellé lisible d'une action du journal ; retombe sur l'action brute si elle n'est pas connue. */
export function libelleAction(action: string): string {
  return LIBELLES_ACTION[action] ?? action.replace(".", " · ");
}

export type CategorieIcone = "signature" | "paiement" | "relance" | "suppression" | "creation" | "type" | "defaut";

/** Catégorie d'icône à afficher pour une action donnée (la page associe ensuite l'icône Lucide). */
export function categorieIcone(action: string): CategorieIcone {
  if (action.endsWith(".signe") || action.endsWith(".signee")) return "signature";
  if (action.startsWith("paiement.")) return "paiement";
  if (action.startsWith("relance.")) return "relance";
  if (action.endsWith(".supprime") || action.endsWith(".supprimee")) return "suppression";
  if (action.endsWith(".cree") || action.endsWith(".creee")) return "creation";
  return "type";
}

/** Date relative lisible ("à l'instant", "il y a 3 h"...), ou la date complète au-delà d'une semaine. */
export function formatRelatif(iso: string, maintenant: number = Date.now()): string {
  const date = new Date(iso);
  const diffMs = maintenant - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "à l'instant";
  if (diffMin < 60) return `il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `il y a ${diffH} h`;
  const diffJ = Math.floor(diffH / 24);
  if (diffJ < 7) return `il y a ${diffJ} j`;
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

/** Clé de regroupement par jour (date complète en français) pour une entrée du journal. */
export function cleJour(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export type EntreeActivite = {
  id: string;
  userName: string | null;
  action: string;
  entityType: string | null;
  entityLabel: string | null;
  createdAt: string;
};

/** Filtre une liste d'entrées par type d'entité et par texte libre (label, auteur, libellé d'action). */
export function filtrerActivite(
  entrees: EntreeActivite[],
  filtreType: string,
  recherche: string,
): EntreeActivite[] {
  const terme = recherche.trim().toLowerCase();
  return entrees.filter((e) => {
    const correspondType = filtreType === "tous" || e.entityType === filtreType;
    const correspondRecherche =
      !terme ||
      (e.entityLabel ?? "").toLowerCase().includes(terme) ||
      (e.userName ?? "").toLowerCase().includes(terme) ||
      libelleAction(e.action).toLowerCase().includes(terme);
    return correspondType && correspondRecherche;
  });
}

/** Regroupe une liste d'entrées (déjà triées, plus récentes en premier) par jour calendaire. */
export function grouperParJour(entrees: EntreeActivite[]): [string, EntreeActivite[]][] {
  const parJour = new Map<string, EntreeActivite[]>();
  for (const e of entrees) {
    const cle = cleJour(e.createdAt);
    if (!parJour.has(cle)) parJour.set(cle, []);
    parJour.get(cle)!.push(e);
  }
  return Array.from(parJour.entries());
}
