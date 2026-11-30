import { defineConfig, devices } from "@playwright/test"

/**
 * End to end: the production build (`next build` + `next start`) against its own PostgreSQL
 * database, with the server in UTC like on Vercel.
 */
const PORT = 3060
export const BASE_URL = `http://localhost:${PORT}`
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://agendaflow:agendaflow@localhost:5442/agendaflow_e2e"

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx prisma migrate deploy && npx next build && npx next start -p ${PORT}`,
    url: BASE_URL,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: {
      TZ: "UTC",
      NEXT_DIST_DIR: ".next-e2e",
      DATABASE_URL: E2E_DATABASE_URL,
      AUTH_SECRET: "e2e-secret-not-used-anywhere-else-0000",
      AUTH_TRUST_HOST: "true",
      AUTH_URL: BASE_URL,
      NEXT_PUBLIC_APP_URL: BASE_URL,
      CONTACT_EMAIL: "privacidade@e2e.test",
    },
  },
})
