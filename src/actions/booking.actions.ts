"use server"

import type { Prisma, PrismaClient } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { bookingSchema } from "@/lib/validations/booking.schema"
import { calculateAvailableSlots } from "@/lib/slots"
import {
  addDaysTo,
  calendarDateDbRange,
  formatInZone,
  todayIn,
  weekdayOf,
  zonedDateTime,
  zonedDayRange,
} from "@/lib/time"
import { countAppointmentsInMonth } from "@/lib/usage"
import { isWithinLimit } from "@/lib/constants/plans"
import { sendClientConfirmationEmail, sendProfessionalNotificationEmail } from "@/lib/email"
import { BOOKING_CONFIG } from "@/lib/constants/config"
import type { ActionResult } from "@/types"

type Db = PrismaClient | Prisma.TransactionClient

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The database refuses two live appointments of one professional that overlap. */
const OVERLAP_CONSTRAINT = "Appointment_no_overlap"

const SLOT_TAKEN = "Este horário não está mais disponível. Escolha outro."
const FULL_THIS_MONTH =
  "Este profissional não está recebendo novos agendamentos neste mês. Entre em contato diretamente."

/** The bookable times of one service on one day, on the professional's clock. */
async function slotsFor(
  db: Db,
  params: { professionalId: string; serviceId: string; date: string },
  now: Date
): Promise<string[]> {
  const { professionalId, serviceId, date } = params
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
  const [service, availability, blocked, appointments] = await Promise.all([
    db.service.findUnique({
      where: { id: serviceId, userId: professionalId, isActive: true },
      select: { duration: true },
    }),
    db.availability.findUnique({
      where: { userId_dayOfWeek: { userId: professionalId, dayOfWeek: weekdayOf(date) } },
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
      },
      select: { startAt: true, endAt: true },
    }),
  ])

  if (!service || !availability?.isActive || blocked) return []

  return calculateAvailableSlots({
    date,
    timeZone,
    availabilityStart: availability.startTime,
    availabilityEnd: availability.endTime,
    serviceDuration: service.duration,
    bufferMinutes: professional.bookingBuffer,
    existingAppointments: appointments,
    now,
  })
}

export async function getAvailableSlotsAction(params: {
  professionalId: string
  serviceId: string
  date: string
}): Promise<string[]> {
  return slotsFor(prisma, params, new Date())
}

function isOverlap(error: unknown): boolean {
  return error instanceof Error && error.message.includes(OVERLAP_CONSTRAINT)
}

export async function createAppointmentAction(
  data: unknown
): Promise<ActionResult<{ appointmentId: string }>> {
  const parsed = bookingSchema.safeParse(data)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message }
  }

  const {
    professionalId,
    serviceId,
    clientName,
    clientEmail,
    clientPhone,
    clientNotes,
    date,
    time,
  } = parsed.data

  const [professional, service] = await Promise.all([
    prisma.user.findUnique({
      where: { id: professionalId },
      select: { id: true, name: true, email: true, timezone: true, plan: true },
    }),
    prisma.service.findUnique({
      where: { id: serviceId, userId: professionalId, isActive: true },
      select: { id: true, name: true, duration: true, priceCents: true },
    }),
  ])

  if (!professional || !service) {
    return { success: false, error: "Profissional ou serviço não encontrado" }
  }

  const timeZone = professional.timezone
  const startAt = zonedDateTime(date, time, timeZone)
  const endAt = new Date(startAt.getTime() + service.duration * 60_000)

  let outcome: { appointmentId: string } | { error: string }
  try {
    outcome = await prisma.$transaction(async (tx) => {
      // One booking at a time per professional: the slot check and the monthly count below can't
      // both pass for two clients at once. The exclusion constraint backs the slot check up.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${professionalId}, 0))`

      const slots = await slotsFor(tx, { professionalId, serviceId, date }, new Date())
      if (!slots.includes(time)) return { error: SLOT_TAKEN }

      const used = await countAppointmentsInMonth(tx, professionalId, startAt, timeZone)
      if (!isWithinLimit(professional.plan, "appointmentsPerMonth", used)) {
        return { error: FULL_THIS_MONTH }
      }

      const appointment = await tx.appointment.create({
        data: {
          professionalId,
          serviceId,
          clientName,
          clientEmail,
          clientPhone,
          clientNotes,
          startAt,
          endAt,
          timezone: timeZone,
          priceCents: service.priceCents,
          status: "PENDING",
        },
      })

      await tx.notification.create({
        data: {
          userId: professionalId,
          type: "APPOINTMENT_CREATED",
          title: "Novo agendamento",
          message: `${clientName} agendou ${service.name} para ${formatInZone(startAt, "dd/MM 'às' HH:mm", timeZone)}.`,
          metadata: { appointmentId: appointment.id },
        },
      })

      return { appointmentId: appointment.id }
    })
  } catch (error) {
    if (isOverlap(error)) return { success: false, error: SLOT_TAKEN }
    throw error
  }

  if ("error" in outcome) return { success: false, error: outcome.error }

  const emailParams = {
    clientName,
    clientEmail,
    professionalName: professional.name ?? "Profissional",
    professionalEmail: professional.email ?? "",
    serviceName: service.name,
    serviceDuration: service.duration,
    servicePriceCents: service.priceCents,
    startAt,
    timezone: timeZone,
  }

  await Promise.allSettled([
    sendClientConfirmationEmail(emailParams),
    sendProfessionalNotificationEmail(emailParams),
  ])

  return { success: true, data: outcome }
}
