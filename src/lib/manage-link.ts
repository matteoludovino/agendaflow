import { createHmac, timingSafeEqual } from "node:crypto"
import { APP_CONFIG } from "@/lib/constants/config"

/**
 * The link a client gets to see, cancel or move their appointment without an account:
 * /agendamento/<id>.<signature>. The signature is an HMAC of the id with the Auth.js secret, so a link
 * can't be guessed or forged, and it never expires (the appointment's own state decides what
 * it still allows). Server only.
 */

function signature(appointmentId: string): string {
  // The same secret Auth.js signs sessions with, under either of the names it accepts.
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET (or NEXTAUTH_SECRET) is not set")
  return createHmac("sha256", secret)
    .update(`manage-appointment:${appointmentId}`)
    .digest("base64url")
    .slice(0, 32)
}

export function manageToken(appointmentId: string): string {
  return `${appointmentId}.${signature(appointmentId)}`
}

/** The appointment a token names, or null when it's malformed or its signature doesn't match. */
export function appointmentIdFromToken(token: string): string | null {
  const [id, given, ...rest] = token.split(".")
  if (!id || !given || rest.length > 0) return null
  const expected = Buffer.from(signature(id))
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
