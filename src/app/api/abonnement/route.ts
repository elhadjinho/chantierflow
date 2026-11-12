import { NextResponse } from "next/server";
import { getAuthContext, isResponse, jsonError } from "../../../lib/api/context";
import {stripe} from "../../../lib/stripe.server";
import { PLANS } from "../../../lib/stripe";
export async function GET() {
  const ctx = await getAuthContext();
  if (isResponse(ctx)) return ctx.response;

  const { data: org } = await ctx.supabase
    .from("organizations")
    .select("plan, plan_statut, plan_expire_le, essai_termine_le, stripe_subscription_id")
    .eq("id", ctx.organizationId)
    .single();

  if (!org) return jsonError("Organisation introuvable.", 404);

  const plan = (org.plan as string) ?? "gratuit";
  const maintenant = new Date();
  const essaiExpire = org.essai_termine_le
    ? new Date(org.essai_termine_le as string) < maintenant
    : true;

  const joursEssaiRestants = org.essai_termine_le && !essaiExpire
    ? Math.ceil(
        (new Date(org.essai_termine_le as string).getTime() - maintenant.getTime()) /
        (1000 * 60 * 60 * 24),
      )
    : 0;

  return NextResponse.json({
    plan,
    planStatut: org.plan_statut,
    planExpireLe: org.plan_expire_le,
    aAbonnement: !!org.stripe_subscription_id,
    essaiExpire,
    joursEssaiRestants,
    peutGerer: ["owner", "admin"].includes(ctx.role),
    details: PLANS[plan as keyof typeof PLANS] ?? PLANS.gratuit,
  });
}