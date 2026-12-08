export const ACOMPTE_SELECT =
  "id, facture_id, numero, type, description, pourcentage, montant_ht, taux_tva, montant_ttc, statut, date";

export type AcompteRow = {
  id: string;
  facture_id: string;
  numero: string;
  type: string;
  description: string | null;
  pourcentage: number | string | null;
  montant_ht: number | string;
  taux_tva: number | string;
  montant_ttc: number | string;
  statut: string;
  date: string;
};

export function toAcompte(row: AcompteRow) {
  return {
    id:          row.id,
    factureId:   row.facture_id,
    numero:      row.numero,
    type:        row.type,
    description: row.description ?? "",
    pourcentage: row.pourcentage === null ? null : Number(row.pourcentage),
    montantHt:   Number(row.montant_ht) || 0,
    tauxTva:     Number(row.taux_tva) || 0,
    montantTtc:  Number(row.montant_ttc) || 0,
    statut:      row.statut,
    date:        row.date,
  };
}

export const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
