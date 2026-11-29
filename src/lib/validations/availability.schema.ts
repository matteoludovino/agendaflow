import { z } from "zod"
import { WEEKDAYS, weekProblem, type DayOfWeek } from "@/lib/weekly-hours"

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

const windowSchema = z.object({
  startTime: z.string().regex(TIME, "Horário inválido"),
  endTime: z.string().regex(TIME, "Horário inválido"),
})

const daySchema = z.object({
  dayOfWeek: z.enum(WEEKDAYS.map((d) => d.dayOfWeek) as [DayOfWeek, ...DayOfWeek[]]),
  isActive: z.boolean(),
  windows: z.array(windowSchema),
})

export const availabilitySchema = z.object({
  days: z
    .array(daySchema)
    .length(WEEKDAYS.length, "Envie os sete dias da semana")
    .refine((days) => new Set(days.map((d) => d.dayOfWeek)).size === days.length, {
      message: "Dia repetido",
    })
    .superRefine((days, ctx) => {
      const problem = weekProblem(days)
      if (problem) ctx.addIssue({ code: "custom", message: problem })
    }),
})

export type AvailabilityInput = z.infer<typeof availabilitySchema>
