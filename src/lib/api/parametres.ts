export const DEVISES = ["EUR", "XOF", "XAF", "USD", "GBP", "MAD", "DZD"] as const;

export type Parametres = {
  nom: string;
  responsable: string;
  adresse: string;
  codePostal: string;
  ville: string;
  pays: string;
  telephone: string;
  email: string;
  siteWeb: string;
  identifiantLegal: string;
  numeroTVA: string;
  devise: string;
  formatDate: string;
  couleur: string;
  banque: string;
  iban: string;
  bic: string;
  delaiPaiement: string;
  conditionsPaiement: string;
  mentionsLegales: string;
  // ---- BTP ----
  assuranceNom: string;
  assuranceNumero: string;
  assuranceAssureur: string;
  formeJuridique: string;
  capitalSocial: string;
  rcsVille: string;
  rcsNumero: string;
  tauxPenalites: string;
  indemnitéRecouvrement: string;
  mentionAutoliquidation: string;
  // ---- Relances automatiques ----
  // Stocké en base comme un booléen ; exposé ici comme "true"/"false" pour
  // rester cohérent avec le reste de ce type (voir fromRow / parseParametres).
  relancesAutoActivees: string;
};

export const PARAMETRES_PAR_DEFAUT: Parametres = {
  nom: "",
  responsable: "",
  adresse: "",
  codePostal: "",
  ville: "",
  pays: "France",
  telephone: "",
  email: "",
  siteWeb: "",
  identifiantLegal: "",
  numeroTVA: "",
  devise: "EUR",
  formatDate: "DD/MM/YYYY",
  couleur: "#0F172A",
  banque: "",
  iban: "",
  bic: "",
  delaiPaiement: "30",
  conditionsPaiement: "Paiement par virement bancaire.",
  mentionsLegales: "",
  assuranceNom: "",
  assuranceNumero: "",
  assuranceAssureur: "",
  formeJuridique: "",
  capitalSocial: "",
  rcsVille: "",
  rcsNumero: "",
  tauxPenalites: "3 fois le taux légal",
  indemnitéRecouvrement: "40",
  mentionAutoliquidation:
    "TVA non applicable — autoliquidation par le preneur conformément à l'article 283-2 nonies du CGI.",
  relancesAutoActivees: "false",
};

const COLONNES: Record<keyof Parametres, string> = {
  nom: "nom",
  responsable: "responsable",
  adresse: "adresse",
  codePostal: "code_postal",
  ville: "ville",
  pays: "pays",
  telephone: "telephone",
  email: "email",
  siteWeb: "site_web",
  identifiantLegal: "identifiant_legal",
  numeroTVA: "numero_tva",
  devise: "devise",
  formatDate: "format_date",
  couleur: "couleur",
  banque: "banque",
  iban: "iban",
  bic: "bic",
  delaiPaiement: "delai_paiement",
  conditionsPaiement: "conditions_paiement",
  mentionsLegales: "mentions_legales",
  assuranceNom: "assurance_nom",
  assuranceNumero: "assurance_numero",
  assuranceAssureur: "assurance_assureur",
  formeJuridique: "forme_juridique",
  capitalSocial: "capital_social",
  rcsVille: "rcs_ville",
  rcsNumero: "rcs_numero",
  tauxPenalites: "taux_penalites",
  indemnitéRecouvrement: "indemnite_recouvrement",
  mentionAutoliquidation: "mention_autoliquidation",
  relancesAutoActivees: "relances_auto_activees",
};

const LONGUEURS_MAX: Partial<Record<keyof Parametres, number>> = {
  conditionsPaiement: 1000,
  mentionsLegales: 3000,
  mentionAutoliquidation: 1000,
  adresse: 300,
  iban: 40,
  bic: 20,
  couleur: 7,
  formatDate: 20,
};

export function fromRow(row: Record<string, unknown> | null): Parametres {
  if (!row) return { ...PARAMETRES_PAR_DEFAUT };

  const out = { ...PARAMETRES_PAR_DEFAUT } as Record<string, string>;
  for (const [cle, col] of Object.entries(COLONNES)) {
    const v = row[col];
    if (v !== null && v !== undefined) out[cle] = String(v);
  }
  return out as unknown as Parametres;
}

export function parseParametres(
  body: Record<string, unknown>,
): { row: Record<string, string | number | boolean> } | { error: string } {
  const row: Record<string, string | number | boolean> = {};

  for (const cle of Object.keys(COLONNES) as (keyof Parametres)[]) {
    const brut = body[cle];
    if (brut === undefined) continue;

    if (cle === "relancesAutoActivees") {
      if (typeof brut !== "boolean") {
        return { error: "Valeur invalide pour les relances automatiques." };
      }
      row[COLONNES[cle]] = brut;
      continue;
    }

    if (typeof brut !== "string") return { error: `Champ « ${cle} » invalide.` };

    const valeur = brut.trim();
    if (valeur.length > (LONGUEURS_MAX[cle] ?? 200)) {
      return { error: `Champ « ${cle} » trop long.` };
    }

    if (cle === "devise" && !(DEVISES as readonly string[]).includes(valeur)) {
      return { error: "Devise invalide." };
    }
    if (cle === "couleur" && !/^#[0-9A-Fa-f]{6}$/.test(valeur)) {
      return { error: "Couleur invalide." };
    }
    if (cle === "email" && valeur && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeur)) {
      return { error: "Adresse e-mail invalide." };
    }
    if (cle === "delaiPaiement") {
      const n = Number(valeur);
      if (!Number.isInteger(n) || n < 0 || n > 365) {
        return { error: "Le délai de paiement doit être entre 0 et 365 jours." };
      }
      row[COLONNES[cle]] = n;
      continue;
    }

    row[COLONNES[cle]] = valeur;
  }

  return { row };
}