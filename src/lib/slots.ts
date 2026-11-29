import { zonedDateTime } from "@/lib/time"

interface SlotParams {
  /** The calendar day, "yyyy-MM-dd", in the professional's timezone. */
  date: string
  timeZone: string
  availabilityStart: string
  availabilityEnd: string
  serviceDuration: number
  bufferMinutes: number
  existingAppointments: { startAt: Date; endAt: Date }[]
  now: Date
}

const MINUTE = 60_000

/**
 * The start times ("HH:mm", on the professional's clock) a service can be booked at on one day:
 * inside the day's availability, in the future, and clear of other appointments plus the buffer
 * after each one.
 */
export function calculateAvailableSlots(params: SlotParams): string[] {
  const {
    date,
    timeZone,
    availabilityStart,
    availabilityEnd,
    serviceDuration,
    bufferMinutes,
    existingAppointments,
    now,
  } = params

  const [startH, startM] = availabilityStart.split(":").map(Number)
  const [endH, endM] = availabilityEnd.split(":").map(Number)
  const windowEnd = endH * 60 + endM
  const slots: string[] = []

  for (
    let cursor = startH * 60 + startM;
    cursor + serviceDuration <= windowEnd;
    cursor += serviceDuration
  ) {
    const time = `${String(Math.floor(cursor / 60)).padStart(2, "0")}:${String(cursor % 60).padStart(2, "0")}`
    const slotStart = zonedDateTime(date, time, timeZone)
    const slotEnd = new Date(slotStart.getTime() + serviceDuration * MINUTE)

    if (slotStart <= now) continue

    const taken = existingAppointments.some(
      (apt) =>
        slotStart.getTime() < apt.endAt.getTime() + bufferMinutes * MINUTE && slotEnd > apt.startAt
    )
    if (!taken) slots.push(time)
  }

  return slots
}
