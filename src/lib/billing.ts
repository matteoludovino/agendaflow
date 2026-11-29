import Stripe from "stripe"
import type { Plan } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { stripe } from "@/lib/stripe"
import { PLANS } from "@/lib/constants/plans"

/**
 * Plans follow Stripe. Webhooks and the page a checkout lands on only say which subscription
 * changed; syncSubscription() reads it back from Stripe and applies what it says. Events that
 * arrive late, twice, out of order or not at all can't leave a user on the wrong plan.
 */

/** Statuses that keep a paid plan (past_due: Stripe is still retrying the card). */
const PAYING = new Set<Stripe.Subscription.Status>(["active", "trialing", "past_due"])

export function planFor(subscription: Stripe.Subscription): Plan {
  if (!PAYING.has(subscription.status)) return "FREE"
  const priceId = subscription.items.data[0]?.price.id
  const plan = Object.values(PLANS).find((p) => p.stripePriceId && p.stripePriceId === priceId)
  return plan?.id ?? "FREE"
}

function isMissing(error: unknown): boolean {
  return (
    error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing"
  )
}

export async function syncSubscription(subscriptionId: string): Promise<void> {
  let subscription: Stripe.Subscription
  try {
    subscription = await stripe.subscriptions.retrieve(subscriptionId)
  } catch (error) {
    if (isMissing(error)) return
    throw error
  }

  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id
  const userId = subscription.metadata?.userId
  const user = await prisma.user.findFirst({
    where: { OR: [{ stripeCustomerId: customerId }, ...(userId ? [{ id: userId }] : [])] },
    select: { id: true, plan: true, stripeSubId: true },
  })
  if (!user) return

  const plan = planFor(subscription)
  // An old subscription ending doesn't touch a user who has since subscribed again.
  if (plan === "FREE" && user.stripeSubId && user.stripeSubId !== subscription.id) return

  const paying = plan !== "FREE"
  await prisma.user.update({
    where: { id: user.id },
    data: {
      plan,
      stripeCustomerId: customerId,
      stripeSubId: paying ? subscription.id : null,
      planExpiresAt: paying ? new Date(subscription.current_period_end * 1000) : null,
    },
  })

  if (plan !== user.plan) {
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "PLAN_UPGRADED",
        title: paying ? "Plano ativado!" : "Assinatura encerrada",
        message: paying
          ? `Seu plano ${PLANS[plan].name} está ativo. Aproveite todos os recursos!`
          : "Sua assinatura terminou. Você voltou ao plano Free.",
      },
    })
  }
}

/** After a checkout, the customer's subscription that decides the plan: a paying one first. */
export async function syncCustomer(customerId: string): Promise<void> {
  const { data } = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 10,
  })
  const current = data.find((s) => PAYING.has(s.status)) ?? data[0]
  if (current) await syncSubscription(current.id)
}
