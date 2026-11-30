import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Plan } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { createAppointmentAction, getAvailableSlotsAction } from "@/actions/booking.actions"
import { sendClientConfirmationEmail, sendProfessionalNotificationEmail } from "@/lib/email"

// Monday 30 Nov 2026, 10:30 in São Paulo. Wednesday 2 Dec is two days ahead.
const NOW = new Date("2026-11-30T13:30:00Z")
const DAY = "2026-12-02"

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

async function professional(options: { plan?: Plan; timezone?: string; buffer?: number } = {}) {
  const pro = await prisma.user.create({
    data: {
      email: `pro-${Math.random()}@test.local`,
      slug: `pro-${Math.random().toString(36).slice(2)}`,
      name: "Ana",
      plan: options.plan ?? "FREE",
      timezone: options.timezone ?? "America/Sao_Paulo",
      bookingBuffer: options.buffer ?? 0,
      availability: {
        create: ["MONDAY", "WEDNESDAY"].map((dayOfWeek) => ({
          dayOfWeek: dayOfWeek as "MONDAY" | "WEDNESDAY",
          startTime: "09:00",
          endTime: "12:00",
        })),
      },
      services: { create: { name: "Consulta", duration: 60, priceCents: 12000 } },
    },
    include: { services: true },
  })
  return { id: pro.id, serviceId: pro.services[0].id }
}

function booking(pro: { id: string; serviceId: string }, time: string, date = DAY) {
  return {
    professionalId: pro.id,
    serviceId: pro.serviceId,
    clientName: "Bruno Cliente",
    clientEmail: `bruno-${Math.random()}@test.local`,
    date,
    time,
  }
}

async function addAppointment(
  pro: { id: string; serviceId: string },
  startIso: string,
  status: "PENDING" | "CONFIRMED" | "CANCELLED" = "CONFIRMED"
) {
  const startAt = new Date(startIso)
  return prisma.appointment.create({
    data: {
      professionalId: pro.id,
      serviceId: pro.serviceId,
      clientName: "X",
      clientEmail: "x@test.local",
      startAt,
      endAt: new Date(startAt.getTime() + 3_600_000),
      timezone: "America/Sao_Paulo",
      priceCents: 12000,
      status,
    },
  })
}

const slotsOn = (pro: { id: string; serviceId: string }, date = DAY) =>
  getAvailableSlotsAction({ professionalId: pro.id, serviceId: pro.serviceId, date })

describe("available slots", () => {
  it("are the professional's hours, on their clock, with the server in UTC", async () => {
    const pro = await professional()
    expect(await slotsOn(pro)).toEqual(["09:00", "10:00", "11:00"])
  })

  it("today, only what's still ahead on the professional's clock", async () => {
    const pro = await professional()
    expect(await slotsOn(pro, "2026-11-30")).toEqual(["11:00"])
  })

  it("follow the professional's zone", async () => {
    // 10:30 in São Paulo is 09:30 in Manaus: 10:00 and 11:00 are still ahead there.
    const pro = await professional({ timezone: "America/Manaus" })
    expect(await slotsOn(pro, "2026-11-30")).toEqual(["10:00", "11:00"])
  })

  it("none on a blocked day, a past day, a day without hours or a malformed date", async () => {
    const pro = await professional()
    await prisma.blockedDate.create({
      data: { userId: pro.id, date: new Date(`${DAY}T12:00:00Z`) },
    })
    expect(await slotsOn(pro)).toEqual([])
    expect(await slotsOn(pro, "2026-11-23")).toEqual([])
    expect(await slotsOn(pro, "2026-12-01")).toEqual([])
    expect(await slotsOn(pro, "02/12/2026")).toEqual([])
  })

  it("cover every window of the day, and only active ones", async () => {
    const pro = await professional()
    await prisma.availability.deleteMany({ where: { userId: pro.id } })
    await prisma.availability.createMany({
      data: [
        { userId: pro.id, dayOfWeek: "WEDNESDAY", startTime: "08:00", endTime: "10:00" },
        { userId: pro.id, dayOfWeek: "WEDNESDAY", startTime: "14:00", endTime: "16:00" },
        {
          userId: pro.id,
          dayOfWeek: "WEDNESDAY",
          startTime: "19:00",
          endTime: "21:00",
          isActive: false,
        },
      ],
    })
    expect(await slotsOn(pro)).toEqual(["08:00", "09:00", "14:00", "15:00"])
    expect((await createAppointmentAction(booking(pro, "14:00"))).success).toBe(true)
    expect((await createAppointmentAction(booking(pro, "12:00"))).success).toBe(false)
    expect(await slotsOn(pro)).toEqual(["08:00", "09:00", "15:00"])
  })

  it("skip appointments and the buffer after them", async () => {
    const pro = await professional({ buffer: 30 })
    await addAppointment(pro, `${DAY}T12:00:00Z`) // 09:00–10:00, then 30 min of buffer
    expect(await slotsOn(pro)).toEqual(["11:00"])
  })
})

describe("booking", () => {
  it("stores the instant the professional's 09:00 names, and their zone", async () => {
    const pro = await professional()
    const result = await createAppointmentAction(booking(pro, "09:00"))
    expect(result.success).toBe(true)

    const stored = await prisma.appointment.findFirstOrThrow({ where: { professionalId: pro.id } })
    expect(stored.startAt.toISOString()).toBe(`${DAY}T12:00:00.000Z`)
    expect(stored.endAt.toISOString()).toBe(`${DAY}T13:00:00.000Z`)
    expect(stored.timezone).toBe("America/Sao_Paulo")
    expect(stored.status).toBe("PENDING")
    expect(stored.priceCents).toBe(12000)
    expect(await slotsOn(pro)).toEqual(["10:00", "11:00"])
  })

  it("tells the professional, in their zone, and emails both sides", async () => {
    const pro = await professional()
    await createAppointmentAction(booking(pro, "09:00"))

    const notification = await prisma.notification.findFirstOrThrow({ where: { userId: pro.id } })
    expect(notification.message).toBe("Bruno Cliente agendou Consulta para 02/12 às 09:00.")
    expect(sendClientConfirmationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ timezone: "America/Sao_Paulo" })
    )
    expect(sendProfessionalNotificationEmail).toHaveBeenCalledOnce()
  })

  it("still books, without links, when the link secret is missing", async () => {
    const pro = await professional()
    vi.stubEnv("AUTH_SECRET", "")
    vi.spyOn(console, "error").mockImplementation(() => {})
    const result = await createAppointmentAction(booking(pro, "09:00"))
    vi.unstubAllEnvs()
    vi.mocked(console.error).mockRestore()

    expect(result).toEqual({ success: true, data: { appointmentId: expect.any(String) } })
    expect(sendClientConfirmationEmail).toHaveBeenCalledWith(
      expect.not.objectContaining({ manageUrl: expect.anything() })
    )
  })

  it("refuses a time that isn't offered", async () => {
    const pro = await professional()
    for (const time of ["08:00", "09:30", "12:00"]) {
      const result = await createAppointmentAction(booking(pro, time))
      expect(result).toEqual({ success: false, error: expect.stringContaining("não está mais") })
    }
    expect(await prisma.appointment.count()).toBe(0)
  })

  it("refuses another professional's service", async () => {
    const pro = await professional()
    const other = await professional()
    const result = await createAppointmentAction({
      ...booking(pro, "09:00"),
      serviceId: other.serviceId,
    })
    expect(result.success).toBe(false)
  })

  it("ten clients racing for one slot: exactly one gets it", async () => {
    const pro = await professional()
    const results = await Promise.all(
      Array.from({ length: 10 }, () => createAppointmentAction(booking(pro, "10:00")))
    )
    expect(results.filter((r) => r.success)).toHaveLength(1)
    expect(await prisma.appointment.count({ where: { professionalId: pro.id } })).toBe(1)
  })
})

describe("the database", () => {
  it("refuses two live appointments of one professional that overlap", async () => {
    const pro = await professional()
    await addAppointment(pro, `${DAY}T12:00:00Z`)
    await expect(addAppointment(pro, `${DAY}T12:30:00Z`, "PENDING")).rejects.toThrow(
      "Appointment_no_overlap"
    )
  })

  it("lets cancelled ones overlap, and other professionals' too", async () => {
    const pro = await professional()
    const other = await professional()
    await addAppointment(pro, `${DAY}T12:00:00Z`)
    await addAppointment(pro, `${DAY}T12:00:00Z`, "CANCELLED")
    await addAppointment(other, `${DAY}T12:00:00Z`)
    expect(await prisma.appointment.count()).toBe(3)
  })
})

describe("monthly limit", () => {
  // 20 appointments in December, one an hour from 1 Dec 12:00 UTC.
  async function fillDecember(pro: { id: string; serviceId: string }, count = 20) {
    for (let i = 0; i < count; i++) {
      await addAppointment(pro, new Date(Date.UTC(2026, 11, 1, 12 + i)).toISOString())
    }
  }

  it("Free: the 21st appointment of a month is refused", async () => {
    const pro = await professional()
    await fillDecember(pro)
    const result = await createAppointmentAction(booking(pro, "09:00"))
    expect(result).toEqual({
      success: false,
      error: expect.stringContaining("não está recebendo novos agendamentos"),
    })
  })

  it("cancelled appointments don't count", async () => {
    const pro = await professional()
    await fillDecember(pro, 19)
    await addAppointment(pro, "2026-12-03T12:00:00Z", "CANCELLED")
    expect((await createAppointmentAction(booking(pro, "09:00"))).success).toBe(true)
  })

  it("months are the professional's: 23:30 on 30 Nov in São Paulo counts for November", async () => {
    const pro = await professional()
    for (let i = 0; i < 20; i++) {
      // 20 November appointments at 23:30 São Paulo time, the last on 30 Nov (02:30 UTC on 1 Dec)
      const at = Date.UTC(2026, 11, 1, 2, 30) - i * 86_400_000
      await addAppointment(pro, new Date(at).toISOString())
    }
    expect((await createAppointmentAction(booking(pro, "09:00"))).success).toBe(true)
    expect(await createAppointmentAction(booking(pro, "11:00", "2026-11-30"))).toEqual({
      success: false,
      error: expect.stringContaining("não está recebendo novos agendamentos"),
    })
  })

  it("Pro takes the same booking", async () => {
    const pro = await professional({ plan: "PRO" })
    await fillDecember(pro)
    expect((await createAppointmentAction(booking(pro, "09:00"))).success).toBe(true)
  })
})
