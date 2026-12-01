import { NextResponse } from "next/server";
import { getAuthContext, isResponse } from "../../../lib/api/context";

import {PLANS, type NomPlan } from "../../../lib/stripe";

export async function GET(){
    const ctx = await getAuthContext();
     if (isResponse(ctx)) return ctx.response;

    const notifcations: Array<{
        id: string;
        type: string;
        titre: string;
        message: string;
        lu: boolean;
        lien?: string;
        createdAt: string;
    }> = [];

    const maintenant = new Date ();

    const aujd = maintenant.toISOString().split("T")[0];

    const { data: facturesRetard} = await ctx.supabase
        .from("factures")
        .select("id, numero, client:clients(nom), date_echeance")
        .eq("organization_id", ctx.organizationId)
        .eq("statut", "À payer")
        .lt("date_echeance", aujd)
        .limit(5);
    
    for(const f of facturesRetard ??[]) {
        const client = (Array.isArray(f.client) ? f.client[0] : f.client) as { nom?: string } | null | undefined;
        const clientNom = client?.nom ?? "Client inconnu";
        notifcations.push({
            id: `facture-retard-${f.id}`,
            type: "facture_en_retard",
            titre: "Facture en retard",
            message: `La facture ${f.numero} de ${clientNom} est en retard.`,
            lu: false,
            lien: "/factures",
            createdAt: maintenant.toISOString(),


                
        });
    }

    const il_y_a_30j = new Date(maintenant);
    il_y_a_30j.setDate(il_y_a_30j.getDate() - 30);
    const { data: devisExpires } = await ctx.supabase
    .from("devis")
    .select("id, numero")
    .eq("organization_id", ctx.organizationId)
    .eq("statut", "Envoyé")
    .lt("date", il_y_a_30j.toISOString().split("T")[0])
    .limit(3);

    if((devisExpires ?? []).length > 0){
        notifcations.push({
            id: `devis-expires-${aujd}`,
            type: "devis_expire",
            titre: "Devis sans réponse",
            message: `${devisExpires!.length} devis envoyé(s) il y a plus de 30 jours sans réponse.`,
            lu: false,
            lien: "/devis",
            createdAt: maintenant.toISOString(),

        });

    }
    const { data: org } = await ctx.supabase
        .from("organizations")
        .select("plan")
        .eq("id", ctx.organizationId)
        .single();
    const plan = ((org?.plan as string) ?? "gratuit") as NomPlan;
    const limitesCounts: Array<{ table: string; limite: number; label: string; lien: string }> = [
        { table: "clients", limite: PLANS[plan].limites.clients, label: "clients", lien: "/clients" },
        { table: "chantiers", limite: PLANS[plan].limites.chantiers, label: "chantiers", lien: "/chantiers" },
    ];

    for ( const {table, limite, label} of limitesCounts){
        if(limite === Infinity) continue;
        const { count } = await ctx.supabase
            .from(table)
            .select("id", {count: "exact", head:true})
            .eq("organization_id", ctx.organizationId);
        
        if (count !== null && count/ limite >= 0.8) {
            notifcations.push({
                id: `limite-${table}`,
                type: "limite_plan",
                titre: "Limite plan approchée",
                message: `Vous avez utilisé ${count}/${limite} ${label}. Pensez à passer à un plan supérieur.`,
                lu: false,
                lien: "/abonnement",
                createdAt: maintenant.toISOString(),

            });
        }
    }

    const { data:stocksBas} = await ctx.supabase
        .from("materiaux")
        .select("id, nom, stock_actuel, seuil_alerte")
        .eq("organization_id", ctx.organizationId)
        .gt("seuil_alerte", 0)
        .limit(10);
    
    const alertesStock = (stocksBas ?? []).filter(
        (m: { stock_actuel: number | string; seuil_alerte: number | string }) =>
            Number(m.stock_actuel) <= Number(m.seuil_alerte)
    );

    if (alertesStock.length > 0){
        notifcations.push({
            id: `stock-bas-${aujd}`,
            type: "stock_bas",
            titre: "Stock faible",
            message: `${alertesStock.length} matériau(x) en dessous du seuil d'alerte.`,
            lu: false,
            lien: "/stocks",
            createdAt: maintenant.toISOString(),

        });
    }

    return NextResponse.json({notifcations});







    
}