"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import type { Availability } from "@prisma/client"
import { saveAvailabilityAction } from "@/actions/availability.actions"
import { WeeklyHoursEditor } from "@/components/availability/WeeklyHoursEditor"
import { weekFromRows, weekProblem, type WeekDay } from "@/lib/weekly-hours"

interface ScheduleFormProps {
  initialAvailability: Availability[]
}

export function ScheduleForm({ initialAvailability }: ScheduleFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [week, setWeek] = useState<WeekDay[]>(() => weekFromRows(initialAvailability))

  function handleSubmit() {
    const problem = weekProblem(week)
    if (problem) {
      toast.error(problem)
      return
    }

    startTransition(async () => {
      const result = await saveAvailabilityAction({ days: week })
      if (!result.success) {
        toast.error(result.error)
        return
      }
      router.push("/onboarding/plan")
    })
  }

  const activeDays = week.filter((d) => d.isActive).length

  return (
    <div className="space-y-6">
      <WeeklyHoursEditor week={week} onChange={setWeek} />

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {activeDays === 0
            ? "Nenhum dia ativo"
            : `${activeDays} dia${activeDays > 1 ? "s" : ""} ativo${activeDays > 1 ? "s" : ""}`}
        </p>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => router.push("/onboarding")}
            className="flex h-9 items-center rounded-md border border-border px-4 text-sm font-medium transition-colors hover:bg-muted"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isPending}
            className="flex h-9 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Continuar
          </button>
        </div>
      </div>
    </div>
  )
}
