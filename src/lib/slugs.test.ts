import { readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { isReservedSlug } from "./slugs"

/** The app's own top-level paths: folders under src/app, through route groups like (auth). */
function topLevelRoutes(dir = path.resolve(import.meta.dirname, "../app")): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      entry.name.startsWith("(")
        ? topLevelRoutes(path.join(dir, entry.name))
        : entry.name.startsWith("[")
          ? []
          : [entry.name]
    )
}

describe("reserved slugs", () => {
  it("cover every top-level route of the app", () => {
    const routes = topLevelRoutes()
    expect(routes).toContain("dashboard")
    for (const route of routes) expect(isReservedSlug(route), route).toBe(true)
  })

  it("leave professionals' names alone", () => {
    expect(isReservedSlug("ana-silva")).toBe(false)
    expect(isReservedSlug("dashboard-da-ana")).toBe(false)
  })
})
