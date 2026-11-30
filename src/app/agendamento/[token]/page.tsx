import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { appointmentForToken, clientChanges } from "@/lib/client-appointment"
import { calendarDateFromDb, formatInZone, timezoneLabel, todayIn } from "@/lib/time"
import { formatDuration, formatPrice } from "@/lib/utils"
import { ManageAppointment } from "@/components/client/ManageAppointment"

export const metadata: Metadata = {
  title: { absolute: "Seu agendamento" },
  robots: { index: false, follow: false },
}

interface PageProps {
  params: Promise<{ token: string }>
}

const STATUS: Record<string, string> = {
  PENDING: "Aguardando confirmação do profissional",
  CONFIRMED: "Confirmado",
  CANCELLED: "Cancelado",
  COMPLETED: "Concluído",
  NO_SHOW: "Não compareceu",
}

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The client's own page for one appointment, reached from the link in their email. */
export default async function ClientAppointmentPage({ params }: PageProps) {
  const { token } = await params
  const appointment = await appointmentForToken(token)
  if (!appointment) notFound()

  const { professional, service } = appointment
  const timeZone = professional.timezone
  const blocked = await prisma.blockedDate.findMany({
    where: { userId: professional.id, date: { gte: new Date(Date.now() - 2 * 86_400_000) } },
    select: { date: true },
  })
  const changes = clientChanges(appointment)

  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-10">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Seu agendamento</h1>
        <p className="text-sm text-muted-foreground">com {professional.name ?? "o profissional"}</p>
      </div>

      <dl className="grid grid-cols-[8rem_1fr] gap-y-3 rounded-xl border border-border bg-card p-5 text-sm">
        <dt className="text-muted-foreground">Serviço</dt>
        <dd className="font-medium">{service.name}</dd>
        <dt className="text-muted-foreground">Data e hora</dt>
        <dd className="font-medium">
          {sentenceCase(
            formatInZone(appointment.startAt, "EEEE, dd 'de' MMMM 'às' HH:mm", timeZone)
          )}
          <span className="block text-xs font-normal text-muted-foreground">
            {timezoneLabel(timeZone)}
          </span>
        </dd>
        <dt className="text-muted-foreground">Duração</dt>
        <dd>{formatDuration(service.duration)}</dd>
        <dt className="text-muted-foreground">Valor</dt>
        <dd>{appointment.priceCents === 0 ? "Gratuito" : formatPrice(appointment.priceCents)}</dd>
        <dt className="text-muted-foreground">Situação</dt>
        <dd>{STATUS[appointment.status] ?? appointment.status}</dd>
      </dl>

      <ManageAppointment
        token={token}
        calendarUrl={`/agendamento/${token}/ics`}
        cancelled={appointment.status === "CANCELLED"}
        changesBlockedReason={changes.allowed ? null : changes.reason}
        calendar={{
          professionalId: professional.id,
          serviceId: service.id,
          slug: professional.slug,
          availableDays: professional.availability.map((a) => a.dayOfWeek),
          blockedDates: blocked.map((b) => calendarDateFromDb(b.date)),
          today: todayIn(timeZone),
          timezoneNote: timezoneLabel(timeZone),
        }}
      />
    </main>
  )
}
