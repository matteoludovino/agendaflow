import { defineConfig } from "@playwright/test"
import base from "./playwright.config"

/** `npm run docs:gif`: records the README's GIF from the real app (not part of the test suite). */
export default defineConfig({
  ...base,
  testDir: "scripts/capture",
  retries: 0,
  use: { ...base.use, viewport: { width: 1280, height: 800 }, colorScheme: "light" },
})
