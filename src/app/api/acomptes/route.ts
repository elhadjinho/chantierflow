import { NextResponse, type NextRequest } from "next/server";
import {
  getAuthContext,
  isResponse,
  isUuid,
  jsonError,
  readJsonObject,
} from "../../../lib/api/context";
import { messageRpc } from "../../../lib/api/documents";
import { ACOMPTE_SELECT, euro, toAcompte, type AcompteRow } from "../../../lib/api/acomptes";
import { chargerDelaiPaiement } from "../../../lib/echeance";
import {
  TYPES_ACOMPTE, arrondi, calculerAcompte, libelleParDefaut, resteADemander, type TypeAcompte,
} from "../../../lib/acomptes";

type FactureInfo = { id: string; numero: string; client_nom: string; montant: number | string };

/** Acomptes de l'entreprise, avec la facture à laquelle chacun se rattache. */
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("acomptes")
    .select(ACOMPTE_SELECT)
    .eq("organization_id", ctx.organizationId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur lecture acomptes :", error.code);
    return jsonError("Impossible de charger les acomptes.", 500);
  }

  const lignes = (data ?? []) as unknown as AcompteRow[];
  const ids = [...new Set(lignes.map((a) => a.facture_id))];

  const factures = new Map<string, FactureInfo>();
  if (ids.length > 0) {
    const { data: fs } = await ctx.supabase
      .from("factures")
      .select("id, numero, client_nom, montant")
      .eq("organization_id", ctx.organizationId)
      .in("id", ids);
    for (const f of (fs ?? []) as FactureInfo[]) factures.set(f.id, f);
  }

  const delaiPaiement = await chargerDelaiPaiement(ctx.supabase, ctx.organizationId);

  return NextResponse.json({
    delaiPaiement,
    acomptes: lignes.map((row) => {
      const f = factures.get(row.facture_id);
      return {
        ...toAcompte(row),
        factureNumero:  f?.numero ?? "",
        clientNom:      f?.client_nom ?? "",
        montantFacture: Number(f?.montant) || 0,
      };
    }),
  });
}

/** Crée un acompte ou une situation de travaux sur une facture. */
export async function POST(request: NextRequest) {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  if (!["owner", "admin", "manager", "accountant"].includes(ctx.role)) {
    return jsonError("Votre rôle ne permet pas de créer un acompte.", 403);
  }

  const body = await readJsonObject(request);
  if (!body) return jsonError("Données invalides.", 400);

  if (!isUuid(body.factureId)) return jsonError("Sélectionnez une facture.", 400);

  const type = (TYPES_ACOMPTE as readonly unknown[]).includes(body.type)
    ? (body.type as TypeAcompte)
    : null;
  if (!type) return jsonError("Type invalide (acompte ou situation de travaux).", 400);

  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return jsonError("La date est obligatoire.", 400);
  }

  const nombreOuNull = (v: unknown) =>
    v === undefined || v === null || v === "" ? null : Number(v);

  const { data: facture } = await ctx.supabase
    .from("factures")
    .select("id, numero, client_nom, montant, statut")
    .eq("id", body.factureId)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();

  if (!facture) return jsonError("Facture introuvable.", 404);
  if (facture.statut === "Payée") {
    return jsonError("Cette facture est déjà entièrement payée.", 409);
  }

  const montantFacture = Number(facture.montant);
  const calcul = calculerAcompte({
    montantFacture,
    tauxTva: Number(body.tauxTva),
    pourcentage: nombreOuNull(body.pourcentage),
    montantHt: nombreOuNull(body.montantHt),
  });
  if ("erreur" in calcul) return jsonError(calcul.erreur, 400);

  // Ce qui a déjà été demandé sur cette facture (acomptes et situations confondus).
  const { data: existants } = await ctx.supabase
    .from("acomptes")
    .select("montant_ttc, type")
    .eq("organization_id", ctx.organizationId)
    .eq("facture_id", facture.id);

  const liste = (existants ?? []) as { montant_ttc: number | string; type: string }[];
  const dejaDemande = arrondi(liste.reduce((s, a) => s + (Number(a.montant_ttc) || 0), 0));
  const reste = resteADemander(montantFacture, dejaDemande);

  if (calcul.montantTtc > reste + 0.01) {
    return jsonError(
      `Ce montant (${euro(calcul.montantTtc)}) dépasse ce qu'il reste à demander sur la facture ${facture.numero} (${euro(reste)}).`,
      400,
    );
  }

  const description =
    (typeof body.description === "string" ? body.description.trim().slice(0, 500) : "") ||
    libelleParDefaut(type, calcul.pourcentage, liste.filter((a) => a.type === "Situation").length + 1);

  const { data: id, error } = await ctx.supabase.rpc("creer_acompte", {
    p_facture_id: facture.id,
    p_type: type,
    p_description: description,
    p_montant_ht: calcul.montantHt,
    p_taux_tva: Number(body.tauxTva),
    p_pourcentage: calcul.pourcentage,
    p_date: body.date,
  });

  if (error || typeof id !== "string") {
    console.error("Erreur création acompte :", error?.code);
    return jsonError(messageRpc(error ?? {}, "Impossible de créer l'acompte."), 400);
  }

  const { data: row, error: lectureError } = await ctx.supabase
    .from("acomptes")
    .select(ACOMPTE_SELECT)
    .eq("id", id)
    .single();

  if (lectureError || !row) {
    return jsonError("L'acompte a été créé mais n'a pas pu être relu.", 500);
  }

  return NextResponse.json(
    {
      acompte: {
        ...toAcompte(row as unknown as AcompteRow),
        factureNumero: facture.numero as string,
        clientNom: facture.client_nom as string,
        montantFacture,
      },
    },
    { status: 201 },
  );
}
