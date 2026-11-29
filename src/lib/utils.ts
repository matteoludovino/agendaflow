import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { formatDistanceToNow } from "date-fns"
import { formatInZone } from "@/lib/time"
import { ptBR } from "date-fns/locale"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Prices are integer centavos; this is the only place they become reais. */
export function formatPrice(cents: number, currency = "BRL"): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
  }).format(cents / 100)
}

/** Instants are shown on the professional's clock: pass their `timezone`, never the server's. */
export function formatDate(date: Date | string, timeZone: string): string {
  return formatInZone(date, "dd/MM/yyyy", timeZone)
}

export function formatDateTime(date: Date | string, timeZone: string): string {
  return formatInZone(date, "dd/MM/yyyy 'às' HH:mm", timeZone)
}

export function formatTime(date: Date | string, timeZone: string): string {
  return formatInZone(date, "HH:mm", timeZone)
}

export function formatRelative(date: Date | string): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true, locale: ptBR })
}

export function generateInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("")
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}min` : `${h}h`
}
