"use server"

import { prisma } from "@/lib/prisma"
import { bookingSchema } from "@/lib/validations/booking.schema"
import { formatInZone, zonedDateTime } from "@/lib/time"
import { countAppointmentsInMonth } from "@/lib/usage"
import { isWithinLimit } from "@/lib/constants/plans"
import { sendClientConfirmationEmail, sendProfessionalNotificationEmail } from "@/lib/email"
import {
  BOOKING_LIMITS,
  FULL_THIS_MONTH,
  SLOT_TAKEN,
  TOO_MANY_ATTEMPTS,
  isOverlap,
  lockProfessional,
  slotsFor,
} from "@/lib/booking"
import { consume } from "@/lib/rate-limit"
import { clientIp } from "@/lib/request"
import { clientLinks, type ClientLinks } from "@/lib/manage-link"
import type { ActionResult } from "@/types"

export async function getAvailableSlotsAction(params: {
  professionalId: string
  serviceId: string
  date: string
}): Promise<string[]> {
  return slotsFor(prisma, params, new Date())
}

export async function createAppointmentAction(
  data: unknown
): Promise<ActionResult<{ appointmentId: string } & Partial<ClientLinks>>> {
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
    website,
  } = parsed.data

  if (website) return { success: false, error: "Não foi possível agendar." }

  const ip = await clientIp()
  const attempts = await Promise.all([
    consume(`booking:ip:${ip}`, BOOKING_LIMITS.perIp),
    consume(`booking:email:${clientEmail.toLowerCase()}`, BOOKING_LIMITS.perClientEmail),
    consume(`booking:professional:${professionalId}`, BOOKING_LIMITS.perProfessional),
  ])
  if (attempts.some((attempt) => !attempt.allowed)) {
    return { success: false, error: TOO_MANY_ATTEMPTS }
  }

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
      await lockProfessional(tx, professionalId)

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

  // The appointment is saved: missing links must not turn it into an error for the client.
  const links = clientLinks(outcome.appointmentId) ?? {}
  await Promise.allSettled([
    sendClientConfirmationEmail({ ...emailParams, ...links }),
    sendProfessionalNotificationEmail(emailParams),
  ])

  return { success: true, data: { ...outcome, ...links } }
}
