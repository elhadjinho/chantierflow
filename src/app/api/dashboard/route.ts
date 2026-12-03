import { NextResponse } from "next/server";
import { getAuthContext, isResponse } from "../../../lib/api/context";
import { chargerDelaiPaiement, estEnRetard } from "../../../lib/echeance";
 
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  const orgId = ctx.organizationId;
  const maintenant = new Date();
  const debutMoisActuel = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1)
    .toISOString()
    .split("T")[0];
  const debutMoisPrec = new Date(maintenant.getFullYear(), maintenant.getMonth() - 1, 1)
    .toISOString()
    .split("T")[0];
  const finMoisPrec = new Date(maintenant.getFullYear(), maintenant.getMonth(), 0)
    .toISOString()
    .split("T")[0];
  const aujd = maintenant.toISOString().split("T")[0];
 
  // Requêtes parallèles
  const [
    { data: facturesAll },
    { data: paiementsMois },
    { data: depensesMois },
    { data: chantiersAll },
    { data: devisAll },
    { data: paiementsPrec },
    { data: depensesPrec },
  ] = await Promise.all([
    ctx.supabase
      .from("factures")
      .select("id, montant, statut, date")
      .eq("organization_id", orgId),
 
    ctx.supabase
      .from("paiements")
      .select("montant, date")
      .eq("organization_id", orgId)
      .gte("date", debutMoisActuel),
 
    ctx.supabase
      .from("depenses")
      .select("montant, date")
      .eq("organization_id", orgId)
      .gte("date", debutMoisActuel),
 
    ctx.supabase
      .from("chantiers")
      .select("id, statut, budget")
      .eq("organization_id", orgId),
 
    ctx.supabase
      .from("devis")
      .select("id, statut")
      .eq("organization_id", orgId),
 
    ctx.supabase
      .from("paiements")
      .select("montant")
      .eq("organization_id", orgId)
      .gte("date", debutMoisPrec)
      .lte("date", finMoisPrec),
 
    ctx.supabase
      .from("depenses")
      .select("montant")
      .eq("organization_id", orgId)
      .gte("date", debutMoisPrec)
      .lte("date", finMoisPrec),
  ]);
 
  // Calculs
  const somme = (arr: Array<{ montant: number }> | null) =>
    (arr ?? []).reduce((s, r) => s + Number(r.montant || 0), 0);
 
  const encaissementsMois = somme(paiementsMois);
  const depensesMoisTotal = somme(depensesMois);
  const encaissementsPrec = somme(paiementsPrec);
  const depensesPrecTotal = somme(depensesPrec);
 
  // Pas de colonne d'échéance en base : elle se calcule (date + délai des réglages).
  const delaiPaiement = await chargerDelaiPaiement(ctx.supabase, orgId);
  const facturesEnRetard = (facturesAll ?? []).filter((f) =>
    estEnRetard({ statut: f.statut as string, date: f.date as string }, delaiPaiement, aujd),
  );
  const totalImpaye = (facturesAll ?? [])
    .filter((f) => f.statut === "À payer")
    .reduce((s, f) => s + Number(f.montant || 0), 0);
 
  const chantiersActifs = (chantiersAll ?? []).filter(
    (c) => c.statut === "En cours"
  ).length;
 
  const devisEnAttente = (devisAll ?? []).filter(
    (d) => d.statut === "Envoyé"
  ).length;
 
  const tauxConversionDevis =
    (devisAll ?? []).length > 0
      ? Math.round(
          ((devisAll ?? []).filter((d) => d.statut === "Accepté").length /
            (devisAll ?? []).length) *
            100
        )
      : 0;
 
  // Évolution M vs M-1 (en %)
  const evolutionEncaissements =
    encaissementsPrec > 0
      ? Math.round(((encaissementsMois - encaissementsPrec) / encaissementsPrec) * 100)
      : null;
 
  const evolutionDepenses =
    depensesPrecTotal > 0
      ? Math.round(
          ((depensesMoisTotal - depensesPrecTotal) / depensesPrecTotal) * 100
        )
      : null;
 
  return NextResponse.json({
    encaissementsMois,
    depensesMoisTotal,
    totalImpaye,
    facturesEnRetardCount: facturesEnRetard.length,
    chantiersActifs,
    devisEnAttente,
    tauxConversionDevis,
    evolutionEncaissements,
    evolutionDepenses,
    marge: encaissementsMois - depensesMoisTotal,
  });
}
