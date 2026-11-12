import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../../lib/api/context";
import { genererFEC, nomFichierFEC } from "../../../../lib/fec";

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
    return jsonError("Votre rôle ne permet pas d'exporter les écritures comptables.", 403);
  }

  const debut = `${annee}-01-01`;
  const fin   = `${annee}-12-31`;

  // Récupère factures, paiements, dépenses de l'année
  const [resFactures, resPaiements, resDepenses, resOrg] = await Promise.all([
    ctx.supabase
      .from("factures")
      .select("numero, client_nom, date, montant, lignes")
      .eq("organization_id", ctx.organizationId)
      .gte("date", debut)
      .lte("date", fin)
      .order("date"),

    ctx.supabase
      .from("paiements")
      .select("id, montant, date, mode, reference, factures(numero, client_nom)")
      .eq("organization_id", ctx.organizationId)
      .gte("date", debut)
      .lte("date", fin)
      .order("date"),

    ctx.supabase
      .from("depenses")
      .select("id, description, categorie, fournisseur, montant, date, reference")
      .eq("organization_id", ctx.organizationId)
      .gte("date", debut)
      .lte("date", fin)
      .order("date"),

    ctx.supabase
      .from("organization_settings")
      .select("identifiant_legal")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle(),
  ]);

  if (resFactures.error || resPaiements.error || resDepenses.error) {
    console.error("Erreur export FEC");
    return jsonError("Impossible de récupérer les données comptables.", 500);
  }

  // Transforme les paiements (jointure factures)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paiements = (resPaiements.data ?? []).map((p: any) => {
    const f = Array.isArray(p.factures) ? p.factures[0] : p.factures;
    return {
      id: p.id as string,
      factureNumero: (f?.numero as string) ?? "",
      clientNom: (f?.client_nom as string) ?? "Client inconnu",
      montant: Number(p.montant) || 0,
      date: p.date as string,
      mode: (p.mode as string) ?? "Virement",
      reference: (p.reference as string) ?? "",
    };
  });

  // SIREN depuis les paramètres (identifiant_legal)
  const identifiant = (resOrg.data?.identifiant_legal as string | null) ?? "";
  const siren = identifiant.replace(/\s/g, "").slice(0, 9) || "000000000";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const factures = (resFactures.data ?? []).map((f: any) => ({
    numero: f.numero as string,
    clientNom: f.client_nom as string,
    date: f.date as string,
    montant: Number(f.montant) || 0,
    lignes: Array.isArray(f.lignes) ? f.lignes : [],
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const depenses = (resDepenses.data ?? []).map((d: any) => ({
    id: d.id as string,
    description: d.description as string,
    categorie: d.categorie as string,
    fournisseur: (d.fournisseur as string) ?? "",
    montant: Number(d.montant) || 0,
    date: d.date as string,
    reference: (d.reference as string) ?? "",
  }));

  const contenu = genererFEC({ factures, paiements, depenses, annee, siren });
  const nomFichier = nomFichierFEC(siren, annee);

  return new NextResponse(contenu, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomFichier}"`,
    },
  });
}