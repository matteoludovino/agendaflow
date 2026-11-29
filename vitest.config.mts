import path from "node:path"
import { defineConfig } from "vitest/config"

const alias = { "@": path.resolve(import.meta.dirname, "src") }

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          // Production runs in UTC; the code must not depend on it either way.
          env: { TZ: "UTC" },
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["test/integration/**/*.test.ts"],
          globalSetup: ["test/integration/global-setup.ts"],
          setupFiles: ["test/integration/setup.ts"],
          env: {
            TZ: "UTC",
            AUTH_SECRET: "integration-test-secret",
            STRIPE_PRO_PRICE_ID: "price_pro_test",
            STRIPE_BUSINESS_PRICE_ID: "price_business_test",
            STRIPE_WEBHOOK_SECRET: "whsec_integration_test",
            DATABASE_URL:
              process.env.TEST_DATABASE_URL ??
              "postgresql://agendaflow:agendaflow@localhost:5442/agendaflow_test",
          },
          // One database: test files run one after another.
          fileParallelism: false,
        },
      },
    ],
  },
})
