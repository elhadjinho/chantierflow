import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
import { lireTout } from "../../../lib/api/pagination";
import { CHANTIER_SELECT, toChantier } from "../../../lib/api/chantiers";
import { calculerRentabilite } from "../../../lib/rentabilite";

type Ligne = Record<string, unknown>;
const nombre = (v: unknown) => Number(v) || 0;

/**
 * Rentabilité de chaque chantier : marge réelle, budget consommé, alertes.
 * Données financières sensibles : réservé à la direction et à la comptabilité.
 */
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de consulter la rentabilité.", 403);
  }

  const org = ctx.organizationId;
  const lire = (table: string, colonnes: string, filtrer?: (q: any) => any) => // eslint-disable-line @typescript-eslint/no-explicit-any
    lireTout<Ligne>((debut, fin) => {
      let q = ctx.supabase.from(table).select(colonnes).eq("organization_id", org);
      if (filtrer) q = filtrer(q);
      return q.order("id").range(debut, fin) as unknown as PromiseLike<{ data: Ligne[] | null; error: { code?: string } | null }>;
    });

  const [chantiers, factures, avoirs, paiements, depenses, pointages, devis] = await Promise.all([
    lire("chantiers", CHANTIER_SELECT),
    lire("factures", "id, chantier_id, montant, lignes", (q) => q.not("chantier_id", "is", null)),
    lire("avoirs", "facture_id, montant"),
    lire("paiements", "facture_id, montant"),
    lire("depenses", "chantier_id, montant, montant_ht, montant_ttc, taux_tva"),
    lire("pointages", "chantier_id, heures, taux_horaire"),
    lire("devis", "chantier_id, statut, lignes", (q) => q.not("chantier_id", "is", null).in("statut", ["Envoyé", "Brouillon"])),
  ]);

  const erreur = [chantiers, factures, avoirs, paiements, depenses, pointages, devis].find((r) => r.error);
  if (erreur) {
    console.error("Erreur rentabilité :", erreur.error?.code);
    return jsonError("Impossible de calculer la rentabilité.", 500);
  }

  const resultat = calculerRentabilite({
    chantiers: chantiers.data.map((row) => {
      const c = toChantier(row as unknown as Parameters<typeof toChantier>[0]);
      return { id: c.id, nom: c.nom, clientNom: c.clientNom, budget: c.budget, avancement: nombre(c.avancement), statut: c.statut };
    }),
    factures: factures.data.map((f) => ({
      id: f.id as string, chantierId: (f.chantier_id as string | null) ?? null,
      montant: nombre(f.montant), lignes: f.lignes,
    })),
    avoirs: avoirs.data.map((a) => ({ factureId: a.facture_id as string, montant: nombre(a.montant) })),
    paiements: paiements.data.map((p) => ({ factureId: p.facture_id as string, montant: nombre(p.montant) })),
    depenses: depenses.data.map((d) => ({
      chantierId: d.chantier_id as string, montant: nombre(d.montant), montantHt: nombre(d.montant_ht),
      montantTtc: nombre(d.montant_ttc), tauxTva: nombre(d.taux_tva),
    })),
    pointages: pointages.data.map((p) => ({
      chantierId: p.chantier_id as string, heures: nombre(p.heures), tauxHoraire: nombre(p.taux_horaire),
    })),
    devis: devis.data.map((d) => ({
      chantierId: (d.chantier_id as string | null) ?? null, statut: d.statut as string, lignes: d.lignes,
    })),
  });

  return NextResponse.json(resultat);
}
