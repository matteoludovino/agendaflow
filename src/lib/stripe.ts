import Stripe from "stripe"

/** Pinned so a Stripe SDK update can't change response shapes under us. */
export const STRIPE_API_VERSION = "2025-02-24.acacia" as const

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_placeholder_build_only", {
  apiVersion: STRIPE_API_VERSION,
  typescript: true,
})
