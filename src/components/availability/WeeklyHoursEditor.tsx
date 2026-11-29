"use client"

import { Clock, Plus, X } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  MAX_WINDOWS_PER_DAY,
  WEEKDAYS,
  type DayOfWeek,
  type TimeWindow,
  type WeekDay,
} from "@/lib/weekly-hours"

interface WeeklyHoursEditorProps {
  week: WeekDay[]
  onChange: (week: WeekDay[]) => void
}

const timeInput =
  "h-8 rounded-md border bg-background px-2 text-sm tabular-nums shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"

/** Days of the week with one or more working windows each (a lunch break makes two). */
export function WeeklyHoursEditor({ week, onChange }: WeeklyHoursEditorProps) {
  function update(dayOfWeek: DayOfWeek, change: (day: WeekDay) => WeekDay) {
    onChange(week.map((day) => (day.dayOfWeek === dayOfWeek ? change(day) : day)))
  }

  function setWindow(day: WeekDay, index: number, patch: Partial<TimeWindow>) {
    update(day.dayOfWeek, (d) => ({
      ...d,
      windows: d.windows.map((w, i) => (i === index ? { ...w, ...patch } : w)),
    }))
  }

  function addWindow(day: WeekDay) {
    const last = day.windows[day.windows.length - 1]
    // The new window starts an hour after the last one ends, two hours long, capped at midnight.
    const [h, m] = (last?.endTime ?? "08:00").split(":").map(Number)
    const start = Math.min(h + 1, 22)
    const pad = (n: number) => String(n).padStart(2, "0")
    update(day.dayOfWeek, (d) => ({
      ...d,
      windows: [
        ...d.windows,
        {
          startTime: `${pad(start)}:${pad(m)}`,
          endTime: `${pad(Math.min(start + 2, 23))}:${pad(m)}`,
        },
      ],
    }))
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Dia da semana
        </span>
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Horários de atendimento
        </span>
      </div>

      <ul className="divide-y divide-border">
        {week.map((day) => {
          const { label, short } = WEEKDAYS.find((d) => d.dayOfWeek === day.dayOfWeek)!
          return (
            <li
              key={day.dayOfWeek}
              className={cn(
                "flex items-start gap-4 px-4 py-3 transition-colors",
                day.isActive ? "bg-background" : "bg-muted/20"
              )}
            >
              <button
                type="button"
                role="switch"
                aria-checked={day.isActive}
                aria-label={`${day.isActive ? "Desativar" : "Ativar"} ${label}`}
                onClick={() => update(day.dayOfWeek, (d) => ({ ...d, isActive: !d.isActive }))}
                className={cn(
                  "relative mt-1.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  day.isActive ? "bg-primary" : "bg-muted-foreground/30"
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-background shadow-sm transition-transform",
                    day.isActive ? "translate-x-4" : "translate-x-0.5"
                  )}
                />
              </button>

              <span
                className={cn(
                  "mt-1.5 w-28 text-sm font-medium",
                  !day.isActive && "text-muted-foreground"
                )}
              >
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </span>

              {day.isActive ? (
                <div className="ml-auto flex flex-col items-end gap-2">
                  {day.windows.map((window, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input
                        type="time"
                        aria-label={`${label}: início do intervalo ${index + 1}`}
                        value={window.startTime}
                        onChange={(e) => setWindow(day, index, { startTime: e.target.value })}
                        className={cn(timeInput, "border-input")}
                      />
                      <span className="text-muted-foreground">—</span>
                      <input
                        type="time"
                        aria-label={`${label}: término do intervalo ${index + 1}`}
                        value={window.endTime}
                        onChange={(e) => setWindow(day, index, { endTime: e.target.value })}
                        className={cn(
                          timeInput,
                          window.startTime >= window.endTime
                            ? "border-destructive focus-visible:ring-destructive"
                            : "border-input"
                        )}
                      />
                      <button
                        type="button"
                        aria-label={`${label}: remover intervalo ${index + 1}`}
                        disabled={day.windows.length === 1}
                        onClick={() =>
                          update(day.dayOfWeek, (d) => ({
                            ...d,
                            windows: d.windows.filter((_, i) => i !== index),
                          }))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:invisible"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {day.windows.length < MAX_WINDOWS_PER_DAY && (
                    <button
                      type="button"
                      onClick={() => addWindow(day)}
                      className="mr-10 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      Adicionar intervalo
                    </button>
                  )}
                </div>
              ) : (
                <div className="ml-auto mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  Indisponível
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
