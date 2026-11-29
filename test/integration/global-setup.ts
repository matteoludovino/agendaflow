import { execSync } from "node:child_process"

/** Brings the test database to the latest migration (creating it if needed) once per run. */
export default function setup() {
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgresql://agendaflow:agendaflow@localhost:5442/agendaflow_test"
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  })
}
