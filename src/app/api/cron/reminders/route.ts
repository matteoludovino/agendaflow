import { timingSafeEqual } from "node:crypto"
import { purgeRateLimits } from "@/lib/rate-limit"
import { sendDueReminders } from "@/lib/reminders"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * The daily job, called by Vercel Cron with `Authorization: Bearer <CRON_SECRET>`: sends the
 * day-before reminders and drops expired rate-limit windows.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: "CRON_SECRET is not set" }, { status: 503 })

  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const reminders = await sendDueReminders()
  const purgedRateLimits = await purgeRateLimits()
  return Response.json({ ...reminders, purgedRateLimits })
}
