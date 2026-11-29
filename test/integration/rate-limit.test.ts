import { describe, expect, it, vi } from "vitest"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { consume, purgeRateLimits } from "@/lib/rate-limit"
import { createAppointmentAction } from "@/actions/booking.actions"

const NOW = new Date("2026-11-30T13:30:00Z")

describe("rate limits", () => {
  it("let exactly max attempts through, even all at once", async () => {
    const limit = { max: 10, windowSeconds: 3600 }
    const results = await Promise.all(Array.from({ length: 25 }, () => consume("k", limit, NOW)))
    expect(results.filter((r) => r.allowed)).toHaveLength(10)
  })

  it("start over in the next window, and say when", async () => {
    const limit = { max: 1, windowSeconds: 3600 }
    expect((await consume("k", limit, NOW)).allowed).toBe(true)
    const denied = await consume("k", limit, NOW)
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 30 * 60 })
    expect((await consume("k", limit, new Date("2026-11-30T14:00:00Z"))).allowed).toBe(true)
  })

  it("old windows are purged after a day", async () => {
    await consume("old", { max: 1, windowSeconds: 3600 }, new Date("2026-11-28T10:00:00Z"))
    await consume("new", { max: 1, windowSeconds: 3600 }, NOW)
    expect(await purgeRateLimits(NOW)).toBe(1)
    expect(await prisma.rateLimit.count()).toBe(1)
  })
})

describe("booking limits", () => {
  async function professional() {
    const pro = await prisma.user.create({
      data: {
        email: `pro-${Math.random()}@test.local`,
        slug: `pro-${Math.random().toString(36).slice(2)}`,
        services: { create: { name: "Consulta", duration: 60, priceCents: 0 } },
      },
      include: { services: true },
    })
    return { professionalId: pro.id, serviceId: pro.services[0].id }
  }
  // Invalid times: each attempt is refused after the limits are counted, so nothing gets booked.
  const attempt = (pro: { professionalId: string; serviceId: string }, email: string) =>
    createAppointmentAction({
      ...pro,
      clientName: "Robô",
      clientEmail: email,
      date: "2026-12-02",
      time: "03:00",
    })

  it("one address gets 10 tries an hour", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })
    )
    const pro = await professional()
    for (let i = 0; i < 10; i++) {
      expect((await attempt(pro, `c${i}@test.local`)).success).toBe(false)
    }
    expect(await attempt(pro, "c10@test.local")).toEqual({
      success: false,
      error: expect.stringContaining("Muitas tentativas"),
    })
    vi.mocked(headers).mockReset()
  })

  it("one email address gets 3 tries an hour, whatever the case", async () => {
    const pro = await professional()
    for (const email of ["Vitima@test.local", "vitima@test.local", "VITIMA@test.local"]) {
      expect(await attempt(pro, email)).not.toEqual(
        expect.objectContaining({ error: expect.stringContaining("Muitas tentativas") })
      )
    }
    expect(await attempt(pro, "vitima@test.local")).toEqual({
      success: false,
      error: expect.stringContaining("Muitas tentativas"),
    })
  })

  it("a filled hidden field is refused before anything else", async () => {
    const pro = await professional()
    const result = await createAppointmentAction({
      ...pro,
      clientName: "Robô",
      clientEmail: "bot@test.local",
      date: "2026-12-02",
      time: "09:00",
      website: "https://spam.example",
    })
    expect(result).toEqual({ success: false, error: "Não foi possível agendar." })
    expect(await prisma.rateLimit.count()).toBe(0)
  })
})
