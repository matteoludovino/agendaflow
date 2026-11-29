"use client"

import { useState, useTransition } from "react"
import { Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import type { Availability } from "@prisma/client"
import { saveAvailabilityAction } from "@/actions/availability.actions"
import { WeeklyHoursEditor } from "@/components/availability/WeeklyHoursEditor"
import { weekFromRows, weekProblem, type WeekDay } from "@/lib/weekly-hours"

interface DashboardScheduleEditorProps {
  initialAvailability: Availability[]
}

export function DashboardScheduleEditor({ initialAvailability }: DashboardScheduleEditorProps) {
  const [isPending, startTransition] = useTransition()
  const [week, setWeek] = useState<WeekDay[]>(() => weekFromRows(initialAvailability))
  const [hasChanges, setHasChanges] = useState(false)

  function handleSave() {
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
      toast.success("Disponibilidade salva")
      setHasChanges(false)
    })
  }

  const activeDays = week.filter((d) => d.isActive).length

  return (
    <div className="space-y-4">
      <WeeklyHoursEditor
        week={week}
        onChange={(next) => {
          setWeek(next)
          setHasChanges(true)
        }}
      />

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {activeDays === 0
            ? "Nenhum dia ativo"
            : `${activeDays} dia${activeDays !== 1 ? "s" : ""} ativo${activeDays !== 1 ? "s" : ""} por semana`}
        </p>

        <button
          type="button"
          onClick={handleSave}
          disabled={isPending || !hasChanges}
          className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar horários
        </button>
      </div>
    </div>
  )
}
