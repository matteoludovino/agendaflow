import { appointmentForToken } from "@/lib/client-appointment"
import { calendarFile } from "@/lib/ics"
import { manageUrl } from "@/lib/manage-link"

/** The client's appointment as a calendar file, from the link in their email. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const appointment = await appointmentForToken(token)
  if (!appointment) return new Response("Agendamento não encontrado", { status: 404 })

  const professional = appointment.professional.name ?? "profissional"
  const body = calendarFile({
    uid: `${appointment.id}@agendaflow`,
    start: appointment.startAt,
    end: appointment.endAt,
    title: `${appointment.service.name} com ${professional}`,
    description: `Para cancelar ou remarcar: ${manageUrl(appointment.id)}`,
    url: manageUrl(appointment.id),
    cancelled: appointment.status === "CANCELLED",
    sequence: Math.floor(appointment.updatedAt.getTime() / 1000),
  })

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="agendamento.ics"',
      "Cache-Control": "private, no-store",
    },
  })
}
