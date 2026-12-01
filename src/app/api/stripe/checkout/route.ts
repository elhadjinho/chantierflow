import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, isResponse, jsonError, readJsonObject } from "../../../../lib/api/context";
import { stripe } from "../../../../lib/stripe.server";
import { createAdminClient } from "../../../../lib/supabase/admin";

const PRICE_IDS: Record<string, Record<string, string>> = {
  pro: {
    monthly: process.env.STRIPE_PRICE_PRO_MONTHLY ?? "",
    yearly:  process.env.STRIPE_PRICE_PRO_YEARLY  ?? "",
  },
  business: {
    monthly: process.env.STRIPE_PRICE_BUSINESS_MONTHLY ?? "",
    yearly:  process.env.STRIPE_PRICE_BUSINESS_YEARLY  ?? "",
  },
};

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonObject(request);
    if (!body) return jsonError("Données invalides.", 400);

    const plan    = typeof body.plan    === "string" ? body.plan    : "";
    const periode = typeof body.periode === "string" ? body.periode : "";

    if (!["pro", "business"].includes(plan)) {
      return jsonError("Plan invalide.", 400);
    }
    if (!["monthly", "yearly"].includes(periode)) {
      return jsonError("Période invalide.", 400);
    }

    const priceId = PRICE_IDS[plan]?.[periode];
    if (!priceId) {
      return jsonError(
        "Configuration Stripe incomplète. Vérifiez STRIPE_PRICE_* dans .env.local.",
        500,
      );
    }

    const ctx = await getAuthContext();
    if (isResponse(ctx)) return ctx.response;

    if (!["owner", "admin"].includes(ctx.role)) {
      return jsonError("Seul le propriétaire ou l'administrateur peut gérer l'abonnement.", 403);
    }

    const { data: org, error: orgError } = await ctx.supabase
      .from("organizations")
      .select("stripe_customer_id, name")
      .eq("id", ctx.organizationId)
      .single();

    if (orgError || !org) {
      return jsonError("Organisation introuvable.", 404);
    }

    let customerId = org.stripe_customer_id as string | null;

    if (!customerId) {
      const customer = await stripe.customers.create({
        name:  org.name as string,
        email: ctx.user.email ?? undefined,
        metadata: { organizationId: ctx.organizationId },
      });
      customerId = customer.id;

      // L'abonnement est géré côté serveur uniquement (clé service_role).
      await createAdminClient()
        .from("organizations")
        .update({ stripe_customer_id: customerId })
        .eq("id", ctx.organizationId);
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      customer:    customerId,
      mode:        "subscription",
      line_items:  [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/abonnement?success=1`,
      cancel_url:  `${appUrl}/abonnement?cancelled=1`,
      metadata:    { organizationId: ctx.organizationId, plan, periode },
      subscription_data: {
        metadata: { organizationId: ctx.organizationId, plan },
      },
      allow_promotion_codes:      true,
      billing_address_collection: "auto",
    });

    if (!session.url) {
      return jsonError("Stripe n'a pas renvoyé d'URL de paiement.", 500);
    }

    return NextResponse.json({ url: session.url });

  } catch (error) {
    console.error("Erreur Stripe checkout :", error);
    return jsonError(
      error instanceof Error
        ? error.message
        : "Erreur lors de la création de la session de paiement.",
      500,
    );
  }
}