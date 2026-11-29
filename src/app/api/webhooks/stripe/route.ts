import { NextResponse } from "next/server"
import type Stripe from "stripe"
import { stripe } from "@/lib/stripe"
import { prisma } from "@/lib/prisma"
import { syncSubscription } from "@/lib/billing"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null
  return typeof value === "string" ? value : value.id
}

/**
 * Stripe's events only say which subscription changed; syncSubscription() reads it back from
 * Stripe. A failure answers 500, so Stripe retries the event.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  const signature = req.headers.get("stripe-signature")
  if (!secret || !signature) {
    return NextResponse.json({ error: "Configuração de webhook ausente" }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, secret)
  } catch {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 400 })
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const subscriptionId = idOf(event.data.object.subscription)
        if (subscriptionId) await syncSubscription(subscriptionId)
        break
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object.id)
        break
      case "invoice.payment_succeeded":
      case "invoice.payment_failed": {
        const subscriptionId = idOf(event.data.object.subscription)
        if (subscriptionId) await syncSubscription(subscriptionId)
        if (event.type === "invoice.payment_failed") await notifyPaymentFailed(event)
        break
      }
    }
  } catch (error) {
    console.error(`[webhook] ${event.type} ${event.id}:`, error)
    return NextResponse.json({ error: "Erro interno" }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}

/** Once per event, even when Stripe delivers it again. */
async function notifyPaymentFailed(event: Stripe.InvoicePaymentFailedEvent) {
  const customerId = idOf(event.data.object.customer)
  if (!customerId) return
  const user = await prisma.user.findFirst({
    where: { stripeCustomerId: customerId },
    select: { id: true },
  })
  if (!user) return
  const already = await prisma.notification.findFirst({
    where: { userId: user.id, metadata: { path: ["stripeEventId"], equals: event.id } },
  })
  if (already) return
  await prisma.notification.create({
    data: {
      userId: user.id,
      type: "PAYMENT_RECEIVED",
      title: "Falha na cobrança",
      message:
        "Não conseguimos cobrar sua assinatura. Acesse o portal de faturamento para atualizar o cartão.",
      metadata: { stripeEventId: event.id },
    },
  })
}
