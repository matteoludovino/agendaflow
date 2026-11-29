import { zonedDateTime } from "@/lib/time"

interface SlotParams {
  /** The calendar day, "yyyy-MM-dd", in the professional's timezone. */
  date: string
  timeZone: string
  /** The day's working windows, e.g. 09:00–12:00 and 14:00–18:00. */
  windows: { startTime: string; endTime: string }[]
  serviceDuration: number
  bufferMinutes: number
  existingAppointments: { startAt: Date; endAt: Date }[]
  now: Date
}

const MINUTE = 60_000

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number)
  return hours * 60 + minutes
}

function toTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

/**
 * The start times ("HH:mm", on the professional's clock) a service can be booked at on one day:
 * inside one of the day's windows (each window starts its own sequence), in the future, and clear
 * of other appointments plus the buffer after each one.
 */
export function calculateAvailableSlots(params: SlotParams): string[] {
  const { date, timeZone, windows, serviceDuration, bufferMinutes, existingAppointments, now } =
    params

  const starts = new Set<number>()
  for (const { startTime, endTime } of windows) {
    const end = toMinutes(endTime)
    for (let t = toMinutes(startTime); t + serviceDuration <= end; t += serviceDuration) {
      starts.add(t)
    }
  }

  const slots: string[] = []
  for (const start of [...starts].sort((a, b) => a - b)) {
    const time = toTime(start)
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
