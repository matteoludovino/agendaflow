"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CalendarPlus, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { BookingCalendar } from "@/components/booking/BookingCalendar"
import {
  cancelMyAppointmentAction,
  moveMyAppointmentAction,
  slotsForMovingAction,
} from "@/actions/client-appointment.actions"

interface ManageAppointmentProps {
  token: string
  calendarUrl: string
  cancelled: boolean
  /** Why the client can't change it anymore, or null when they still can. */
  changesBlockedReason: string | null
  calendar: {
    professionalId: string
    serviceId: string
    slug: string
    availableDays: string[]
    blockedDates: string[]
    today: string
    timezoneNote: string
  }
}

const outline =
  "flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"

export function ManageAppointment({
  token,
  calendarUrl,
  cancelled,
  changesBlockedReason,
  calendar,
}: ManageAppointmentProps) {
  const router = useRouter()
  const [mode, setMode] = useState<"idle" | "moving" | "confirm-cancel">("idle")
  const [isPending, startTransition] = useTransition()

  function cancel() {
    startTransition(async () => {
      const result = await cancelMyAppointmentAction(token)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success("Agendamento cancelado. O profissional foi avisado.")
      setMode("idle")
      router.refresh()
    })
  }

  async function move(date: string, time: string) {
    const result = await moveMyAppointmentAction(token, date, time)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success("Agendamento remarcado. Enviamos a confirmação por e-mail.")
    setMode("idle")
    router.refresh()
  }

  return (
    <div className="space-y-4">
      {!cancelled && (
        <a href={calendarUrl} className={outline}>
          <CalendarPlus className="h-4 w-4" />
          Adicionar ao calendário
        </a>
      )}

      {changesBlockedReason ? (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          {changesBlockedReason}
        </p>
      ) : mode === "moving" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Escolha o novo horário</h2>
            <button type="button" onClick={() => setMode("idle")} className="text-sm underline">
              Voltar
            </button>
          </div>
          <BookingCalendar
            {...calendar}
            loadSlots={(date) => slotsForMovingAction(token, date)}
            onChoose={move}
            chooseLabel={(time) => `Remarcar para ${time}`}
          />
        </div>
      ) : mode === "confirm-cancel" ? (
        <div className="space-y-3 rounded-lg border border-destructive/40 p-4">
          <p className="text-sm">
            Cancelar este agendamento? O horário fica livre para outra pessoa.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={cancel}
              disabled={isPending}
              className="flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground disabled:opacity-50"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Cancelar agendamento
            </button>
            <button type="button" onClick={() => setMode("idle")} className={outline}>
              Manter
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setMode("moving")} className={outline}>
            Remarcar
          </button>
          <button type="button" onClick={() => setMode("confirm-cancel")} className={outline}>
            Cancelar
          </button>
        </div>
      )}
    </div>
  )
}
