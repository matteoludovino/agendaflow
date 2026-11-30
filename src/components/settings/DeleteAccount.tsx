"use client"

import { useState, useTransition } from "react"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { deleteAccountAction } from "@/actions/user.actions"

/** Deleting the account, after typing its email. */
export function DeleteAccount({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [isPending, startTransition] = useTransition()

  function remove() {
    startTransition(async () => {
      const result = await deleteAccountAction(typed)
      // On success the action signs out and redirects; only errors come back.
      if (result && !result.success) toast.error(result.error)
    })
  }

  return (
    <section className="space-y-3 rounded-xl border border-destructive/30 p-5">
      <div>
        <h2 className="text-sm font-semibold">Excluir conta</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Cancela sua assinatura no Stripe e apaga a conta, os serviços, os horários e todos os
          agendamentos, com os dados dos seus clientes. Não dá para desfazer.
        </p>
      </div>
      {open ? (
        <div className="space-y-2">
          <label htmlFor="confirm-email" className="text-xs text-muted-foreground">
            Digite <strong className="text-foreground">{email}</strong> para confirmar
          </label>
          <input
            id="confirm-email"
            type="email"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={remove}
              disabled={isPending || typed.trim().toLowerCase() !== email.toLowerCase()}
              className="flex items-center gap-2 rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground disabled:opacity-50"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Excluir minha conta
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setTyped("")
              }}
              className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
            >
              Manter
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-md border border-destructive/40 px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/5"
        >
          <Trash2 className="h-4 w-4" />
          Excluir conta
        </button>
      )}
    </section>
  )
}
