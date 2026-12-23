import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse } from "../../../lib/api/context";

// Recherche globale (palette de commandes) : quelques résultats par type
// d'entité, pour sauter directement sur un client, un chantier, un devis
// ou une facture depuis n'importe quelle page. Chaque page de liste lit
// le paramètre ?q= pour pré-remplir sa propre recherche.
const LIMITE_PAR_TYPE = 5;

type Resultat = {
  type: "client" | "chantier" | "devis" | "facture";
  label: string;
  sousTitre: string;
  href: string;
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";

  if (q.length < 2) {
    return NextResponse.json({ resultats: [] });
  }

  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const motif = `%${q.replace(/[%_]/g, "\\$&")}%`;

  const [clients, chantiers, devis, factures] = await Promise.all([
    ctx.supabase
      .from("clients")
      .select("id, nom, entreprise")
      .eq("organization_id", ctx.organizationId)
      .or(`nom.ilike.${motif},entreprise.ilike.${motif}`)
      .limit(LIMITE_PAR_TYPE),

    ctx.supabase
      .from("chantiers")
      .select("id, nom")
      .eq("organization_id", ctx.organizationId)
      .ilike("nom", motif)
      .limit(LIMITE_PAR_TYPE),

    ctx.supabase
      .from("devis")
      .select("id, numero, client_nom")
      .eq("organization_id", ctx.organizationId)
      .or(`numero.ilike.${motif},client_nom.ilike.${motif}`)
      .limit(LIMITE_PAR_TYPE),

    ctx.supabase
      .from("factures")
      .select("id, numero, client_nom")
      .eq("organization_id", ctx.organizationId)
      .or(`numero.ilike.${motif},client_nom.ilike.${motif}`)
      .limit(LIMITE_PAR_TYPE),
  ]);

  const resultats: Resultat[] = [
    ...(clients.data ?? []).map((c): Resultat => ({
      type: "client",
      label: c.entreprise || c.nom,
      sousTitre: "Client",
      href: `/clients?q=${encodeURIComponent(c.nom)}`,
    })),
    ...(chantiers.data ?? []).map((c): Resultat => ({
      type: "chantier",
      label: c.nom,
      sousTitre: "Chantier",
      href: `/chantiers?q=${encodeURIComponent(c.nom)}`,
    })),
    ...(devis.data ?? []).map((d): Resultat => ({
      type: "devis",
      label: d.numero,
      sousTitre: `Devis · ${d.client_nom}`,
      href: `/devis?q=${encodeURIComponent(d.numero)}`,
    })),
    ...(factures.data ?? []).map((f): Resultat => ({
      type: "facture",
      label: f.numero,
      sousTitre: `Facture · ${f.client_nom}`,
      href: `/factures?q=${encodeURIComponent(f.numero)}`,
    })),
  ];

  return NextResponse.json({ resultats });
}
