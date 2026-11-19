import { Resend } from "resend";
const resend = new Resend(process.env.RESEND_API_KEY);

const FROM =
    process.env.RESEND_FROM ?? "Enit <no-reply@enit.fr>";

export type EmailDocument = {
    destinataire: string;
    sujet: string;
    html: string;
};

export async function envoyerEmail(options: EmailDocument): Promise<void> {
    const { error } = await resend.emails.send({
        from: FROM,
        to: options.destinataire,
        subject: options.sujet,
        html: options.html,
    });

    if (error){
        console.error("Erreur Resend :", error);
        throw new Error("L'envoie de l'e-mail a échoué.");
    }
}

export function htmlInvitation(params: {
    nomEntreprise: string;
    role: string;
    lien: string;
    expiresDans: string;

}) : string {
    const roles: Record<string, string> = {
        admin: "Administrateur",
        manager: "Gestionnaire",
        accountant: "Comptable",
        collaborator: "Collaborateur",
    };
     return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invitation Enit</title>
</head>
<body style="margin:0;padding:0;background:#F4F5F7;font-family:system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0"
          style="background:#fff;border-radius:16px;border:1px solid #E2E8F0;overflow:hidden;">
          <tr>
            <td style="background:#0F172A;padding:32px;text-align:center;">
              <h1 style="margin:0;color:#fff;font-size:24px;letter-spacing:-0.5px;">
                Enit
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:40px 32px;">
              <h2 style="margin:0 0 16px;color:#0F172A;font-size:20px;">
                Vous avez été invité Ã  rejoindre une équipe
              </h2>
              <p style="margin:0 0 8px;color:#475569;font-size:15px;">
                <strong>${params.nomEntreprise}</strong> vous invite Ã  rejoindre
                son espace Enit en tant que
                <strong>${roles[params.role] ?? params.role}</strong>.
              </p>
              <p style="margin:0 0 32px;color:#64748B;font-size:14px;">
                Ce lien est valable ${params.expiresDans}.
              </p>
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#0F172A;border-radius:12px;">
                    <a href="${params.lien}"
                      style="display:inline-block;padding:14px 28px;color:#fff;
                             text-decoration:none;font-size:15px;font-weight:600;">
                      Rejoindre l'équipe ?
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:24px 0 0;color:#94A3B8;font-size:12px;">
                Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :<br/>
                <a href="${params.lien}" style="color:#0F172A;word-break:break-all;">
                  ${params.lien}
                </a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #E2E8F0;
                       color:#94A3B8;font-size:12px;text-align:center;">
              Enit · Vous recevez cet e-mail car vous avez été invité.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
export function htmlDevisFacture(params:{
    type: "devis" | "facture";
    numero: string;
    nomEntreprise: string;
    clientNom: string;
    montant: string;
    lienPDF?: string;
    message?: string;
}): string {
    const titre = params.type ==="devis" ? "Devis": "Facture";
    return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titre} ${params.numero}</title>
</head>
<body style="margin:0;padding:0;background:#F4F5F7;font-family:system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0"
          style="background:#fff;border-radius:16px;border:1px solid #E2E8F0;overflow:hidden;">
          <tr>
            <td style="background:#0F172A;padding:32px;text-align:center;">
              <h1 style="margin:0;color:#fff;font-size:24px;">Enit</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:40px 32px;">
              <p style="margin:0 0 8px;color:#475569;font-size:15px;">
                Bonjour ${params.clientNom},
              </p>
              <h2 style="margin:8px 0 24px;color:#0F172A;font-size:20px;">
                ${titre} n° ${params.numero}
              </h2>

              ${params.message ? `
              <p style="margin:0 0 24px;color:#475569;font-size:15px;
                         line-height:1.6;white-space:pre-line;">
                ${params.message}
              </p>
              ` : ""}

              <table cellpadding="0" cellspacing="0" width="100%"
                style="background:#F4F5F7;border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 24px;">
                    <p style="margin:0 0 4px;color:#64748B;font-size:12px;
                               text-transform:uppercase;letter-spacing:.05em;">
                      Montant ${params.type === "facture" ? "TTC" : "estimé"}
                    </p>
                    <p style="margin:0;color:#0F172A;font-size:28px;font-weight:700;">
                      ${params.montant}
                    </p>
                  </td>
                </tr>
              </table>

              ${params.lienPDF ? `
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#0F172A;border-radius:12px;">
                    <a href="${params.lienPDF}"
                      style="display:inline-block;padding:14px 28px;color:#fff;
                             text-decoration:none;font-size:15px;font-weight:600;">
                      Voir le ${titre.toLowerCase()} ?
                    </a>
                  </td>
                </tr>
              </table>
              ` : ""}

              <p style="margin:24px 0 0;color:#94A3B8;font-size:13px;">
                Envoyé par <strong>${params.nomEntreprise}</strong> via Enit.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #E2E8F0;
                       color:#94A3B8;font-size:12px;text-align:center;">
              Enit · Gestion de chantier simplifiée
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

export function htmlRelanceFacture(params: {
  clientNom: string;
  nomEntreprise: string;
  numeroFacture: string;
  montant: string;
  dateFacture: string;
  nbJoursRetard: number;
  iban?: string;
  conditionsPaiement?: string;
}): string {
  const urgence = params.nbJoursRetard > 30
    ? "?? URGENT ? "
    : params.nbJoursRetard > 15
    ? "Rappel ? "
    : "";

  return `
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>Relance facture ${params.numeroFacture}</title></head>
<body style="margin:0;padding:0;background:#F4F5F7;font-family:system-ui,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
  <tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0"
      style="background:#fff;border-radius:16px;border:1px solid #E2E8F0;overflow:hidden;">
      <tr>
        <td style="background:#0F172A;padding:28px 32px;">
          <h1 style="margin:0;color:#fff;font-size:20px;">
            ${urgence}${params.nomEntreprise}
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding:36px 32px;">
          <p style="margin:0 0 16px;color:#475569;font-size:15px;">
            Bonjour ${params.clientNom},
          </p>
          <p style="margin:0 0 24px;color:#475569;font-size:15px;line-height:1.6;">
            Sauf erreur de notre part, nous n'avons pas encore reçu le règlement
            de la facture suivante, dont le paiement était attendu depuis
            <strong>${params.nbJoursRetard} jour${params.nbJoursRetard > 1 ? "s" : ""}</strong>.
          </p>

          <table cellpadding="0" cellspacing="0" width="100%"
            style="background:#F4F5F7;border-radius:12px;margin-bottom:28px;">
            <tr>
              <td style="padding:20px 24px;">
                <p style="margin:0 0 4px;color:#64748B;font-size:12px;
                           text-transform:uppercase;letter-spacing:.05em;">
                  Facture ${params.numeroFacture} du ${params.dateFacture}
                </p>
                <p style="margin:0;color:#0F172A;font-size:28px;font-weight:700;">
                  ${params.montant}
                </p>
              </td>
            </tr>
          </table>

          ${params.iban ? `
          <div style="background:#F1F5F9;border-radius:12px;padding:16px 20px;margin-bottom:24px;">
            <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#1E293B;">
              Coordonnées bancaires
            </p>
            <p style="margin:0;font-family:monospace;font-size:13px;color:#334155;">
              IBAN : ${params.iban}
            </p>
          </div>
          ` : ""}

          ${params.conditionsPaiement ? `
          <p style="margin:0 0 24px;color:#64748B;font-size:13px;">
            ${params.conditionsPaiement}
          </p>
          ` : ""}

          <p style="margin:0;color:#94A3B8;font-size:13px;line-height:1.6;">
            Si vous avez déjà effectué ce règlement, veuillez ignorer ce message.
            Pour toute question, contactez-nous à
            <a href="mailto:${params.nomEntreprise}" style="color:#0F172A;">
              ${params.nomEntreprise}
            </a>.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 32px;border-top:1px solid #E2E8F0;
                   color:#94A3B8;font-size:12px;text-align:center;">
          ${params.nomEntreprise} · Envoyé via Enit
        </td>
      </tr>
    </table>
  </td></tr>
</table>
</body></html>
  `.trim();
}