import { TZDate } from "@date-fns/tz"
import { addMonths, format, startOfMonth } from "date-fns"
import { ptBR } from "date-fns/locale"

/**
 * Times in AgendaFlow belong to the professional's timezone (`User.timezone`), never to the
 * server's: production runs in UTC, so anything built with `setHours` or formatted without a zone
 * lands hours away from what the professional set. Dates travel as "yyyy-MM-dd" strings and times
 * as "HH:mm"; instants are `Date`s.
 */

export const DEFAULT_TIMEZONE = "America/Sao_Paulo"

const DAYS = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const

export type Weekday = (typeof DAYS)[number]

function parts(date: string): [number, number, number] {
  const [year, month, day] = date.split("-").map(Number)
  return [year, month, day]
}

/** The instant a wall-clock date and time ("2026-12-02", "09:00") names in a timezone. */
export function zonedDateTime(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = parts(date)
  const [hours, minutes] = time.split(":").map(Number)
  return new Date(new TZDate(year, month - 1, day, hours, minutes, timeZone).getTime())
}

/** A calendar date some days later ("2026-12-31" + 1 = "2027-01-01"). */
export function addDaysTo(date: string, days: number): string {
  const [year, month, day] = parts(date)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** A calendar day in a timezone, as instants: from its midnight to the next one (exclusive). */
export function zonedDayRange(date: string, timeZone: string): { start: Date; end: Date } {
  return {
    start: zonedDateTime(date, "00:00", timeZone),
    end: zonedDateTime(addDaysTo(date, 1), "00:00", timeZone),
  }
}

/** The calendar month an instant falls in, in a timezone, as instants (end exclusive). */
export function zonedMonthRange(instant: Date, timeZone: string): { start: Date; end: Date } {
  const start = startOfMonth(new TZDate(instant, timeZone))
  return {
    start: new Date(start.getTime()),
    end: new Date(addMonths(start, 1).getTime()),
  }
}

/** Today's date in a timezone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return format(new TZDate(now, timeZone), "yyyy-MM-dd")
}

/** The day of the week of a calendar date (no timezone involved). */
export function weekdayOf(date: string): Weekday {
  const [year, month, day] = parts(date)
  return DAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
}

/** Formats an instant as the clock on the wall in a timezone shows it. */
export function formatInZone(instant: Date | string, pattern: string, timeZone: string): string {
  return format(new TZDate(new Date(instant), timeZone), pattern, { locale: ptBR })
}

/**
 * Blocked days are calendar dates with no time of day. They're stored at noon UTC of the date, so
 * the date reads back the same in any timezone from UTC-12 to UTC+11.
 */
export function calendarDateToDb(date: string): Date {
  return new Date(`${date}T12:00:00.000Z`)
}

export function calendarDateFromDb(stored: Date): string {
  return stored.toISOString().slice(0, 10)
}

/** The stored range covering one calendar date, for queries. */
export function calendarDateDbRange(date: string): { gte: Date; lt: Date } {
  return {
    gte: new Date(`${date}T00:00:00.000Z`),
    lt: new Date(`${addDaysTo(date, 1)}T00:00:00.000Z`),
  }
}

/** Short label for a timezone ("horário de Brasília"), for pages a client in another zone may read. */
export function timezoneLabel(timeZone: string): string {
  const city = timeZone.split("/").pop()?.replace(/_/g, " ") ?? timeZone
  return timeZone === DEFAULT_TIMEZONE ? "horário de Brasília" : `horário de ${city}`
}
