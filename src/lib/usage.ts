import type { Prisma, PrismaClient } from "@prisma/client"
import { zonedMonthRange } from "@/lib/time"

type Db = PrismaClient | Prisma.TransactionClient

/**
 * What counts against a plan's monthly appointment limit: the appointments starting in the
 * calendar month (on the professional's clock) of `instant`, except cancelled ones.
 */
export function countAppointmentsInMonth(
  db: Db,
  professionalId: string,
  instant: Date,
  timeZone: string
): Promise<number> {
  const { start, end } = zonedMonthRange(instant, timeZone)
  return db.appointment.count({
    where: {
      professionalId,
      startAt: { gte: start, lt: end },
      status: { notIn: ["CANCELLED"] },
    },
  })
}
