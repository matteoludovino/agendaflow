import type { Prisma, PrismaClient } from "@prisma/client"
import { calculateAvailableSlots } from "@/lib/slots"
import { addDaysTo, calendarDateDbRange, todayIn, weekdayOf, zonedDayRange } from "@/lib/time"
import { BOOKING_CONFIG } from "@/lib/constants/config"

/** Booking rules shared by the public booking and the client's own changes (server only). */

export type Db = PrismaClient | Prisma.TransactionClient

export const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The database refuses two live appointments of one professional that overlap. */
const OVERLAP_CONSTRAINT = "Appointment_no_overlap"

/**
 * How often one visitor, one email address and one professional's page can book. Generous for
 * people, tight for a script filling someone's calendar or sending emails to strangers.
 */
export const BOOKING_LIMITS = {
  perIp: { max: 10, windowSeconds: 3600 },
  perClientEmail: { max: 3, windowSeconds: 3600 },
  perProfessional: { max: 60, windowSeconds: 3600 },
} as const

export const TOO_MANY_ATTEMPTS =
  "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."

export const SLOT_TAKEN = "Este horário não está mais disponível. Escolha outro."
export const FULL_THIS_MONTH =
  "Este profissional não está recebendo novos agendamentos neste mês. Entre em contato diretamente."

/**
 * The bookable times of one service on one day, on the professional's clock. When an appointment
 * is being moved, `excludeAppointmentId` leaves its current time out of the way.
 */
export async function slotsFor(
  db: Db,
  params: {
    professionalId: string
    serviceId: string
    date: string
    excludeAppointmentId?: string
  },
  now: Date
): Promise<string[]> {
  const { professionalId, serviceId, date, excludeAppointmentId } = params
  if (!DATE.test(date)) return []

  const professional = await db.user.findUnique({
    where: { id: professionalId },
    select: { bookingBuffer: true, timezone: true },
  })
  if (!professional) return []
  const timeZone = professional.timezone

  const today = todayIn(timeZone, now)
  if (date < today || date > addDaysTo(today, BOOKING_CONFIG.maxAdvanceDays)) return []

  const day = zonedDayRange(date, timeZone)
  const [service, windows, blocked, appointments] = await Promise.all([
    db.service.findUnique({
      where: { id: serviceId, userId: professionalId, isActive: true },
      select: { duration: true },
    }),
    db.availability.findMany({
      where: { userId: professionalId, dayOfWeek: weekdayOf(date), isActive: true },
      select: { startTime: true, endTime: true },
    }),
    db.blockedDate.findFirst({
      where: { userId: professionalId, date: calendarDateDbRange(date) },
    }),
    db.appointment.findMany({
      where: {
        professionalId,
        // Anything that could overlap the day, including what starts the evening before.
        startAt: { lt: day.end },
        endAt: { gt: new Date(day.start.getTime() - professional.bookingBuffer * 60_000) },
        status: { in: ["PENDING", "CONFIRMED"] },
        ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      },
      select: { startAt: true, endAt: true },
    }),
  ])

  if (!service || windows.length === 0 || blocked) return []

  return calculateAvailableSlots({
    date,
    timeZone,
    windows,
    serviceDuration: service.duration,
    bufferMinutes: professional.bookingBuffer,
    existingAppointments: appointments,
    now,
  })
}

export function isOverlap(error: unknown): boolean {
  return error instanceof Error && error.message.includes(OVERLAP_CONSTRAINT)
}

/**
 * Holds, until the transaction ends, the right to book with one professional: slot checks and
 * monthly counts can't both pass for two requests at once. The exclusion constraint backs it up.
 */
export async function lockProfessional(tx: Prisma.TransactionClient, professionalId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${professionalId}, 0))`
}
