import { afterEach, describe, expect, it, vi } from "vitest"
import Stripe from "stripe"
import { prisma } from "@/lib/prisma"
import { stripe } from "@/lib/stripe"
import { syncSubscription } from "@/lib/billing"
import { POST } from "@/app/api/webhooks/stripe/route"

const PERIOD_END = 1_798_761_600 // 2027-01-01T00:00:00Z

function subscription(
  overrides: Partial<{
    id: string
    status: Stripe.Subscription.Status
    price: string
    customer: string
  }>
) {
  return {
    id: overrides.id ?? "sub_1",
    object: "subscription",
    status: overrides.status ?? "active",
    customer: overrides.customer ?? "cus_1",
    metadata: {},
    current_period_end: PERIOD_END,
    items: { data: [{ price: { id: overrides.price ?? "price_pro_test" } }] },
  } as unknown as Stripe.Response<Stripe.Subscription>
}

/** What Stripe would answer now for each subscription id. */
function stripeSays(...subscriptions: ReturnType<typeof subscription>[]) {
  return vi.spyOn(stripe.subscriptions, "retrieve").mockImplementation(async (id: string) => {
    const found = subscriptions.find((s) => s.id === id)
    if (!found) {
      throw new Stripe.errors.StripeInvalidRequestError({
        type: "invalid_request_error",
        code: "resource_missing",
        message: "No such subscription",
      })
    }
    return found
  })
}

async function customer(fields: { plan?: "FREE" | "PRO"; stripeSubId?: string } = {}) {
  return prisma.user.create({
    data: {
      email: `pro-${Math.random()}@test.local`,
      slug: `pro-${Math.random().toString(36).slice(2)}`,
      stripeCustomerId: "cus_1",
      plan: fields.plan ?? "FREE",
      stripeSubId: fields.stripeSubId,
    },
  })
}

const reload = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } })

afterEach(() => {
  vi.restoreAllMocks()
})

describe("syncSubscription", () => {
  it("an active subscription gives its plan until the period ends, and says so once", async () => {
    const user = await customer()
    stripeSays(subscription({ status: "active" }))
    await syncSubscription("sub_1")
    await syncSubscription("sub_1")

    const stored = await reload(user.id)
    expect(stored.plan).toBe("PRO")
    expect(stored.stripeSubId).toBe("sub_1")
    expect(stored.planExpiresAt).toEqual(new Date(PERIOD_END * 1000))
    expect(await prisma.notification.count({ where: { userId: user.id } })).toBe(1)
  })

  it("past_due keeps the plan while Stripe retries; canceled ends it", async () => {
    const user = await customer({ plan: "PRO", stripeSubId: "sub_1" })
    stripeSays(subscription({ status: "past_due" }))
    await syncSubscription("sub_1")
    expect((await reload(user.id)).plan).toBe("PRO")

    vi.restoreAllMocks()
    stripeSays(subscription({ status: "canceled" }))
    await syncSubscription("sub_1")
    const stored = await reload(user.id)
    expect(stored).toMatchObject({ plan: "FREE", stripeSubId: null, planExpiresAt: null })
  })

  it("an old subscription ending leaves a newer one alone", async () => {
    const user = await customer({ plan: "PRO", stripeSubId: "sub_new" })
    stripeSays(subscription({ id: "sub_old", status: "canceled" }))
    await syncSubscription("sub_old")
    expect((await reload(user.id)).plan).toBe("PRO")
  })

  it("an unknown price or a vanished subscription grants nothing", async () => {
    const user = await customer()
    stripeSays(subscription({ price: "price_someone_else" }))
    await syncSubscription("sub_1")
    expect((await reload(user.id)).plan).toBe("FREE")
    await expect(syncSubscription("sub_gone")).resolves.toBeUndefined()
  })
})

describe("the webhook", () => {
  function deliver(event: object, secret = "whsec_integration_test") {
    const payload = JSON.stringify(event)
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret })
    return POST(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: { "stripe-signature": signature },
        body: payload,
      })
    )
  }
  const event = (type: string, object: object, id = `evt_${Math.random()}`) => ({
    id,
    object: "event",
    type,
    data: { object },
  })

  it("refuses an unsigned or wrongly signed event", async () => {
    const user = await customer()
    stripeSays(subscription({ status: "active" }))
    const updated = event("customer.subscription.updated", { id: "sub_1" })
    expect((await deliver(updated, "whsec_wrong")).status).toBe(400)
    const unsigned = await POST(
      new Request("http://localhost/api/webhooks/stripe", { method: "POST", body: "{}" })
    )
    expect(unsigned.status).toBe(400)
    expect((await reload(user.id)).plan).toBe("FREE")
  })

  it("applies what Stripe says now, not what the event carried", async () => {
    const user = await customer({ plan: "PRO", stripeSubId: "sub_1" })
    stripeSays(subscription({ status: "canceled" }))
    // A late "created" event, carrying an active subscription, arrives after the cancellation.
    const late = event("customer.subscription.created", { id: "sub_1", status: "active" })
    expect((await deliver(late)).status).toBe(200)
    expect((await reload(user.id)).plan).toBe("FREE")
  })

  it("checkout completion syncs the new subscription", async () => {
    const user = await customer()
    stripeSays(subscription({ status: "active", price: "price_business_test" }))
    await deliver(event("checkout.session.completed", { subscription: "sub_1" }))
    expect((await reload(user.id)).plan).toBe("BUSINESS")
  })

  it("a failed payment is reported once, even when Stripe sends the event twice", async () => {
    const user = await customer({ plan: "PRO", stripeSubId: "sub_1" })
    stripeSays(subscription({ status: "past_due" }))
    const failed = event(
      "invoice.payment_failed",
      { subscription: "sub_1", customer: "cus_1" },
      "evt_failed_1"
    )
    await deliver(failed)
    await deliver(failed)
    const notes = await prisma.notification.findMany({ where: { userId: user.id } })
    expect(notes.map((n) => n.title)).toEqual(["Falha na cobrança"])
  })

  it("answers 500 when Stripe can't be read, so Stripe retries", async () => {
    await customer()
    vi.spyOn(stripe.subscriptions, "retrieve").mockRejectedValue(new Error("network down"))
    vi.spyOn(console, "error").mockImplementation(() => {})
    const response = await deliver(event("customer.subscription.updated", { id: "sub_1" }))
    expect(response.status).toBe(500)
  })
})
