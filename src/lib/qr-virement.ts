// QR code de virement SEPA (norme européenne « EPC QR », dite aussi GiroCode).
// Le client le scanne avec l'application de sa banque : bénéficiaire, IBAN, montant et
// libellé sont déjà remplis. Fonctions pures (testables) + un utilitaire d'image.

/** Retire espaces et met en majuscules. */
export const normaliserIban = (iban: string) => iban.replace(/\s+/g, "").toUpperCase();

/**
 * Valide un IBAN : forme générale puis clé de contrôle (modulo 97).
 * Ne vérifie pas la longueur propre à chaque pays, seulement la cohérence de la clé.
 */
export function ibanValide(iban: string): boolean {
  const n = normaliserIban(iban);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(n)) return false;
  const rearrange = n.slice(4) + n.slice(0, 4);
  let reste = 0;
  for (const c of rearrange) {
    const valeur = c >= "A" && c <= "Z" ? String(c.charCodeAt(0) - 55) : c;
    for (const chiffre of valeur) reste = (reste * 10 + Number(chiffre)) % 97;
  }
  return reste === 1;
}

const bicValide = (bic: string) => /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic);

const nettoyer = (texte: string, max: number) =>
  texte.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);

/**
 * Construit le contenu du QR (EPC069-12, version 002, UTF-8, virement SCT, en euros).
 * Retourne `null` si les données ne permettent pas un virement valide.
 */
export function construireEpcQr(p: {
  nom: string;
  iban: string;
  bic?: string;
  montant: number;
  reference: string;
}): string | null {
  const iban = normaliserIban(p.iban);
  const nom = nettoyer(p.nom, 70);
  const montant = Math.round(p.montant * 100) / 100;

  if (!ibanValide(iban) || !nom) return null;
  if (!Number.isFinite(montant) || montant < 0.01 || montant > 999999999.99) return null;

  const bic = normaliserIban(p.bic ?? "");   // même nettoyage : majuscules, sans espaces
  const libelle = nettoyer(p.reference, 140);

  return [
    "BCD",                         // service
    "002",                         // version
    "1",                           // jeu de caractères : UTF-8
    "SCT",                         // virement SEPA
    bicValide(bic) ? bic : "",     // BIC (facultatif dans la zone SEPA)
    nom,
    iban,
    `EUR${montant.toFixed(2)}`,
    "",                            // code « purpose »
    "",                            // référence structurée (on utilise le libellé libre)
    libelle,
  ].join("\n");
}

/** Image PNG (data URL) du QR code, prête à être intégrée dans un document. */
export async function qrVirementDataUrl(contenu: string): Promise<string> {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toDataURL(contenu, { errorCorrectionLevel: "M", margin: 1, width: 240 });
}
