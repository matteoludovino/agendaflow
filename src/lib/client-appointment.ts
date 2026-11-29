import { prisma } from "@/lib/prisma"
import { appointmentIdFromToken } from "@/lib/manage-link"
import { BOOKING_CONFIG } from "@/lib/constants/config"

/** The appointment a client's link names, with what the page and the emails need. Server only. */
export async function appointmentForToken(token: string) {
  const id = appointmentIdFromToken(token)
  if (!id) return null
  return prisma.appointment.findUnique({
    where: { id },
    include: {
      service: { select: { id: true, name: true, duration: true } },
      professional: {
        select: {
          id: true,
          name: true,
          email: true,
          slug: true,
          timezone: true,
          plan: true,
          availability: { where: { isActive: true }, select: { dayOfWeek: true } },
        },
      },
    },
  })
}

export type ClientAppointment = NonNullable<Awaited<ReturnType<typeof appointmentForToken>>>

/**
 * What the client may still do with their appointment. Changes close
 * `cancellationWindowHours` before it starts: from then on the professional decides.
 */
export function clientChanges(
  appointment: Pick<ClientAppointment, "status" | "startAt">,
  now = new Date()
): { allowed: true } | { allowed: false; reason: string } {
  if (appointment.status === "CANCELLED") {
    return { allowed: false, reason: "Este agendamento foi cancelado." }
  }
  if (appointment.status === "COMPLETED" || appointment.status === "NO_SHOW") {
    return { allowed: false, reason: "Este atendimento já aconteceu." }
  }
  const hoursLeft = (appointment.startAt.getTime() - now.getTime()) / 3_600_000
  if (hoursLeft < BOOKING_CONFIG.cancellationWindowHours) {
    return {
      allowed: false,
      reason: `Faltam menos de ${BOOKING_CONFIG.cancellationWindowHours} horas: para cancelar ou remarcar, fale com o profissional.`,
    }
  }
  return { allowed: true }
}
