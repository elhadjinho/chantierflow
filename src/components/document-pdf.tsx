"use client";

import { useState } from "react";

import { Download } from "lucide-react";

type LigneDocument = {
  id: number;
  designation: string;
  quantite: number;
  prixUnitaire: number;
  tauxTVA?: number;
};

type ParametresEntreprise = {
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
    // BTP
  assuranceNom?: string;
  assuranceNumero?: string;
  assuranceAssureur?: string;
  formeJuridique?: string;
  capitalSocial?: string;
  rcsVille?: string;
  rcsNumero?: string;
  tauxPenalites?: string;
  indemnitéRecouvrement?: string;
  mentionAutoliquidation?: string;
};

type DocumentPDFProps = {
  type: "devis" | "facture";
  numero: string;
  date: string;
  clientNom: string;
  lignes: LigneDocument[];
  statut?: string;
  dateEcheance?: string;
  montant?: number;
};

const PARAMETRES_DEFAUT: ParametresEntreprise = {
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
  couleur: "#173D3A",
  banque: "",
  iban: "",
  bic: "",
  delaiPaiement: "30",
  conditionsPaiement: "Paiement par virement bancaire.",
  mentionsLegales: "",
};

function echapperHTML(valeur: unknown): string {
  return String(valeur ?? "").replace(/[&<>"']/g, (caractere) => {
    const entites: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entites[caractere];
  });
}

function formaterDate(date: string, format: string): string {
  if (!date) return "-";

  const morceaux = date.slice(0, 10).split("-");

  if (morceaux.length !== 3) return date;

  const [annee, mois, jour] = morceaux;

  if (format === "YYYY-MM-DD") {
    return `${annee}-${mois}-${jour}`;
  }

  if (format === "MM/DD/YYYY") {
    return `${mois}/${jour}/${annee}`;
  }

  return `${jour}/${mois}/${annee}`;
}

function formaterMontant(montant: number, devise: string): string {
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: devise || "EUR",
      maximumFractionDigits: 2,
    }).format(montant);
  } catch {
    return `${montant.toFixed(2)} ${devise}`;
  }
}

// Les paramÃ¨tres de l'entreprise viennent de Supabase (via l'API).
async function lireParametres(): Promise<ParametresEntreprise> {
  try {
    const reponse = await fetch("/api/parametres", { cache: "no-store" });

    if (reponse.ok) {
      const { parametres } = (await reponse.json()) as {
        parametres?: Partial<ParametresEntreprise>;
      };

      return { ...PARAMETRES_DEFAUT, ...(parametres ?? {}) };
    }
  } catch {
    // Utiliser les paramÃ¨tres par dÃ©faut si la lecture Ã©choue.
  }

  return PARAMETRES_DEFAUT;
}

export default function DocumentPDF({
  type,
  numero,
  date,
  clientNom,
  lignes,
  statut,
  dateEcheance,
  montant,
}: DocumentPDFProps) {
  const [generation, setGeneration] = useState(false);

  async function genererPDF() {
    setGeneration(true);

    // La fenÃªtre doit Ãªtre ouverte pendant le clic, avant tout chargement
    // asynchrone, sinon le navigateur la bloque.
    const fenetre = window.open("", "_blank");

    try {
      if (!fenetre) {
        alert(
          "Le navigateur a bloqué la fenêtre du document. Autorisez les fenêtres pop-up puis réessayez."
        );
        return;
      }

      const entreprise = await lireParametres();

      const couleur = /^#[0-9a-fA-F]{6}$/.test(entreprise.couleur)
        ? entreprise.couleur
        : "#173D3A";
      type GroupeTVA = { taux: number; base: number; tva: number };
      const groupesTVA = new Map<number, GroupeTVA>();
      const lignesSecurisees = Array.isArray(lignes) ? lignes : [];

      const sousTotal =  lignesSecurisees.reduce((total, ligne) => {
            const ht = Math.max(0, Number(ligne.quantite) || 0) *
                        Math.max(0, Number(ligne.prixUnitaire) || 0);
            const taux = Number(ligne.tauxTVA ?? 20);
            const ancien = groupesTVA.get(taux) ?? { taux, base: 0, tva: 0 };
            groupesTVA.set(taux, {
              taux,
              base: ancien.base + ht,
              tva: ancien.tva + ht * taux / 100,
            });
            return total + ht;
          }, 0);
      const totalTVA = Array.from(groupesTVA.values())
        .reduce((s, g) => s + g.tva, 0);
      const totalTTC =
        typeof montant === "number" && Number.isFinite(montant)
          ? montant
          : sousTotal + totalTVA

      

      const totalDocument = totalTTC;
    

      const estFacture = type === "facture";
      const titre = estFacture ? "FACTURE" : "DEVIS";

      const lignesHTML = lignesSecurisees
          .map((ligne) => {
            const qte = Number(ligne.quantite) || 0;
            const pu  = Number(ligne.prixUnitaire) || 0;
            const taux = Number(ligne.tauxTVA ?? 20);
            const totalHT = qte * pu;
          return `
            <tr>
              <td>${echapperHTML(ligne.designation)}</td>
              <td class="number">${echapperHTML(qte)}</td>
              <td class="number">${echapperHTML(formaterMontant(pu, entreprise.devise))}</td>
              <td class="number">${taux === 0 ? '<em>Autoliq.</em>' : taux + ' %'}</td>
              <td class="number strong">${echapperHTML(formaterMontant(totalHT, entreprise.devise))}</td>
            </tr>
          `;
      }).join("");

      const coordonneesEntreprise = [
        entreprise.adresse,
        [entreprise.codePostal, entreprise.ville].filter(Boolean).join(" "),
        entreprise.pays,
        entreprise.telephone
          ? `Tél. : ${entreprise.telephone}`
          : "",
        entreprise.email,
        entreprise.siteWeb,
        entreprise.identifiantLegal
          ? `Identifiant : ${entreprise.identifiantLegal}`
          : "",
        entreprise.numeroTVA ? `TVA : ${entreprise.numeroTVA}` : "",
      ]
        .filter(Boolean)
        .map((information) => `<div>${echapperHTML(information)}</div>`)
        .join("");

      const coordonneesBancaires = [
        entreprise.banque ? `Banque : ${entreprise.banque}` : "",
        entreprise.iban ? `IBAN : ${entreprise.iban}` : "",
        entreprise.bic ? `BIC : ${entreprise.bic}` : "",
      ]
        .filter(Boolean)
        .map((information) => `<div>${echapperHTML(information)}</div>`)
        .join("");

      const conditionsPaiement = entreprise.conditionsPaiement
        ? echapperHTML(entreprise.conditionsPaiement).replace(
            /\n/g,
            "<br>"
          )
        : "";

      const mentionsLegales = entreprise.mentionsLegales
        ? echapperHTML(entreprise.mentionsLegales).replace(
            /\n/g,
            "<br>"
          )
        : "";
      const lignesAutoliquidation = lignesSecurisees.filter(
          (l) => Number(l.tauxTVA ?? 20) === 0
        );
      const aAutoliquidation = lignesAutoliquidation.length > 0;
      const mentionsBTP: string[] = [];
      if (entreprise.assuranceNom || entreprise.assuranceNumero){
        const parties = [
          "Assurance décennale :",
          entreprise.assuranceAssureur,
          entreprise.assuranceNom,
          entreprise.assuranceNumero ? `n° ${entreprise.assuranceNumero}`: "",
        ].filter(Boolean);
        mentionsBTP.push(parties.join(" "));
      }
      if (entreprise.formeJuridique || entreprise.capitalSocial ){
        const parties = [
          entreprise.formeJuridique,
          entreprise.capitalSocial ? `capital ${entreprise.capitalSocial}`: "",
          entreprise.rcsVille && entreprise.rcsNumero
            ? `RCS ${entreprise.rcsVille} ${entreprise.rcsNumero}`
            : "",
        ].filter(Boolean)
        mentionsBTP.push(parties.join(" - "));
      }
      if(aAutoliquidation && entreprise.mentionAutoliquidation){
        mentionsBTP.push(entreprise.mentionAutoliquidation)
      }
      const mentionsBTPHTML = mentionsBTP.length > 0
        ? mentionsBTP
            .map((m) => `<div>${echapperHTML(m)}</div>`)
            .join("")
        : "";

      const dateDocument = formaterDate(date, entreprise.formatDate);

      const dateLimite = dateEcheance
        ? formaterDate(dateEcheance, entreprise.formatDate)
        : "";

      const html = `
        <!DOCTYPE html>
        <html lang="fr">
          <head>
            <meta charset="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <title>${titre} ${echapperHTML(numero)}</title>

            <style>
              @page {
                size: A4;
                margin: 16mm;
              }

              * {
                box-sizing: border-box;
              }

              body {
                margin: 0;
                color: #26332f;
                font-family: Arial, Helvetica, sans-serif;
                font-size: 11px;
                line-height: 1.6;
                background: #fff;
              }

              .top-line {
                height: 7px;
                margin-bottom: 32px;
                background: ${couleur};
                border-radius: 3px;
              }

              .header {
                display: flex;
                justify-content: space-between;
                gap: 30px;
                align-items: flex-start;
              }

              .company-name {
                color: ${couleur};
                font-size: 23px;
                font-weight: 800;
                line-height: 1.25;
                overflow-wrap: anywhere;
              }

              .muted {
                color: #737a73;
              }

              .document-title {
                color: ${couleur};
                text-align: right;
                font-size: 29px;
                font-weight: 800;
                letter-spacing: 2px;
              }

              .document-number {
                text-align: right;
                font-size: 12px;
                font-weight: 700;
              }

              .badge {
                display: inline-block;
                margin-top: 8px;
                padding: 4px 10px;
                border-radius: 20px;
                background: #edf2eb;
                color: ${couleur};
                font-size: 10px;
                font-weight: 700;
              }

              .separator {
                height: 1px;
                margin: 27px 0;
                background: #e7e9e3;
              }

              .parties {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 35px;
              }

              .label {
                margin-bottom: 9px;
                color: #7d847d;
                font-size: 9px;
                font-weight: 700;
                letter-spacing: 1.2px;
                text-transform: uppercase;
              }

              .client-name {
                color: #173d3a;
                font-size: 15px;
                font-weight: 700;
              }

              .meta {
                margin-top: 14px;
                color: #737a73;
              }

              table {
                width: 100%;
                margin-top: 30px;
                border-collapse: collapse;
              }

              thead {
                display: table-header-group;
              }

              th {
                padding: 12px 9px;
                background: ${couleur};
                color: #fff;
                text-align: left;
                font-size: 10px;
                font-weight: 700;
              }

              td {
                padding: 13px 9px;
                border-bottom: 1px solid #e8eae4;
                vertical-align: top;
                overflow-wrap: anywhere;
              }

              tbody tr {
                break-inside: avoid;
              }

              .number {
                text-align: right;
                white-space: nowrap;
              }

              .strong {
                font-weight: 700;
              }

              .totals {
                display: flex;
                justify-content: flex-end;
                margin-top: 20px;
              }

              .total-box {
                width: 260px;
              }

              .total-row {
                display: flex;
                justify-content: space-between;
                gap: 20px;
                padding: 9px 0;
                border-bottom: 1px solid #e8eae4;
              }

              .grand-total {
                margin-top: 5px;
                padding: 15px;
                border-radius: 8px;
                background: ${couleur};
                color: white;
                font-size: 14px;
                font-weight: 800;
              }

              .section {
                margin-top: 32px;
                break-inside: avoid;
              }

              .section-title {
                margin-bottom: 8px;
                color: ${couleur};
                font-size: 12px;
                font-weight: 800;
              }

              .footer {
                margin-top: 40px;
                padding-top: 15px;
                border-top: 1px solid #e7e9e3;
                color: #737a73;
                font-size: 9px;
                text-align: center;
              }

              .empty {
                padding: 20px;
                color: #737a73;
                text-align: center;
              }

              @media screen {
                body {
                  max-width: 210mm;
                  min-height: 297mm;
                  margin: 20px auto;
                  padding: 16mm;
                  box-shadow: 0 2px 20px #00000012;
                }

                .print-button {
                  position: fixed;
                  right: 20px;
                  top: 20px;
                  z-index: 10;
                  border: 0;
                  border-radius: 10px;
                  padding: 12px 18px;
                  background: ${couleur};
                  color: white;
                  font-size: 13px;
                  font-weight: 700;
                  cursor: pointer;
                }
              }

              @media print {
                .print-button {
                  display: none !important;
                }

                body {
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
              }
            </style>
          </head>

          <body>
            <button
              class="print-button"
              onclick="window.print()"
            >
              Imprimer / Enregistrer en PDF
            </button>

            <div class="top-line"></div>

            <header class="header">
              <div>
                <div class="company-name">
                  ${echapperHTML(entreprise.nom || "Votre entreprise")}
                </div>

                ${
                  entreprise.responsable
                    ? `<div>Responsable : ${echapperHTML(
                        entreprise.responsable
                      )}</div>`
                    : ""
                }

                <div class="muted">${coordonneesEntreprise}</div>
              </div>

              <div>
                <div class="document-title">${titre}</div>
                <div class="document-number">
                  N° ${echapperHTML(numero)}
                </div>

                ${
                  statut
                    ? `<div class="badge">${echapperHTML(statut)}</div>`
                    : ""
                }
              </div>
            </header>

            <div class="separator"></div>

            <section class="parties">
              <div>
                <div class="label">Destinataire</div>
                <div class="client-name">
                  ${echapperHTML(clientNom || "Client")}
                </div>
              </div>

              <div>
                <div class="label">Informations du document</div>
                <div>
                  <strong>Date d'émission :</strong>
                  ${echapperHTML(dateDocument)}
                </div>

                ${
                  dateLimite
                    ? `<div><strong>Echéance :</strong> ${echapperHTML(
                        dateLimite
                      )}</div>`
                    : ""
                }

                ${
                  estFacture && !dateLimite && entreprise.delaiPaiement
                    ? `<div><strong>Délai de paiement :</strong> ${echapperHTML(
                        entreprise.delaiPaiement === "Comptant"
                          ? "Comptant"
                          : `${entreprise.delaiPaiement} jours`
                      )}</div>`
                    : ""
                }
              </div>
            </section>

            <table>
              <thead>
                <tr>
                  <th style="width: 40%">Désignation</th>
                  <th style="text-align:right">Quantité</th>
                  <th style="text-align:right">Prix U. HT</th>
                  <th style="text-align:right">TVA</th>
                  <th style="text-align:right">Total</th>
                </tr>
              </thead>

              <tbody>
                ${
                  lignesHTML ||
                  `<tr><td colspan="5" class="empty">Aucune ligne dans ce document.</td></tr>`
                }
              </tbody>
            </table>

            <div class="totals">
              <div class="total-box">
                <div class="total-row">
                  <span>Total HT</span>
                  <strong>${echapperHTML(
                    formaterMontant(sousTotal, entreprise.devise)
                  )}</strong>
                </div>
                ${Array.from(groupesTVA.values()).sort((a,b) => b.taux - a.taux).map( (g) => `
                  <div class="total-row">
                    <span>TVA ${g.taux === 0 ? 'Autoliquidation' : g.taux + ' %'}</span>
                    <span>${echapperHTML(formaterMontant(g.tva, entreprise.devise))}</span>
                  </div>
                  `).join("")}
                  ${groupesTVA.size === 0 ? '' : `
                    <div class="total-row">
                      <span>Total TVA</span>
                      <span>${echapperHTML(formaterMontant(totalTVA, entreprise.devise))}</span>
                    </div>
                  `}

                <div class="total-row grand-total">
                  <span>TOTAL TTC</span>
                  <span>${echapperHTML(
                    formaterMontant(totalDocument, entreprise.devise)
                  )}</span>
                </div>
              </div>
            </div>

            ${
              conditionsPaiement
                ? `
                  <section class="section">
                    <div class="section-title">Conditions de paiement</div>
                    <div>${conditionsPaiement}</div>
                  </section>
                `
                : ""
            }

            ${
              coordonneesBancaires
                ? `
                  <section class="section">
                    <div class="section-title">Coordonnées bancaires</div>
                    <div>${coordonneesBancaires}</div>
                  </section>
                `
                : ""
            }
            ${mentionsBTPHTML ?`
              <section class="section">
                <div class="section-title">Mentions légales</div>
                <div class="mentions-legales">${mentionsBTPHTML}</div>
              </section>

              `: ""
            }

            ${
              mentionsLegales
                ? `
                  <section class="section">
                    <div class="section-title">Mentions complémentaires</div>
                    <div>${mentionsLegales}</div>
                  </section>
                `
                : ""
            }

            <footer class="footer">
              ${echapperHTML(entreprise.nom || "Votre entreprise")}
              ${entreprise.email ? ` · ${echapperHTML(entreprise.email)}` : ""}
              ${entreprise.telephone ? ` · ${echapperHTML(entreprise.telephone)}` : ""}
              <br />
              Document généré avec ChantierFlow
            </footer>
          </body>
        </html>
      `;

      fenetre.document.open();
      fenetre.document.write(html);
      fenetre.document.close();
      fenetre.focus();
    } catch {
      fenetre?.close();
      alert("Une erreur est survenue lors de la gÃ©nÃ©ration du document.");
    } finally {
      setGeneration(false);
    }
  }

  return (
    <button
      type="button"
      onClick={genererPDF}
      disabled={generation}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D9E2D7] bg-white px-4 py-2.5 text-sm font-semibold text-[#173D3A] transition hover:bg-[#EEF3EC] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Download size={16} strokeWidth={2} aria-hidden="true" />
      {generation ? "Préparation..." : `Exporter ${type.toUpperCase()} en PDF`}
    </button>
  );
}