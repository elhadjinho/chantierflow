export const CLIENT_COLUMNS =
  "id, organization_id, nom, entreprise, email, telephone, adresse";

type ClientRow = {
  id: string;
  organization_id: string;
  nom: string;
  entreprise: string | null;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
};

// Le frontend manipule des chaînes (jamais null).
export function toClient(row: ClientRow) {
  return {
    id: row.id,
    organization_id: row.organization_id,
    nom: row.nom,
    entreprise: row.entreprise ?? "",
    email: row.email ?? "",
    telephone: row.telephone ?? "",
    adresse: row.adresse ?? "",
  };
}
