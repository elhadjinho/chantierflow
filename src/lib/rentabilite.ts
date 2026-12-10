// Rentabilité par chantier (fonctions pures, testables).
//
//   marge = chiffre d'affaires net HT (factures − avoirs) − coûts directs HT
//   coûts directs = dépenses du chantier + main-d'œuvre (heures pointées × taux horaire)
//
// Tout est en HT : la TVA n'est ni un revenu ni un coût pour l'entreprise.
// Ce n'est pas un résultat comptable (les frais généraux ne sont pas répartis).

import { arrondi, tauxTvaDominant } from "./acomptes";

export const SEUIL_MARGE_FAIBLE = 15;      // % de marge en dessous duquel on alerte
export const SEUIL_BUDGET_ATTENTION = 80;  // % du budget consommé
export const SEUIL_DERIVE = 25;            // points d'écart consommation − avancement

type Ligne = { quantite?: unknown; prixUnitaire?: unknown };

export type EntreesRentabilite = {
  chantiers: {
    id: string; nom: string; clientNom?: string; budget: number; avancement: number; statut: string;
  }[];
  factures: { id: string; chantierId: string | null; montant: number; lignes: unknown }[];
  avoirs: { factureId: string; montant: number }[];
  paiements: { factureId: string; montant: number }[];
  depenses: {
    chantierId: string; montant: number; montantHt: number; montantTtc: number; tauxTva: number;
  }[];
  pointages: { chantierId: string; heures: number; tauxHoraire: number }[];
  devis: { chantierId: string | null; statut: string; lignes: unknown }[];
};

export type Alerte = { niveau: "danger" | "attention"; message: string };
export type NiveauRentabilite = "perte" | "faible" | "bon" | "inconnu";

export type RentabiliteChantier = {
  id: string;
  nom: string;
  clientNom: string;
  statut: string;
  budget: number;
  avancement: number;
  caNetHt: number;
  coutDepenses: number;
  coutMainOeuvre: number;
  coutTotal: number;
  marge: number;
  margePct: number | null;
  encaisse: number;
  resteAEncaisser: number;
  heures: number;
  heuresSansTaux: number;
  consommationPct: number | null;
  devisEnAttenteHt: number;
  niveau: NiveauRentabilite;
  alertes: Alerte[];
};

export type TotauxRentabilite = {
  caNetHt: number; coutTotal: number; marge: number; margePct: number | null;
  encaisse: number; resteAEncaisser: number; nbEnPerte: number; nbAvecAlerte: number;
};

export const totalHtLignes = (lignes: unknown): number =>
  arrondi(
    (Array.isArray(lignes) ? (lignes as Ligne[]) : []).reduce(
      (s, l) => s + (Number(l?.quantite) || 0) * (Number(l?.prixUnitaire) || 0),
      0,
    ),
  );

const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const pct = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} %`;

function somme<T>(liste: T[] | undefined, valeur: (x: T) => number): number {
  return arrondi((liste ?? []).reduce((s, x) => s + valeur(x), 0));
}

export function calculerRentabilite(e: EntreesRentabilite): {
  chantiers: RentabiliteChantier[];
  totaux: TotauxRentabilite;
} {
  const parChantier = <T extends { chantierId: string | null }>(liste: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of liste) {
      if (!x.chantierId) continue;
      m.set(x.chantierId, [...(m.get(x.chantierId) ?? []), x]);
    }
    return m;
  };
  const facturesParChantier = parChantier(e.factures);
  const depensesParChantier = parChantier(e.depenses);
  const pointagesParChantier = parChantier(e.pointages);
  const devisParChantier = parChantier(e.devis);

  const avoirsParFacture = new Map<string, number>();
  for (const a of e.avoirs) avoirsParFacture.set(a.factureId, (avoirsParFacture.get(a.factureId) ?? 0) + a.montant);
  const paiementsParFacture = new Map<string, number>();
  for (const p of e.paiements) paiementsParFacture.set(p.factureId, (paiementsParFacture.get(p.factureId) ?? 0) + p.montant);

  const chantiers = e.chantiers.map((c): RentabiliteChantier => {
    // --- Chiffre d'affaires : HT des factures, moins les avoirs convertis en HT.
    const factures = facturesParChantier.get(c.id) ?? [];
    let factureHt = 0;
    let avoirsHt = 0;
    let encaisse = 0;
    let resteAEncaisser = 0;
    for (const f of factures) {
      const taux = tauxTvaDominant(f.lignes);
      const ht = totalHtLignes(f.lignes) || arrondi(f.montant / (1 + taux / 100));
      const avoirTtc = avoirsParFacture.get(f.id) ?? 0;
      const paye = paiementsParFacture.get(f.id) ?? 0;
      factureHt += ht;
      avoirsHt += arrondi(avoirTtc / (1 + taux / 100));
      encaisse += paye;
      resteAEncaisser += Math.max(0, arrondi(f.montant - avoirTtc - paye));
    }
    const caNetHt = arrondi(factureHt - avoirsHt);

    // --- Coûts directs.
    const coutDepenses = somme(depensesParChantier.get(c.id), (d) => {
      if (d.montantHt > 0) return d.montantHt;
      const ttc = d.montantTtc > 0 ? d.montantTtc : d.montant;
      return ttc / (1 + (d.tauxTva || 0) / 100);
    });
    const pointages = pointagesParChantier.get(c.id) ?? [];
    const coutMainOeuvre = somme(pointages, (p) => p.heures * p.tauxHoraire);
    const heures = somme(pointages, (p) => p.heures);
    const heuresSansTaux = somme(pointages.filter((p) => !(p.tauxHoraire > 0)), (p) => p.heures);
    const coutTotal = arrondi(coutDepenses + coutMainOeuvre);

    const marge = arrondi(caNetHt - coutTotal);
    const margePct = caNetHt > 0 ? Math.round((marge / caNetHt) * 1000) / 10 : null;
    const consommationPct = c.budget > 0 ? Math.round((coutTotal / c.budget) * 1000) / 10 : null;
    const devisEnAttenteHt = somme(
      (devisParChantier.get(c.id) ?? []).filter((d) => d.statut === "Envoyé" || d.statut === "Brouillon"),
      (d) => totalHtLignes(d.lignes),
    );

    // --- Niveau et alertes.
    const niveau: NiveauRentabilite =
      margePct === null ? "inconnu" : marge < 0 ? "perte" : margePct < SEUIL_MARGE_FAIBLE ? "faible" : "bon";

    const alertes: Alerte[] = [];
    if (niveau === "perte") {
      alertes.push({ niveau: "danger", message: `Chantier en perte : ${euro(marge)} de marge.` });
    } else if (niveau === "faible") {
      alertes.push({ niveau: "attention", message: `Marge faible : ${pct(margePct as number)} (seuil ${SEUIL_MARGE_FAIBLE} %).` });
    } else if (niveau === "inconnu" && coutTotal > 0) {
      alertes.push({ niveau: "attention", message: `${euro(coutTotal)} de coûts mais aucune facture.` });
    }

    if (consommationPct !== null) {
      if (coutTotal > c.budget) {
        alertes.push({ niveau: "danger", message: `Budget dépassé de ${euro(coutTotal - c.budget)} (${pct(consommationPct)} consommés).` });
      } else if (consommationPct >= SEUIL_BUDGET_ATTENTION) {
        alertes.push({ niveau: "attention", message: `${pct(consommationPct)} du budget déjà consommés.` });
      }
      if (
        c.statut === "En cours" &&
        coutTotal <= c.budget &&
        consommationPct - c.avancement >= SEUIL_DERIVE
      ) {
        alertes.push({
          niveau: "attention",
          message: `Le budget part plus vite que l'avancement : ${pct(consommationPct)} consommés pour ${c.avancement} % d'avancement.`,
        });
      }
    }
    if (heuresSansTaux > 0) {
      alertes.push({
        niveau: "attention",
        message: `${String(heuresSansTaux).replace(".", ",")} h pointées sans taux horaire : la main-d'œuvre est sous-estimée, la marge surévaluée.`,
      });
    }

    return {
      id: c.id, nom: c.nom, clientNom: c.clientNom ?? "", statut: c.statut,
      budget: c.budget, avancement: c.avancement,
      caNetHt, coutDepenses, coutMainOeuvre, coutTotal, marge, margePct,
      encaisse: arrondi(encaisse), resteAEncaisser: arrondi(resteAEncaisser),
      heures, heuresSansTaux, consommationPct, devisEnAttenteHt, niveau, alertes,
    };
  });

  // Les chantiers à traiter en premier : pertes, puis marges faibles, puis le reste.
  const rang: Record<NiveauRentabilite, number> = { perte: 0, faible: 1, inconnu: 2, bon: 3 };
  chantiers.sort((a, b) => rang[a.niveau] - rang[b.niveau] || a.marge - b.marge || a.nom.localeCompare(b.nom, "fr"));

  const caNetHt = somme(chantiers, (c) => c.caNetHt);
  const coutTotal = somme(chantiers, (c) => c.coutTotal);
  const marge = arrondi(caNetHt - coutTotal);
  return {
    chantiers,
    totaux: {
      caNetHt, coutTotal, marge,
      margePct: caNetHt > 0 ? Math.round((marge / caNetHt) * 1000) / 10 : null,
      encaisse: somme(chantiers, (c) => c.encaisse),
      resteAEncaisser: somme(chantiers, (c) => c.resteAEncaisser),
      nbEnPerte: chantiers.filter((c) => c.niveau === "perte").length,
      nbAvecAlerte: chantiers.filter((c) => c.alertes.length > 0).length,
    },
  };
}
