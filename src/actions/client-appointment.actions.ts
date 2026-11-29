"use server"

import { prisma } from "@/lib/prisma"
import { FULL_THIS_MONTH, SLOT_TAKEN, isOverlap, lockProfessional, slotsFor } from "@/lib/booking"
import { appointmentForToken, clientChanges } from "@/lib/client-appointment"
import { calendarFileUrl, manageUrl } from "@/lib/manage-link"
import { formatInZone, zonedDateTime, zonedMonthRange } from "@/lib/time"
import { countAppointmentsInMonth } from "@/lib/usage"
import { isWithinLimit } from "@/lib/constants/plans"
import { sendClientConfirmationEmail, sendProfessionalChangeEmail } from "@/lib/email"
import type { ActionResult } from "@/types"

/**
 * What a client can do from the link in their confirmation email, without an account: see free
 * times for moving the appointment, move it, or cancel it. The signed token is the credential.
 */

const NOT_FOUND = "Agendamento não encontrado. Confira o link do seu e-mail."

export async function slotsForMovingAction(token: string, date: string): Promise<string[]> {
  const appointment = await appointmentForToken(token)
  if (!appointment || !clientChanges(appointment).allowed) return []
  return slotsFor(
    prisma,
    {
      professionalId: appointment.professionalId,
      serviceId: appointment.serviceId,
      date,
      excludeAppointmentId: appointment.id,
    },
    new Date()
  )
}

export async function cancelMyAppointmentAction(token: string): Promise<ActionResult> {
  const appointment = await appointmentForToken(token)
  if (!appointment) return { success: false, error: NOT_FOUND }
  const changes = clientChanges(appointment)
  if (!changes.allowed) return { success: false, error: changes.reason }

  const { professional } = appointment
  const cancelled = await prisma.$transaction(async (tx) => {
    // Only a live appointment is cancelled, once, even if the button is pressed twice.
    const { count } = await tx.appointment.updateMany({
      where: { id: appointment.id, status: { in: ["PENDING", "CONFIRMED"] } },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationNote: "Cancelado pelo cliente pelo link do e-mail",
      },
    })
    if (count === 0) return false
    await tx.notification.create({
      data: {
        userId: professional.id,
        type: "APPOINTMENT_CANCELLED",
        title: "Agendamento cancelado",
        message: `${appointment.clientName} cancelou ${appointment.service.name} de ${formatInZone(appointment.startAt, "dd/MM 'às' HH:mm", professional.timezone)}.`,
        metadata: { appointmentId: appointment.id },
      },
    })
    return true
  })
  if (!cancelled) return { success: false, error: "Este agendamento já foi cancelado." }

  await Promise.allSettled([
    sendProfessionalChangeEmail({
      ...emailParams(appointment),
      change: "cancelled",
    }),
  ])
  return { success: true, data: undefined }
}

export async function moveMyAppointmentAction(
  token: string,
  date: string,
  time: string
): Promise<ActionResult> {
  const appointment = await appointmentForToken(token)
  if (!appointment) return { success: false, error: NOT_FOUND }
  const changes = clientChanges(appointment)
  if (!changes.allowed) return { success: false, error: changes.reason }
  if (!/^\d{2}:\d{2}$/.test(time)) return { success: false, error: "Horário inválido" }

  const { professional } = appointment
  const timeZone = professional.timezone
  const startAt = zonedDateTime(date, time, timeZone)
  const endAt = new Date(startAt.getTime() + appointment.service.duration * 60_000)

  let outcome: "moved" | string
  try {
    outcome = await prisma.$transaction(async (tx) => {
      await lockProfessional(tx, professional.id)

      const slots = await slotsFor(
        tx,
        {
          professionalId: professional.id,
          serviceId: appointment.serviceId,
          date,
          excludeAppointmentId: appointment.id,
        },
        new Date()
      )
      if (!slots.includes(time)) return SLOT_TAKEN

      // Moving within the month changes nothing; into another month, it takes a place there.
      const sameMonth =
        zonedMonthRange(startAt, timeZone).start.getTime() ===
        zonedMonthRange(appointment.startAt, timeZone).start.getTime()
      if (!sameMonth) {
        const used = await countAppointmentsInMonth(tx, professional.id, startAt, timeZone)
        if (!isWithinLimit(professional.plan, "appointmentsPerMonth", used)) return FULL_THIS_MONTH
      }

      const { count } = await tx.appointment.updateMany({
        where: { id: appointment.id, status: { in: ["PENDING", "CONFIRMED"] } },
        // A moved appointment waits for the professional to confirm the new time.
        data: { startAt, endAt, status: "PENDING", reminderSentAt: null },
      })
      if (count === 0) return "Este agendamento já foi cancelado."

      await tx.notification.create({
        data: {
          userId: professional.id,
          type: "APPOINTMENT_CREATED",
          title: "Agendamento remarcado",
          message: `${appointment.clientName} remarcou ${appointment.service.name} de ${formatInZone(appointment.startAt, "dd/MM 'às' HH:mm", timeZone)} para ${formatInZone(startAt, "dd/MM 'às' HH:mm", timeZone)}.`,
          metadata: { appointmentId: appointment.id },
        },
      })
      return "moved"
    })
  } catch (error) {
    if (isOverlap(error)) return { success: false, error: SLOT_TAKEN }
    throw error
  }
  if (outcome !== "moved") return { success: false, error: outcome }

  const moved = { ...appointment, startAt }
  await Promise.allSettled([
    sendClientConfirmationEmail({
      ...emailParams(moved),
      manageUrl: manageUrl(appointment.id),
      calendarUrl: calendarFileUrl(appointment.id),
      kind: "rescheduled",
    }),
    sendProfessionalChangeEmail({
      ...emailParams(moved),
      change: "rescheduled",
      previousStartAt: appointment.startAt,
    }),
  ])
  return { success: true, data: undefined }
}

function emailParams(appointment: NonNullable<Awaited<ReturnType<typeof appointmentForToken>>>) {
  return {
    clientName: appointment.clientName,
    clientEmail: appointment.clientEmail,
    professionalName: appointment.professional.name ?? "Profissional",
    professionalEmail: appointment.professional.email,
    serviceName: appointment.service.name,
    serviceDuration: appointment.service.duration,
    servicePriceCents: appointment.priceCents,
    startAt: appointment.startAt,
    timezone: appointment.professional.timezone,
  }
}
