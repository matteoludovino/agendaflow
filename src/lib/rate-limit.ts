import { prisma } from "@/lib/prisma"

export interface Limit {
  /** How many attempts a window allows. */
  max: number
  windowSeconds: number
}

/**
 * Counts one attempt against `key` in the current fixed window and says whether it's within the
 * limit. The count is one atomic upsert, so concurrent attempts are all counted and exactly `max`
 * of them pass. Attempts over the limit still count: hammering doesn't reset the window.
 */
export async function consume(
  key: string,
  limit: Limit,
  now = new Date()
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const windowMs = limit.windowSeconds * 1000
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs)
  const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`
  return {
    allowed: count <= limit.max,
    retryAfterSeconds: Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000),
  }
}

/** Drops windows older than a day; the daily cron calls it. */
export async function purgeRateLimits(now = new Date()): Promise<number> {
  const { count } = await prisma.rateLimit.deleteMany({
    where: { windowStart: { lt: new Date(now.getTime() - 86_400_000) } },
  })
  return count
}
