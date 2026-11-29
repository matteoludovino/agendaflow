import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/prisma"
import { manageToken } from "@/lib/manage-link"
import {
  cancelMyAppointmentAction,
  moveMyAppointmentAction,
  slotsForMovingAction,
} from "@/actions/client-appointment.actions"
import { sendClientConfirmationEmail, sendProfessionalChangeEmail } from "@/lib/email"

// Monday 30 Nov 2026, 10:30 in São Paulo.
const NOW = new Date("2026-11-30T13:30:00Z")

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

async function setup(plan: "FREE" | "PRO" = "FREE") {
  const pro = await prisma.user.create({
    data: {
      email: `pro-${Math.random()}@test.local`,
      slug: `pro-${Math.random().toString(36).slice(2)}`,
      name: "Ana",
      plan,
      availability: {
        create: ["MONDAY", "WEDNESDAY"].map((day) => ({
          dayOfWeek: day as "MONDAY" | "WEDNESDAY",
          startTime: "09:00",
          endTime: "12:00",
        })),
      },
      services: { create: { name: "Consulta", duration: 60, priceCents: 12000 } },
    },
    include: { services: true },
  })
  const serviceId = pro.services[0].id
  const add = (startIso: string, status: "PENDING" | "CONFIRMED" | "CANCELLED" = "CONFIRMED") =>
    prisma.appointment.create({
      data: {
        professionalId: pro.id,
        serviceId,
        clientName: "Bruno",
        clientEmail: "bruno@test.local",
        startAt: new Date(startIso),
        endAt: new Date(new Date(startIso).getTime() + 3_600_000),
        timezone: "America/Sao_Paulo",
        priceCents: 12000,
        status,
      },
    })
  return { pro, serviceId, add }
}

describe("cancelling from the link", () => {
  it("cancels, tells the professional, and only once", async () => {
    const { pro, add } = await setup()
    const apt = await add("2026-12-02T12:00:00Z") // Wednesday 09:00
    const token = manageToken(apt.id)

    expect(await cancelMyAppointmentAction(token)).toEqual({ success: true, data: undefined })
    const stored = await prisma.appointment.findUniqueOrThrow({ where: { id: apt.id } })
    expect(stored.status).toBe("CANCELLED")
    expect(stored.cancelledAt).not.toBeNull()
    const note = await prisma.notification.findFirstOrThrow({ where: { userId: pro.id } })
    expect(note.message).toBe("Bruno cancelou Consulta de 02/12 às 09:00.")
    expect(sendProfessionalChangeEmail).toHaveBeenCalledWith(
      expect.objectContaining({ change: "cancelled" })
    )

    expect(await cancelMyAppointmentAction(token)).toEqual({
      success: false,
      error: "Este agendamento foi cancelado.",
    })
    expect(await prisma.notification.count({ where: { userId: pro.id } })).toBe(1)
  })

  it("refuses a forged link", async () => {
    const { add } = await setup()
    const apt = await add("2026-12-02T12:00:00Z")
    const forged = `${apt.id}.${"x".repeat(32)}`
    expect((await cancelMyAppointmentAction(forged)).success).toBe(false)
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: apt.id } })).status).toBe(
      "CONFIRMED"
    )
  })

  it("closes 24 hours before the appointment", async () => {
    const { add } = await setup()
    const tomorrowMorning = await add("2026-12-01T12:00:00Z") // 22h30 from now
    const result = await cancelMyAppointmentAction(manageToken(tomorrowMorning.id))
    expect(result).toEqual({
      success: false,
      error: expect.stringContaining("Faltam menos de 24 horas"),
    })
  })
})

describe("moving from the link", () => {
  it("offers the appointment's own time among the free ones", async () => {
    const { add } = await setup()
    const apt = await add("2026-12-02T12:00:00Z")
    expect(await slotsForMovingAction(manageToken(apt.id), "2026-12-02")).toEqual([
      "09:00",
      "10:00",
      "11:00",
    ])
  })

  it("moves it, back to pending, and emails both sides", async () => {
    const { add } = await setup()
    const apt = await add("2026-12-02T12:00:00Z")
    await prisma.appointment.update({
      where: { id: apt.id },
      data: { reminderSentAt: new Date() },
    })

    const result = await moveMyAppointmentAction(manageToken(apt.id), "2026-12-07", "11:00")
    expect(result).toEqual({ success: true, data: undefined })

    const stored = await prisma.appointment.findUniqueOrThrow({ where: { id: apt.id } })
    expect(stored.startAt.toISOString()).toBe("2026-12-07T14:00:00.000Z")
    expect(stored.endAt.toISOString()).toBe("2026-12-07T15:00:00.000Z")
    expect(stored.status).toBe("PENDING")
    expect(stored.reminderSentAt).toBeNull()
    expect(sendClientConfirmationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "rescheduled" })
    )
    expect(sendProfessionalChangeEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        change: "rescheduled",
        previousStartAt: new Date("2026-12-02T12:00:00Z"),
      })
    )
  })

  it("can move by an hour into its own old time", async () => {
    const { add } = await setup()
    const apt = await add("2026-12-02T12:00:00Z") // 09:00–10:00
    expect(
      (await moveMyAppointmentAction(manageToken(apt.id), "2026-12-02", "10:00")).success
    ).toBe(true)
  })

  it("refuses a taken time or one outside the hours", async () => {
    const { add } = await setup()
    const apt = await add("2026-12-02T12:00:00Z")
    await add("2026-12-02T13:00:00Z") // someone else at 10:00
    for (const time of ["10:00", "13:00", "9h"]) {
      expect((await moveMyAppointmentAction(manageToken(apt.id), "2026-12-02", time)).success).toBe(
        false
      )
    }
  })

  it("into a full month is refused; within the same month it isn't", async () => {
    const { add } = await setup("FREE")
    const december = []
    for (let i = 0; i < 20; i++) {
      december.push(await add(new Date(Date.UTC(2026, 11, 3 + i, 12)).toISOString()))
    }

    // December is full (20 of 20), but moving one of its own appointments takes no extra place.
    const sameMonth = await moveMyAppointmentAction(
      manageToken(december[0].id),
      "2026-12-02",
      "09:00"
    )
    expect(sameMonth.success).toBe(true)

    // A January appointment moving into December would be its 21st.
    const january = await add("2027-01-06T12:00:00Z")
    expect(await moveMyAppointmentAction(manageToken(january.id), "2026-12-02", "10:00")).toEqual({
      success: false,
      error: expect.stringContaining("não está recebendo novos agendamentos"),
    })
  })
})
