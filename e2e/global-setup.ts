import { execSync } from "node:child_process"
import { PrismaClient } from "@prisma/client"
import { E2E_DATABASE_URL } from "../playwright.config"

/** Each run starts from an empty, fully migrated database. */
export default async function globalSetup() {
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
    stdio: "pipe",
  })
  const prisma = new PrismaClient({ datasourceUrl: E2E_DATABASE_URL })
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`
  )
  await prisma.$disconnect()
}
