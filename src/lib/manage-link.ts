import { createHmac, timingSafeEqual } from "node:crypto"
import { APP_CONFIG } from "@/lib/constants/config"

/**
 * The link a client gets to see, cancel or move their appointment without an account:
 * /agendamento/<id>.<signature>. The signature is an HMAC of the id with the Auth.js secret, so a
 * link can't be guessed or forged, and it never expires (the appointment's own state decides what
 * it still allows). Server only.
 */

/** The same secret Auth.js signs sessions with, under either of the names it accepts. */
function secret(): string | null {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || null
}

function signature(appointmentId: string, key: string): string {
  return createHmac("sha256", key)
    .update(`manage-appointment:${appointmentId}`)
    .digest("base64url")
    .slice(0, 32)
}

export function manageToken(appointmentId: string): string {
  const key = secret()
  if (!key) throw new Error("AUTH_SECRET (or NEXTAUTH_SECRET) is not set")
  return `${appointmentId}.${signature(appointmentId, key)}`
}

/**
 * The appointment a token names, or null when it's malformed, its signature doesn't match, or
 * there's no secret to check it with (the page then says the appointment wasn't found).
 */
export function appointmentIdFromToken(token: string): string | null {
  const [id, given, ...rest] = token.split(".")
  if (!id || !given || rest.length > 0) return null
  const key = secret()
  if (!key) {
    console.error("[manage-link] AUTH_SECRET is not set: client links can't be checked")
    return null
  }
  const expected = Buffer.from(signature(id, key))
  const received = Buffer.from(given)
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null
  return id
}

export function manageUrl(appointmentId: string): string {
  return `${APP_CONFIG.url}/agendamento/${manageToken(appointmentId)}`
}

export function calendarFileUrl(appointmentId: string): string {
  return `${manageUrl(appointmentId)}/ics`
}

export interface ClientLinks {
  manageUrl: string
  calendarUrl: string
}

/**
 * The client's links for an appointment, or null when the secret is missing. A booking never
 * fails over its links: without them the client still gets the confirmation, minus the buttons.
 */
export function clientLinks(appointmentId: string): ClientLinks | null {
  if (!secret()) {
    console.error("[manage-link] AUTH_SECRET is not set: sending the confirmation without links")
    return null
  }
  return { manageUrl: manageUrl(appointmentId), calendarUrl: calendarFileUrl(appointmentId) }
}
