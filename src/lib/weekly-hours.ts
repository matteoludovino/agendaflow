/**
 * A professional's weekly hours: for each day of the week, whether they work and in which time
 * windows ("09:00–12:00" and "14:00–18:00", for a lunch break). Stored as one Availability row per
 * window; days off keep their windows with isActive false, so switching a day back on restores them.
 */

export const WEEKDAYS = [
  { dayOfWeek: "MONDAY", label: "Segunda-feira", short: "Seg" },
  { dayOfWeek: "TUESDAY", label: "Terça-feira", short: "Ter" },
  { dayOfWeek: "WEDNESDAY", label: "Quarta-feira", short: "Qua" },
  { dayOfWeek: "THURSDAY", label: "Quinta-feira", short: "Qui" },
  { dayOfWeek: "FRIDAY", label: "Sexta-feira", short: "Sex" },
  { dayOfWeek: "SATURDAY", label: "Sábado", short: "Sáb" },
  { dayOfWeek: "SUNDAY", label: "Domingo", short: "Dom" },
] as const

export type DayOfWeek = (typeof WEEKDAYS)[number]["dayOfWeek"]

export const MAX_WINDOWS_PER_DAY = 4

export interface TimeWindow {
  startTime: string
  endTime: string
}

export interface WeekDay {
  dayOfWeek: DayOfWeek
  isActive: boolean
  windows: TimeWindow[]
}

interface AvailabilityRow {
  dayOfWeek: string
  startTime: string
  endTime: string
  isActive: boolean
}

const WEEKDAY_DEFAULT: TimeWindow[] = [{ startTime: "09:00", endTime: "18:00" }]
const WEEKEND_DEFAULT: TimeWindow[] = [{ startTime: "09:00", endTime: "13:00" }]

/** The week as stored, with a default (Mon–Fri 09:00–18:00) for days never saved. */
export function weekFromRows(rows: AvailabilityRow[]): WeekDay[] {
  return WEEKDAYS.map(({ dayOfWeek }) => {
    const own = rows
      .filter((row) => row.dayOfWeek === dayOfWeek)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
    if (own.length > 0) {
      return {
        dayOfWeek,
        isActive: own.some((row) => row.isActive),
        windows: own.map(({ startTime, endTime }) => ({ startTime, endTime })),
      }
    }
    const weekend = dayOfWeek === "SATURDAY" || dayOfWeek === "SUNDAY"
    return {
      dayOfWeek,
      isActive: rows.length === 0 && !weekend,
      windows: weekend ? WEEKEND_DEFAULT : WEEKDAY_DEFAULT,
    }
  })
}

export function rowsFromWeek(week: WeekDay[]): (AvailabilityRow & { dayOfWeek: DayOfWeek })[] {
  return week.flatMap((day) =>
    [...day.windows]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map(({ startTime, endTime }) => ({
        dayOfWeek: day.dayOfWeek,
        startTime,
        endTime,
        isActive: day.isActive,
      }))
  )
}

function label(dayOfWeek: DayOfWeek): string {
  return WEEKDAYS.find((d) => d.dayOfWeek === dayOfWeek)?.label ?? dayOfWeek
}

/** What's wrong with a week, in words for the professional, or null when it can be saved. */
export function weekProblem(week: WeekDay[]): string | null {
  if (!week.some((day) => day.isActive)) return "Ative ao menos um dia de atendimento"

  for (const day of week) {
    if (day.windows.length === 0) return `${label(day.dayOfWeek)}: adicione um horário`
    if (day.windows.length > MAX_WINDOWS_PER_DAY) {
      return `${label(day.dayOfWeek)}: no máximo ${MAX_WINDOWS_PER_DAY} intervalos por dia`
    }
    const sorted = [...day.windows].sort((a, b) => a.startTime.localeCompare(b.startTime))
    for (const [i, window] of sorted.entries()) {
      if (window.startTime >= window.endTime) {
        return `${label(day.dayOfWeek)}: o início deve ser antes do término`
      }
      const next = sorted[i + 1]
      if (next && next.startTime < window.endTime) {
        return `${label(day.dayOfWeek)}: os intervalos não podem se sobrepor`
      }
    }
  }
  return null
}
