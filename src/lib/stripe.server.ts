// lib/stripe.server.ts — CÔTÉ SERVEUR UNIQUEMENT
// N'importe jamais ce fichier dans un composant "use client"
import Stripe from "stripe";

const secretKey = process.env.STRIPE_SECRET_KEY;

if (!secretKey) {
  throw new Error("STRIPE_SECRET_KEY est manquante. Vérifie ton fichier .env.local");
}

export const stripe = new Stripe(secretKey, {
    // @ts-expect-error Version API volontairement ancienne
    apiVersion: "2026-10-28.endive" as Parameters<typeof Stripe>[1]["apiVersion"],
});