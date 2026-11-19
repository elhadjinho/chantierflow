import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../../lib/api/context";
import { stripe } from "../../../../lib/stripe.server";
import { PLANS } from "../../../../lib/stripe";

export async function POST(){
    const ctx = await getAuthContext();
    if (isResponse(ctx)) return ctx.response;

    if(!["owner", "admin"].includes(ctx.role)){
        return jsonError("Accès non autorisé.", 403);
    }

    const { data :org} = await ctx.supabase
        .from("organizations")
        .select("stripe_customer_id")
        .eq("id",ctx.organizationId)
        .single();
    if (!org?.stripe_customer_id){
        return jsonError("Aucun abonnement actif.", 400);

    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const session = await stripe.billingPortal.sessions.create({
        customer: org.stripe_customer_id as string,
        return_url: `${appUrl}/abonnement`,

    });

    return NextResponse.json({url: session.url});
}