import { afterEach, describe, expect, it, vi } from "vitest"
import Stripe from "stripe"
import { prisma } from "@/lib/prisma"
import { stripe } from "@/lib/stripe"
import { BillingUnavailableError, deleteAccount } from "@/lib/account"

afterEach(() => {
  vi.restoreAllMocks()
})

async function professional(stripeSubId?: string) {
  const user = await prisma.user.create({
    data: {
      email: `pro-${Math.random()}@test.local`,
      slug: `pro-${Math.random().toString(36).slice(2)}`,
      stripeSubId,
      availability: { create: { dayOfWeek: "MONDAY", startTime: "09:00", endTime: "12:00" } },
      blockedDates: { create: { date: new Date("2026-12-24T12:00:00Z") } },
      notifications: { create: { type: "PLAN_UPGRADED", title: "t", message: "m" } },
      services: { create: { name: "Consulta", duration: 60, priceCents: 1000 } },
    },
    include: { services: true },
  })
  await prisma.appointment.create({
    data: {
      professionalId: user.id,
      serviceId: user.services[0].id,
      clientName: "Bruno",
      clientEmail: "bruno@test.local",
      startAt: new Date("2026-12-02T12:00:00Z"),
      endAt: new Date("2026-12-02T13:00:00Z"),
      timezone: "America/Sao_Paulo",
      priceCents: 1000,
    },
  })
  return user
}

const everything = async (userId: string) => ({
  user: await prisma.user.count({ where: { id: userId } }),
  services: await prisma.service.count({ where: { userId } }),
  availability: await prisma.availability.count({ where: { userId } }),
  blocked: await prisma.blockedDate.count({ where: { userId } }),
  notifications: await prisma.notification.count({ where: { userId } }),
  appointments: await prisma.appointment.count({ where: { professionalId: userId } }),
})

describe("deleting an account", () => {
  it("removes the account and everything in it, and nobody else's", async () => {
    const gone = await professional()
    const stays = await professional()
    await deleteAccount(gone.id)
    expect(await everything(gone.id)).toEqual({
      user: 0,
      services: 0,
      availability: 0,
      blocked: 0,
      notifications: 0,
      appointments: 0,
    })
    expect((await everything(stays.id)).appointments).toBe(1)
  })

  it("cancels the subscription at Stripe first", async () => {
    const user = await professional("sub_1")
    const cancel = vi
      .spyOn(stripe.subscriptions, "cancel")
      .mockResolvedValue({} as Stripe.Response<Stripe.Subscription>)
    await deleteAccount(user.id)
    expect(cancel).toHaveBeenCalledWith("sub_1")
    expect((await everything(user.id)).user).toBe(0)
  })

  it("deletes nothing when Stripe can't cancel", async () => {
    const user = await professional("sub_1")
    vi.spyOn(stripe.subscriptions, "cancel").mockRejectedValue(new Error("network down"))
    await expect(deleteAccount(user.id)).rejects.toBeInstanceOf(BillingUnavailableError)
    expect(await everything(user.id)).toMatchObject({ user: 1, appointments: 1, services: 1 })
  })

  it("goes ahead when the subscription no longer exists at Stripe", async () => {
    const user = await professional("sub_gone")
    vi.spyOn(stripe.subscriptions, "cancel").mockRejectedValue(
      new Stripe.errors.StripeInvalidRequestError({
        type: "invalid_request_error",
        code: "resource_missing",
        message: "No such subscription",
      })
    )
    await deleteAccount(user.id)
    expect((await everything(user.id)).user).toBe(0)
  })
})
