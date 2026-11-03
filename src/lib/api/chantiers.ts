import {
  isUuid,
  optionalText,
} from "./context";

export const STATUTS_CHANTIER = [
  "A planifier",
  "En cours",
  "En pause",
  "Terminer",
  "Annuler",
] as const;

export type StatutChantier = (typeof STATUTS_CHANTIER)[number];

export const CHANTIER_SELECT =
  "id, nom, client_id, adresse, date_debut, date_fin, budget, avancement, statut, description, created_at, clients(nom, entreprise)";

type ChantierRow = {
  id: string;
  nom: string;
  client_id: string | null;
  adresse: string | null;
  date_debut: string | null;
  date_fin: string | null;
  budget: number | string;
  avancement: number;
  statut: string;
  description: string | null;
  created_at: string;
  // Selon la version des types, la jointure peut être un objet ou un tableau
  clients?:
    | { nom: string; entreprise: string | null }
    | { nom: string; entreprise: string | null }[]
    | null;
};

/** Transforme une ligne SQL au format attendu par la page chantiers. */
export function toChantier(row: ChantierRow) {
  const client = Array.isArray(row.clients) ? row.clients[0] : row.clients;

  return {
    id: row.id,
    nom: row.nom,
    clientId: row.client_id ?? "",
    clientNom: client ? client.entreprise || client.nom : "",
    adresse: row.adresse ?? "",
    dateDebut: row.date_debut ?? "",
    dateFin: row.date_fin ?? "",
    budget: Number(row.budget) || 0,
    avancement: row.avancement,
    statut: row.statut as StatutChantier,
    description: row.description ?? "",
    createdAt: row.created_at,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string) {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export type ChantierPayload = {
  nom?: string;
  client_id?: string;
  adresse?: string | null;
  date_debut?: string | null;
  date_fin?: string | null;
  budget?: number;
  avancement?: number;
  statut?: StatutChantier;
  description?: string | null;
};

/**
 * Valide le corps de la requête.
 * - partial = false (création) : nom, clientId et budget obligatoires.
 * - partial = true (modification) : seuls les champs fournis sont contrôlés.
 */
export function parseChantierBody(
  body: Record<string, unknown>,
  partial: boolean,
): { data: ChantierPayload } | { error: string } {
  const out: ChantierPayload = {};

  if (!partial || body.nom !== undefined) {
    const nom = typeof body.nom === "string" ? body.nom.trim() : "";
    if (nom.length < 2 || nom.length > 200) {
      return { error: "Le nom du chantier doit contenir entre 2 et 200 caractères." };
    }
    out.nom = nom;
  }

  if (!partial || body.clientId !== undefined) {
    if (!isUuid(body.clientId)) {
      return { error: "Sélectionne un client existant." };
    }
    out.client_id = body.clientId;
  }

  if (!partial || body.budget !== undefined) {
    const budget =
      typeof body.budget === "number" ? body.budget : Number(body.budget);
    if (
      body.budget === "" ||
      body.budget === null ||
      body.budget === undefined ||
      !Number.isFinite(budget) ||
      budget < 0
    ) {
      return { error: "Saisis un budget valide, égal ou supérieur à zéro." };
    }
    out.budget = budget;
  }

  if (body.avancement !== undefined) {
    const av = Number(body.avancement);
    if (!Number.isInteger(av) || av < 0 || av > 100) {
      return { error: "L'avancement doit être un entier entre 0 et 100." };
    }
    out.avancement = av;
  }

  if (body.statut !== undefined) {
    if (
      typeof body.statut !== "string" ||
      !(STATUTS_CHANTIER as readonly string[]).includes(body.statut)
    ) {
      return { error: "Statut invalide." };
    }
    out.statut = body.statut as StatutChantier;
  }

  for (const [key, col] of [
    ["dateDebut", "date_debut"],
    ["dateFin", "date_fin"],
  ] as const) {
    const v = body[key];
    if (v === undefined) continue;
    if (v === null || v === "") {
      out[col] = null;
    } else if (typeof v === "string" && validDate(v)) {
      out[col] = v;
    } else {
      return { error: "Date invalide (format attendu : AAAA-MM-JJ)." };
    }
  }

  if (out.date_debut && out.date_fin && out.date_fin < out.date_debut) {
    return { error: "La date de fin doit être postérieure à la date de début." };
  }

  const adresse = optionalText(body.adresse, 300);
  if (adresse !== undefined) out.adresse = adresse;

  const description = optionalText(body.description, 2000);
  if (description !== undefined) out.description = description;

  // Cohérence statut <-> avancement (même règle que le frontend)
  if (out.statut === "Terminer") out.avancement = 100;
  if (out.avancement === 100 && out.statut === undefined && partial) {
    out.statut = "Terminer";
  }

  return { data: out };
}
