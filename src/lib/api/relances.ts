// Envoi effectif des relances de paiement pour une organisation : charge les
// factures en retard, décide lesquelles relancer (logique pure dans
// src/lib/relances.ts) et envoie les e-mails correspondants.
//
// Utilisé aussi bien depuis une route authentifiée (déclenchement manuel par
// un owner/admin, via le client Supabase de la session) que depuis la route
// cron (via le client admin/service_role, pour toutes les organisations).

import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerDelaiPaiement } from "../echeance";
import { decisionRelance } from "../relances";
import { envoyerEmail, htmlRelanceFacture } from "../email";
import { logActivite } from "./logActivite";

export type ResultatRelances = {
  relancees: number;
  ignorees: number;
};

type ClientBrut = { nom: string | null; email: string | null };

type FactureBrute = {
  id: string;
  numero: string;
  montant: number | string;
  date: string;
  statut: string;
  relance_envoyee_le: string | null;
  client: ClientBrut | ClientBrut[] | null;
};

function unwrapClient(raw: FactureBrute["client"]): ClientBrut | null {
  if (!raw) return null;
  return Array.isArray(raw) ? (raw[0] ?? null) : raw;
}

/** Envoie les relances dues pour les factures en retard d'une organisation. */
export async function envoyerRelancesOrganisation(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<ResultatRelances> {
  const aujourdhui = new Date().toISOString().slice(0, 10);

  const [{ data: factures, error }, delaiPaiement, { data: settings }] = await Promise.all([
    supabase
      .from("factures")
      .select(
        "id, numero, montant, date, statut, relance_envoyee_le, client:clients(nom, email)",
      )
      .eq("organization_id", organizationId)
      .in("statut", ["À payer", "En retard"]),
    chargerDelaiPaiement(supabase, organizationId),
    supabase
      .from("organization_settings")
      .select("nom, iban, conditions_paiement")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  if (error || !factures) return { relancees: 0, ignorees: 0 };

  const nomEntreprise = (settings?.nom as string | undefined) || "Votre prestataire";

  let relancees = 0;
  let ignorees = 0;

  for (const facture of factures as FactureBrute[]) {
    const client = unwrapClient(facture.client);

    const decision = decisionRelance(
      {
        statut: facture.statut,
        date: facture.date,
        relanceEnvoyeeLe: facture.relance_envoyee_le,
        clientEmail: client?.email ?? null,
      },
      delaiPaiement,
      aujourdhui,
    );

    if (!decision.envoyer) {
      if (decision.raison !== "pas_en_retard") ignorees++;
      continue;
    }

    const dateFacture = new Date(`${facture.date.slice(0, 10)}T12:00:00`).toLocaleDateString(
      "fr-FR",
      { day: "2-digit", month: "long", year: "numeric" },
    );

    try {
      await envoyerEmail({
        destinataire: client!.email!,
        sujet: `Relance – Facture ${facture.numero} – ${nomEntreprise}`,
        html: htmlRelanceFacture({
          clientNom: client?.nom || "Client",
          nomEntreprise,
          numeroFacture: facture.numero,
          montant: new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
            Number(facture.montant) || 0,
          ),
          dateFacture,
          nbJoursRetard: decision.nbJoursRetard,
          iban: (settings?.iban as string | undefined) ?? "",
          conditionsPaiement: (settings?.conditions_paiement as string | undefined) ?? "",
        }),
      });

      await supabase
        .from("factures")
        .update({ relance_envoyee_le: aujourdhui })
        .eq("id", facture.id);

      void logActivite({
        supabase,
        organizationId,
        action: "relance.envoyee",
        entityType: "facture",
        entityId: facture.id,
        entityLabel: facture.numero,
        meta: { automatique: true, nbJoursRetard: decision.nbJoursRetard },
      });

      relancees++;
    } catch {
      ignorees++;
    }
  }

  return { relancees, ignorees };
}
