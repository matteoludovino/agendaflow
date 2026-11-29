import { prisma } from "@/lib/prisma"
import { PLANS } from "@/lib/constants/plans"
import { sendReminderEmail } from "@/lib/email"
import { calendarFileUrl, manageUrl } from "@/lib/manage-link"

const HOUR = 3_600_000

/**
 * The day-before reminder. A daily job (Vercel cron) sends one to every live appointment starting
 * in the next 26 hours whose professional's plan includes reminders, unless it was booked in the
 * last 3 hours (the confirmation just arrived) or already reminded. Each appointment is claimed
 * before sending, so two runs at once never send it twice; a failed send is released for the
 * next run.
 */
export async function sendDueReminders(
  now = new Date()
): Promise<{ sent: number; failed: number }> {
  const plans = Object.values(PLANS)
    .filter((plan) => plan.limits.reminderEmails)
    .map((plan) => plan.id)

  const due = await prisma.appointment.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED"] },
      reminderSentAt: null,
      startAt: { gt: now, lte: new Date(now.getTime() + 26 * HOUR) },
      createdAt: { lte: new Date(now.getTime() - 3 * HOUR) },
      professional: { plan: { in: plans } },
    },
    include: {
      service: { select: { name: true, duration: true } },
      professional: { select: { name: true, email: true, timezone: true } },
    },
    orderBy: { startAt: "asc" },
    take: 500,
  })

  let sent = 0
  let failed = 0
  for (const appointment of due) {
    const { count } = await prisma.appointment.updateMany({
      where: { id: appointment.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    })
    if (count === 0) continue

    const ok = await sendReminderEmail({
      clientName: appointment.clientName,
      clientEmail: appointment.clientEmail,
      professionalName: appointment.professional.name ?? "Profissional",
      professionalEmail: appointment.professional.email,
      serviceName: appointment.service.name,
      serviceDuration: appointment.service.duration,
      servicePriceCents: appointment.priceCents,
      startAt: appointment.startAt,
      timezone: appointment.professional.timezone,
      manageUrl: manageUrl(appointment.id),
      calendarUrl: calendarFileUrl(appointment.id),
    })
    if (ok) {
      sent++
    } else {
      failed++
      await prisma.appointment.updateMany({
        where: { id: appointment.id, reminderSentAt: now },
        data: { reminderSentAt: null },
      })
    }
  }
  return { sent, failed }
}
