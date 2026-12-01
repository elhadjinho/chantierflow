import { NextResponse, type NextRequest } from "next/server";
import { stripe } from "../../../../lib/stripe.server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { PLANS } from "../../../../lib/stripe";


async function mettreAJourPlan(
  supabase: ReturnType<typeof createAdminClient>,
  organizationId: string,
  plan: string,
  statut: string,
  subscriptionId: string,
  expireLeTimestamp?: number | null,
) {
  const { error } = await supabase
    .from("organizations")
    .update({
      plan,
      plan_statut: statut,
      stripe_subscription_id: subscriptionId,
      plan_expire_le: expireLeTimestamp
        ? new Date(expireLeTimestamp * 1000).toISOString()
        : null,
    })
    .eq("id", organizationId);

  // Une erreur ici fait répondre 500 : Stripe réessaiera l'envoi du webhook.
  if (error) {
    throw new Error(`Mise à jour du plan impossible : ${error.message}`);
  }
}

export async function POST(request: NextRequest) {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Signature manquante." }, { status: 400 });
  }

  let event: ReturnType<typeof stripe.webhooks.constructEvent>;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err) {
    console.error("Webhook Stripe invalide :", err);
    return NextResponse.json({ error: "Webhook invalide." }, { status: 400 });
  }

  // Le webhook n'a pas de session utilisateur : il faut la clé service_role.
  const supabase = createAdminClient();

  // On cast en Record pour éviter les problèmes de types selon la version Stripe
  const obj = event.data.object as unknown as Record<string, unknown>;

  switch (event.type) {
    case "checkout.session.completed": {
      const orgId = (obj.metadata as Record<string, string> | null)?.organizationId;
      const plan = (obj.metadata as Record<string, string> | null)?.plan ?? "pro";
      const subId = obj.subscription as string;

      if (orgId && subId) {
        await mettreAJourPlan(supabase, orgId, plan, "actif", subId);
      }
      break;
    }

    case "customer.subscription.updated": {
      const metadata = (obj.metadata as Record<string, string> | null);
      const orgId = metadata?.organizationId;
      const plan = metadata?.plan ?? "pro";
      const status = obj.status as string;
      const subId = obj.id as string;

      // current_period_end existe sur l'objet Stripe mais les types varient selon la version
      const periodEnd = (obj as Record<string, unknown>).current_period_end as number | undefined;

      const statut =
        status === "active" ? "actif" :
        status === "past_due" ? "en_retard" :
        status === "canceled" ? "annulé" : "actif";

      if (orgId) {
        await mettreAJourPlan(supabase, orgId, plan, statut, subId, periodEnd ?? null);
      }
      break;
    }

    case "customer.subscription.deleted": {
      const metadata = (obj.metadata as Record<string, string> | null);
      const orgId = metadata?.organizationId;
      const subId = obj.id as string;

      if (orgId) {
        await mettreAJourPlan(supabase, orgId, "gratuit", "annulé", subId);
      }
      break;
    }

    case "invoice.payment_failed": {
      // subscription est présent sur l'objet Invoice mais les types varient
      const subId = (obj as Record<string, unknown>).subscription as string | null;

      if (subId) {
        const sub = await stripe.subscriptions.retrieve(subId);
        const orgId = (sub.metadata as Record<string, string>)?.organizationId;

        if (orgId) {
          await supabase
            .from("organizations")
            .update({ plan_statut: "en_retard" })
            .eq("id", orgId);
        }
      }
      break;
    }
  }

  return NextResponse.json({ received: true });
}