// Recherche globale : clients, devis, factures, chantiers
 
import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
 
type ResultatRecherche = {
  type: "client" | "devis" | "facture" | "chantier";
  id: string;
  label: string;
  soustitre?: string;
  lien: string;
};
 
export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;
 
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
 
  if (q.length < 2) return NextResponse.json({ resultats: [] });
 
  const orgId = ctx.organizationId;
  const recherche = `%${q}%`;
 
  const [
    { data: clients },
    { data: devis },
    { data: factures },
    { data: chantiers },
  ] = await Promise.all([
    ctx.supabase
      .from("clients")
      .select("id, nom, email")
      .eq("organization_id", orgId)
      .or(`nom.ilike.${recherche},email.ilike.${recherche}`)
      .limit(5),
 
    ctx.supabase
      .from("devis")
      .select("id, numero, statut, client:clients(nom)")
      .eq("organization_id", orgId)
      .ilike("numero", recherche)
      .limit(5),
 
    ctx.supabase
      .from("factures")
      .select("id, numero, statut, client:clients(nom)")
      .eq("organization_id", orgId)
      .ilike("numero", recherche)
      .limit(5),
 
    ctx.supabase
      .from("chantiers")
      .select("id, nom, statut")
      .eq("organization_id", orgId)
      .ilike("nom", recherche)
      .limit(5),
  ]);
 
  const resultats: ResultatRecherche[] = [];
 
  for (const c of clients ?? []) {
    resultats.push({
      type: "client",
      id: c.id,
      label: c.nom as string,
      soustitre: c.email as string,
      lien: "/clients",
    });
  }
 
  for (const d of devis ?? []) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resultats.push({
      type: "devis",
      id: d.id,
      label: d.numero as string,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      soustitre: `${(d.client as any)?.nom ?? ""} ? ${d.statut}`,
      lien: "/devis",
    });
  }
 
  for (const f of factures ?? []) {
    resultats.push({
      type: "facture",
      id: f.id,
      label: f.numero as string,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      soustitre: `${(f.client as any)?.nom ?? ""} ? ${f.statut}`,
      lien: "/factures",
    });
  }
 
  for (const ch of chantiers ?? []) {
    resultats.push({
      type: "chantier",
      id: ch.id,
      label: ch.nom as string,
      soustitre: ch.statut as string,
      lien: "/chantiers",
    });
  }
 
  return NextResponse.json({ resultats });
}
