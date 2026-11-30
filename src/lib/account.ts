import Stripe from "stripe"
import { prisma } from "@/lib/prisma"
import { stripe } from "@/lib/stripe"

export class BillingUnavailableError extends Error {}

function alreadyGone(error: unknown): boolean {
  return (
    error instanceof Stripe.errors.StripeInvalidRequestError &&
    (error.code === "resource_missing" || /canceled/i.test(error.message))
  )
}

/**
 * Deletes a professional's account and everything in it: services, hours, blocked days,
 * appointments (with their clients' details) and notifications. The subscription is cancelled at
 * Stripe first; if Stripe can't be reached, nothing is deleted, so no one keeps paying for an
 * account that's gone. Stripe keeps its own payment records.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { stripeSubId: true },
  })
  if (!user) return

  if (user.stripeSubId) {
    try {
      await stripe.subscriptions.cancel(user.stripeSubId)
    } catch (error) {
      if (!alreadyGone(error))
        throw new BillingUnavailableError("Stripe unavailable", { cause: error })
    }
  }

  await prisma.$transaction([
    // Appointments point at the professional and their services without cascading.
    prisma.appointment.deleteMany({ where: { professionalId: userId } }),
    prisma.user.delete({ where: { id: userId } }),
  ])
}
