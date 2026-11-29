import { describe, expect, it } from "vitest"
import { canDo, isWithinLimit, PLANS } from "./plans"

describe("plan limits", () => {
  it("Free takes 20 appointments a month and 3 services", () => {
    expect(isWithinLimit("FREE", "appointmentsPerMonth", 19)).toBe(true)
    expect(isWithinLimit("FREE", "appointmentsPerMonth", 20)).toBe(false)
    expect(isWithinLimit("FREE", "services", 2)).toBe(true)
    expect(isWithinLimit("FREE", "services", 3)).toBe(false)
  })

  it("Pro takes 200, Business has no limit", () => {
    expect(isWithinLimit("PRO", "appointmentsPerMonth", 199)).toBe(true)
    expect(isWithinLimit("PRO", "appointmentsPerMonth", 200)).toBe(false)
    expect(isWithinLimit("BUSINESS", "appointmentsPerMonth", 100_000)).toBe(true)
  })

  it("an unknown plan allows nothing", () => {
    expect(isWithinLimit("GOLD", "appointmentsPerMonth", 0)).toBe(false)
    expect(canDo("GOLD", "customSlug")).toBe(false)
  })

  it("only paid plans get a custom link and an unbranded page", () => {
    expect(canDo("FREE", "customSlug")).toBe(false)
    expect(canDo("FREE", "removeAgendaflowBranding")).toBe(false)
    for (const plan of ["PRO", "BUSINESS"]) {
      expect(canDo(plan, "customSlug")).toBe(true)
      expect(canDo(plan, "removeAgendaflowBranding")).toBe(true)
    }
  })

  it("the advertised monthly limits match the enforced ones", () => {
    for (const plan of Object.values(PLANS)) {
      const limit = plan.limits.appointmentsPerMonth
      const advertised = limit === -1 ? "Agendamentos ilimitados" : `${limit} agendamentos/mês`
      expect(plan.features).toContain(advertised)
    }
  })
})
