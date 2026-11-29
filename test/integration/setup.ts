import { afterAll, beforeEach, vi } from "vitest"
import { prisma } from "@/lib/prisma"

// Emails are recorded, never sent.
vi.mock("@/lib/email", () => ({
  sendClientConfirmationEmail: vi.fn(async () => {}),
  sendProfessionalNotificationEmail: vi.fn(async () => {}),
  sendProfessionalChangeEmail: vi.fn(async () => {}),
  sendReminderEmail: vi.fn(async () => true),
}))

// Each request comes from its own address unless a test says otherwise.
vi.mock("next/headers", () => ({
  headers: vi.fn(
    async () => new Headers({ "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250)}` })
  ),
}))

beforeEach(async () => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`
  )
  vi.clearAllMocks()
})

afterAll(async () => {
  await prisma.$disconnect()
})
