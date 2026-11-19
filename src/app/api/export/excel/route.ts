import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../../lib/api/context";
import * as XLSX from "xlsx";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const anneeParam = searchParams.get("annee");
  const annee = anneeParam ? parseInt(anneeParam) : new Date().getFullYear();

  if (!annee || annee < 2020 || annee > 2030) {
    return jsonError("Année invalide.", 400);
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas d'exporter les données.", 403);
  }

  const debut = `${annee}-01-01`;
  const fin   = `${annee}-12-31`;

  const [resFactures, resPaiements, resDepenses, resPointages, resChantiers] =
    await Promise.all([
      ctx.supabase
        .from("factures")
        .select("numero, client_nom, chantier_nom, date, montant, statut")
        .eq("organization_id", ctx.organizationId)
        .gte("date", debut).lte("date", fin)
        .order("date"),

      ctx.supabase
        .from("paiements")
        .select("date, montant, mode, reference, factures(numero, client_nom)")
        .eq("organization_id", ctx.organizationId)
        .gte("date", debut).lte("date", fin)
        .order("date"),

      ctx.supabase
        .from("depenses")
        .select("date, description, categorie, fournisseur, montant, reference, chantiers(nom)")
        .eq("organization_id", ctx.organizationId)
        .gte("date", debut).lte("date", fin)
        .order("date"),

      ctx.supabase
        .from("pointages")
        .select("date, user_nom, chantier_nom, heures, taux_horaire, description")
        .eq("organization_id", ctx.organizationId)
        .gte("date", debut).lte("date", fin)
        .order("date"),

      ctx.supabase
        .from("chantiers")
        .select("nom, statut, budget, avancement, date_debut, date_fin, clients(nom)")
        .eq("organization_id", ctx.organizationId)
        .order("created_at"),
    ]);

  const wb = XLSX.utils.book_new();

  // Onglet 1 : Factures
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowsFactures = (resFactures.data ?? []).map((f: any) => ({
    "Numéro":      f.numero,
    "Client":      f.client_nom,
    "Chantier":    f.chantier_nom ?? "",
    "Date":        f.date,
    "Montant TTC": Number(f.montant) || 0,
    "Statut":      f.statut,
  }));
  const wsFactures = XLSX.utils.json_to_sheet(rowsFactures);
  wsFactures["!cols"] = [
    { wch: 15 }, { wch: 25 }, { wch: 25 },
    { wch: 12 }, { wch: 14 }, { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFactures, "Factures");

  // Onglet 2 : Paiements
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowsPaiements = (resPaiements.data ?? []).map((p: any) => {
    const f = Array.isArray(p.factures) ? p.factures[0] : p.factures;
    return {
      "Date":            p.date,
      "Facture":         f?.numero ?? "",
      "Client":          f?.client_nom ?? "",
      "Montant":         Number(p.montant) || 0,
      "Mode":            p.mode,
      "Référence":       p.reference ?? "",
    };
  });
  const wsPaiements = XLSX.utils.json_to_sheet(rowsPaiements);
  wsPaiements["!cols"] = [
    { wch: 12 }, { wch: 15 }, { wch: 25 },
    { wch: 12 }, { wch: 15 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPaiements, "Paiements");

  // Onglet 3 : Dépenses
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowsDepenses = (resDepenses.data ?? []).map((d: any) => {
    const c = Array.isArray(d.chantiers) ? d.chantiers[0] : d.chantiers;
    return {
      "Date":          d.date,
      "Description":   d.description,
      "Catégorie":     d.categorie,
      "Fournisseur":   d.fournisseur ?? "",
      "Chantier":      c?.nom ?? "",
      "Montant":       Number(d.montant) || 0,
      "Référence":     d.reference ?? "",
    };
  });
  const wsDepenses = XLSX.utils.json_to_sheet(rowsDepenses);
  wsDepenses["!cols"] = [
    { wch: 12 }, { wch: 30 }, { wch: 20 },
    { wch: 20 }, { wch: 20 }, { wch: 12 }, { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDepenses, "Dépenses");

  // Onglet 4 : Pointages
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowsPointages = (resPointages.data ?? []).map((p: any) => ({
    "Date":          p.date,
    "Membre":        p.user_nom ?? "",
    "Chantier":      p.chantier_nom ?? "",
    "Heures":        Number(p.heures) || 0,
    "Taux (?/h)":   Number(p.taux_horaire) || 0,
    "Coût":          Math.round((Number(p.heures) || 0) * (Number(p.taux_horaire) || 0) * 100) / 100,
    "Description":   p.description ?? "",
  }));
  const wsPointages = XLSX.utils.json_to_sheet(rowsPointages);
  wsPointages["!cols"] = [
    { wch: 12 }, { wch: 20 }, { wch: 25 },
    { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPointages, "Pointages");

  // Onglet 5 : Chantiers
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowsChantiers = (resChantiers.data ?? []).map((c: any) => {
    const client = Array.isArray(c.clients) ? c.clients[0] : c.clients;
    return {
      "Nom":           c.nom,
      "Client":        client?.nom ?? "",
      "Statut":        c.statut,
      "Budget":        Number(c.budget) || 0,
      "Avancement %":  c.avancement,
      "Début":         c.date_debut ?? "",
      "Fin prévue":    c.date_fin ?? "",
    };
  });
  const wsChantiers = XLSX.utils.json_to_sheet(rowsChantiers);
  wsChantiers["!cols"] = [
    { wch: 25 }, { wch: 20 }, { wch: 15 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsChantiers, "Chantiers");

  // Onglet 6 : Résumé
  const totalCA       = rowsFactures.reduce((s, r) => s + r["Montant TTC"], 0);
  const totalEncaisse = rowsPaiements.reduce((s, r) => s + r["Montant"], 0);
  const totalCharges  = rowsDepenses.reduce((s, r) => s + r["Montant"], 0);
  const totalHeures   = rowsPointages.reduce((s, r) => s + r["Heures"], 0);
  const totalMO       = rowsPointages.reduce((s, r) => s + r["Coût"], 0);

  const wsResume = XLSX.utils.aoa_to_sheet([
    [`Rapport Enit ? ${annee}`],
    [],
    ["Indicateur", "Valeur"],
    ["Chiffre d'affaires facturé (TTC)", totalCA],
    ["Montant encaissé", totalEncaisse],
    ["Reste à encaisser", totalCA - totalEncaisse],
    [],
    ["Total dépenses", totalCharges],
    ["Coût main-d'?uvre", totalMO],
    ["Total charges", totalCharges + totalMO],
    [],
    ["Marge brute estimée", totalCA - totalCharges - totalMO],
    [],
    ["Nombre de factures", rowsFactures.length],
    ["Nombre de paiements", rowsPaiements.length],
    ["Nombre de dépenses", rowsDepenses.length],
    ["Heures pointées", totalHeures],
  ]);
  wsResume["!cols"] = [{ wch: 35 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsResume, "Résumé");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const nomFichier = `Enit-${annee}.xlsx`;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichier}"`,
    },
  });
}