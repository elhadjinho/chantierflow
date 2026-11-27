import { NextResponse, type NextRequest } from "next/server";
import { stripe } from "../../../../lib/stripe.server";
import { createAdminClient } from "../../../../lib/supabase/admin";

export const runtime = "nodejs";

type StripeObject = Record<string, unknown>;

function metadataOf(value: unknown): Record<string, string> {
  return value && typeof value === "object"
    ? (value as { metadata?: Record<string, string> }).metadata ?? {}
    : {};
}

async function updateOrganization(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  values: Record<string, unknown>,
) {
  const { error } = await admin
    .from("organizations")
    .update(values)
    .eq("id", organizationId);

  if (error) {
    console.error("Échec de mise à jour de l'abonnement :", error);
    throw new Error("Impossible de mettre à jour l'abonnement.");
  }
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET est manquante.");
    return NextResponse.json({ error: "Webhook non configuré." }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Signature manquante." }, { status: 400 });
  }

  const body = await request.text();
  let event: ReturnType<typeof stripe.webhooks.constructEvent>;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    console.error("Signature du webhook Stripe invalide :", error);
    return NextResponse.json({ error: "Webhook invalide." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as unknown as StripeObject;
        const metadata = metadataOf(session);
        const organizationId = metadata.organizationId;
        const plan = metadata.plan;
        const subscription = session.subscription;
        const subscriptionId =
          typeof subscription === "string"
            ? subscription
            : subscription && typeof subscription === "object"
              ? (subscription as { id?: string }).id
              : undefined;

        if (!organizationId || !plan || !subscriptionId) {
          throw new Error("Métadonnées d'abonnement manquantes dans checkout.session.completed.");
        }

        await updateOrganization(admin, organizationId, {
          plan,
          plan_statut: "actif",
          stripe_subscription_id: subscriptionId,
        });
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as unknown as StripeObject;
        const metadata = metadataOf(subscription);
        const organizationId = metadata.organizationId;
        const subscriptionId = subscription.id;

        if (!organizationId || typeof subscriptionId !== "string") {
          throw new Error("Métadonnées manquantes sur l'abonnement Stripe.");
        }

        const stripeStatus = String(subscription.status ?? "");
        const planStatus =
          event.type === "customer.subscription.deleted" || stripeStatus === "canceled"
            ? "annulé"
            : stripeStatus === "past_due" || stripeStatus === "unpaid"
              ? "en_retard"
              : stripeStatus === "active" || stripeStatus === "trialing"
                ? "actif"
                : "inactif";

        const periodEnd =
          typeof subscription.current_period_end === "number"
            ? new Date(subscription.current_period_end * 1000).toISOString()
            : null;

        await updateOrganization(admin, organizationId, {
          plan: event.type === "customer.subscription.deleted" ? "gratuit" : metadata.plan ?? "pro",
          plan_statut: planStatus,
          stripe_subscription_id: subscriptionId,
          plan_expire_le: periodEnd,
        });
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as unknown as StripeObject;
        const subscriptionValue = invoice.subscription;
        const subscriptionId =
          typeof subscriptionValue === "string"
            ? subscriptionValue
            : subscriptionValue && typeof subscriptionValue === "object"
              ? (subscriptionValue as { id?: string }).id
              : undefined;

        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          const organizationId = subscription.metadata.organizationId;
          if (!organizationId) {
            throw new Error("Organisation absente des métadonnées de l'abonnement.");
          }

          await updateOrganization(admin, organizationId, {
            plan_statut: "en_retard",
          });
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    // Stripe doit recevoir une réponse 5xx pour retenter un événement non traité.
    console.error(`Échec du traitement du webhook Stripe ${event.id} :`, error);
    return NextResponse.json({ error: "Traitement du webhook impossible." }, { status: 500 });
  }
}
