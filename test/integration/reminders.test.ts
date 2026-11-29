import { describe, expect, it, vi } from "vitest"
import type { Plan } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { sendDueReminders } from "@/lib/reminders"
import { sendReminderEmail } from "@/lib/email"
import { GET } from "@/app/api/cron/reminders/route"

// The daily run: 12:00 UTC (09:00 in São Paulo) on Monday 30 Nov 2026.
const NOW = new Date("2026-11-30T12:00:00Z")
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * 3_600_000)

async function appointment(
  options: {
    plan?: Plan
    startsIn?: number
    bookedAgo?: number
    status?: "PENDING" | "CANCELLED"
  } = {}
) {
  const pro = await prisma.user.create({
    data: {
      email: `pro-${Math.random()}@test.local`,
      slug: `pro-${Math.random().toString(36).slice(2)}`,
      name: "Ana",
      plan: options.plan ?? "PRO",
      services: { create: { name: "Consulta", duration: 60, priceCents: 12000 } },
    },
    include: { services: true },
  })
  const startAt = hoursFromNow(options.startsIn ?? 24)
  return prisma.appointment.create({
    data: {
      professionalId: pro.id,
      serviceId: pro.services[0].id,
      clientName: "Bruno",
      clientEmail: "bruno@test.local",
      startAt,
      endAt: new Date(startAt.getTime() + 3_600_000),
      timezone: "America/Sao_Paulo",
      priceCents: 12000,
      status: options.status ?? "PENDING",
      createdAt: hoursFromNow(-(options.bookedAgo ?? 48)),
    },
  })
}

describe("day-before reminders", () => {
  it("go once to paid plans' appointments in the next 26 hours", async () => {
    const due = await appointment({ startsIn: 25 })
    expect(await sendDueReminders(NOW)).toEqual({ sent: 1, failed: 0 })
    expect(sendReminderEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        clientEmail: "bruno@test.local",
        manageUrl: expect.stringContaining(`/agendamento/${due.id}.`),
      })
    )
    const stored = await prisma.appointment.findUniqueOrThrow({ where: { id: due.id } })
    expect(stored.reminderSentAt).toEqual(NOW)

    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 })
    expect(sendReminderEmail).toHaveBeenCalledOnce()
  })

  it("skip Free, cancelled, far-off, past and just-booked appointments", async () => {
    await appointment({ plan: "FREE" })
    await appointment({ status: "CANCELLED" })
    await appointment({ startsIn: 30 })
    await appointment({ startsIn: -1 })
    await appointment({ bookedAgo: 1 })
    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 })
    expect(sendReminderEmail).not.toHaveBeenCalled()
  })

  it("a failed send is tried again on the next run", async () => {
    const due = await appointment()
    vi.mocked(sendReminderEmail).mockResolvedValueOnce(false)
    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 1 })
    expect(
      (await prisma.appointment.findUniqueOrThrow({ where: { id: due.id } })).reminderSentAt
    ).toBeNull()
    expect(await sendDueReminders(NOW)).toEqual({ sent: 1, failed: 0 })
  })

  it("a run never sends what another run already claimed", async () => {
    await appointment({ startsIn: 20 })
    await appointment({ startsIn: 21 })
    // While the first run sends its first reminder, a second run starts and sends the other one.
    vi.mocked(sendReminderEmail).mockImplementationOnce(async () => {
      await sendDueReminders(NOW)
      return true
    })
    await sendDueReminders(NOW)
    expect(sendReminderEmail).toHaveBeenCalledTimes(2)
  })
})

describe("the cron endpoint", () => {
  const call = (authorization?: string) =>
    GET(
      new Request("http://localhost/api/cron/reminders", {
        headers: authorization ? { authorization } : {},
      })
    )

  it("answers only Vercel Cron's secret", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret")
    expect((await call()).status).toBe(401)
    expect((await call("Bearer wrong")).status).toBe(401)
    const ok = await call("Bearer cron-test-secret")
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ sent: 0, failed: 0, purgedRateLimits: 0 })
    vi.unstubAllEnvs()
  })

  it("refuses to run without a secret configured", async () => {
    vi.stubEnv("CRON_SECRET", "")
    expect((await call("Bearer ")).status).toBe(503)
    vi.unstubAllEnvs()
  })
})
