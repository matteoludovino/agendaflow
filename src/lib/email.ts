import { formatDate, formatDateTime, formatPrice, formatDuration } from "@/lib/utils"
import { timezoneLabel } from "@/lib/time"
import { APP_CONFIG, BOOKING_CONFIG } from "@/lib/constants/config"

interface EmailData {
  to: string
  subject: string
  html: string
}

/** Clients type their own name and email: escape everything a person typed before it goes in HTML. */
function html(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/** Sends through Resend; false when it couldn't (no key, or Resend refused or was unreachable). */
async function sendEmail(data: EmailData): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.warn("[email] RESEND_API_KEY não configurado — e-mail ignorado")
    return false
  }

  const res = await fetch("https://api.resend.com/emails", {
    signal: AbortSignal.timeout(10_000),
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? `${APP_CONFIG.name} <noreply@agendaflow.com.br>`,
      to: data.to,
      subject: data.subject,
      html: data.html,
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    console.error("[email] Falha ao enviar:", body)
    return false
  }
  return true
}

function baseTemplate(content: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#fff;border-radius:12px;border:1px solid #e4e4e7;overflow:hidden;">
        <tr>
          <td style="padding:24px 32px;background:#09090b;">
            <span style="color:#fff;font-size:16px;font-weight:600;">${APP_CONFIG.name}</span>
          </td>
        </tr>
        <tr><td style="padding:32px;">${content}</td></tr>
        <tr>
          <td style="padding:16px 32px;border-top:1px solid #f4f4f5;text-align:center;">
            <span style="color:#a1a1aa;font-size:12px;">
              Enviado por ${APP_CONFIG.name} &middot;
              <a href="${APP_CONFIG.url}" style="color:#a1a1aa;">${new URL(APP_CONFIG.url).host}</a>
            </span>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

export interface AppointmentEmailParams {
  clientName: string
  clientEmail: string
  professionalName: string
  professionalEmail: string
  serviceName: string
  serviceDuration: number
  servicePriceCents: number
  startAt: Date
  /** The professional's timezone: times are shown on their clock. */
  timezone: string
}

export interface ClientEmailParams extends AppointmentEmailParams {
  /** Where the client sees, cancels or moves the appointment (absent if links can't be signed). */
  manageUrl?: string
  /** The appointment as a calendar (.ics) file. */
  calendarUrl?: string
  /** A new booking, or one the client just moved. */
  kind?: "booked" | "rescheduled"
}

function button(href: string, label: string, primary = false): string {
  const colors = primary
    ? "background:#09090b;color:#fff;"
    : "background:#fff;color:#09090b;border:1px solid #e4e4e7;"
  return `<a href="${href}" style="display:inline-block;${colors}padding:10px 16px;border-radius:6px;font-size:14px;font-weight:500;text-decoration:none;margin:0 8px 8px 0;">${label}</a>`
}

export async function sendClientConfirmationEmail(params: ClientEmailParams): Promise<void> {
  const moved = params.kind === "rescheduled"
  const content = `
    <h2 style="margin:0 0 8px;font-size:20px;color:#09090b;">${moved ? "🔁 Agendamento remarcado" : "✅ Agendamento confirmado!"}</h2>
    <p style="margin:0 0 24px;color:#52525b;font-size:15px;">
      Olá, <strong>${html(params.clientName)}</strong>! ${moved ? "Seu agendamento foi para o novo horário abaixo." : "Seu agendamento foi confirmado com sucesso."}
    </p>

    <table width="100%" cellpadding="0" cellspacing="0"
      style="background:#f9f9f9;border-radius:8px;border:1px solid #e4e4e7;margin-bottom:24px;">
      <tr>
        <td style="padding:20px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;width:120px;">Serviço</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${html(params.serviceName)}
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Profissional</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${html(params.professionalName)}
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Data e hora</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${formatDateTime(params.startAt, params.timezone)} (${timezoneLabel(params.timezone)})
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Duração</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${formatDuration(params.serviceDuration)}
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Valor</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${params.servicePriceCents === 0 ? "Gratuito" : formatPrice(params.servicePriceCents)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${
      params.manageUrl && params.calendarUrl
        ? `<div style="margin-bottom:16px;">
      ${button(params.calendarUrl, "Adicionar ao calendário", true)}
      ${button(params.manageUrl, "Cancelar ou remarcar")}
    </div>
    <p style="margin:0;color:#71717a;font-size:13px;line-height:1.6;">
      Dá para cancelar ou remarcar pelo link até ${BOOKING_CONFIG.cancellationWindowHours} horas antes.
      Depois disso, fale com o profissional:
      <a href="mailto:${html(params.professionalEmail)}" style="color:#09090b;">${html(params.professionalEmail)}</a>.
    </p>`
        : `<p style="margin:0;color:#71717a;font-size:13px;line-height:1.6;">
      Para cancelar ou remarcar, fale com o profissional:
      <a href="mailto:${html(params.professionalEmail)}" style="color:#09090b;">${html(params.professionalEmail)}</a>.
    </p>`
    }
  `

  await sendEmail({
    to: params.clientEmail,
    subject: `${moved ? "Agendamento remarcado" : "Agendamento confirmado"} — ${params.serviceName} com ${params.professionalName}`,
    html: baseTemplate(content),
  })
}

export async function sendProfessionalNotificationEmail(
  params: AppointmentEmailParams
): Promise<void> {
  const content = `
    <h2 style="margin:0 0 8px;font-size:20px;color:#09090b;">📅 Novo agendamento!</h2>
    <p style="margin:0 0 24px;color:#52525b;font-size:15px;">
      <strong>${html(params.clientName)}</strong> agendou um horário com você.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0"
      style="background:#f9f9f9;border-radius:8px;border:1px solid #e4e4e7;margin-bottom:24px;">
      <tr>
        <td style="padding:20px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;width:120px;">Cliente</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${html(params.clientName)}
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">E-mail</td>
              <td style="padding:6px 0;font-size:14px;">
                <a href="mailto:${html(params.clientEmail)}" style="color:#09090b;">${html(params.clientEmail)}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Serviço</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${html(params.serviceName)}
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Data e hora</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${formatDateTime(params.startAt, params.timezone)}
              </td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#71717a;font-size:13px;">Duração</td>
              <td style="padding:6px 0;color:#09090b;font-size:14px;font-weight:500;">
                ${formatDuration(params.serviceDuration)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <a href="${APP_CONFIG.url}/dashboard/appointments"
      style="display:inline-block;background:#09090b;color:#fff;padding:10px 20px;border-radius:6px;font-size:14px;font-weight:500;text-decoration:none;">
      Ver no dashboard →
    </a>
  `

  await sendEmail({
    to: params.professionalEmail,
    subject: `Novo agendamento: ${params.clientName} — ${formatDate(params.startAt, params.timezone)}`,
    html: baseTemplate(content),
  })
}

/** Tells the professional a client cancelled or moved their appointment through the link. */
export async function sendProfessionalChangeEmail(
  params: AppointmentEmailParams & { change: "cancelled" | "rescheduled"; previousStartAt?: Date }
): Promise<void> {
  const when = (at: Date) => formatDateTime(at, params.timezone)
  const cancelled = params.change === "cancelled"
  const content = `
    <h2 style="margin:0 0 8px;font-size:20px;color:#09090b;">${cancelled ? "❌ Agendamento cancelado" : "🔁 Agendamento remarcado"}</h2>
    <p style="margin:0 0 24px;color:#52525b;font-size:15px;">
      <strong>${html(params.clientName)}</strong> ${cancelled ? "cancelou" : "remarcou"} ${html(params.serviceName)}
      ${cancelled ? `de ${when(params.startAt)}.` : `de ${when(params.previousStartAt ?? params.startAt)} para <strong>${when(params.startAt)}</strong>.`}
    </p>
    ${button(`${APP_CONFIG.url}/dashboard/appointments`, "Ver no dashboard", true)}
  `

  await sendEmail({
    to: params.professionalEmail,
    subject: `${cancelled ? "Cancelado" : "Remarcado"}: ${params.clientName} — ${formatDate(params.startAt, params.timezone)}`,
    html: baseTemplate(content),
  })
}

/** The day-before reminder to the client, with the same links as the confirmation. */
export async function sendReminderEmail(
  params: AppointmentEmailParams & { manageUrl?: string; calendarUrl?: string }
): Promise<boolean> {
  const content = `
    <h2 style="margin:0 0 8px;font-size:20px;color:#09090b;">⏰ Lembrete do seu agendamento</h2>
    <p style="margin:0 0 24px;color:#52525b;font-size:15px;">
      Olá, <strong>${html(params.clientName)}</strong>! Seu horário com
      <strong>${html(params.professionalName)}</strong> é
      <strong>${formatDateTime(params.startAt, params.timezone)}</strong> (${timezoneLabel(params.timezone)}):
      ${html(params.serviceName)}, ${formatDuration(params.serviceDuration)}.
    </p>
    ${
      params.manageUrl && params.calendarUrl
        ? `<div style="margin-bottom:16px;">
      ${button(params.calendarUrl, "Adicionar ao calendário", true)}
      ${button(params.manageUrl, "Ver o agendamento")}
    </div>`
        : ""
    }
    <p style="margin:0;color:#71717a;font-size:13px;line-height:1.6;">
      Não vai conseguir ir? Avise o profissional:
      <a href="mailto:${html(params.professionalEmail)}" style="color:#09090b;">${html(params.professionalEmail)}</a>.
    </p>
  `

  return sendEmail({
    to: params.clientEmail,
    subject: `Lembrete: ${params.serviceName} com ${params.professionalName} — ${formatDateTime(params.startAt, params.timezone)}`,
    html: baseTemplate(content),
  })
}
