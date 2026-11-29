import { describe, expect, it } from "vitest"
import { formatPrice } from "./utils"
import { serviceSchema } from "./validations/service.schema"

const service = (price: string) =>
  serviceSchema.safeParse({ name: "Consulta", duration: "60", priceCents: price })

describe("prices", () => {
  it("are typed in reais and stored as whole centavos", () => {
    expect(service("120").data?.priceCents).toBe(12000)
    expect(service("19.99").data?.priceCents).toBe(1999)
    // 0.1 + 0.2 style float noise doesn't leak into storage
    expect(service("0.3").data?.priceCents).toBe(30)
    expect(service("1.005").data?.priceCents).toBe(100)
    expect(service("0").data?.priceCents).toBe(0)
  })

  it("refuses negative and absurd prices", () => {
    expect(service("-1").success).toBe(false)
    expect(service("100000").success).toBe(false)
    expect(service("abc").success).toBe(false)
  })

  it("are shown in reais", () => {
    const nbsp = / /g
    expect(formatPrice(12050).replace(nbsp, " ")).toBe("R$ 120,50")
    expect(formatPrice(1999).replace(nbsp, " ")).toBe("R$ 19,99")
    expect(formatPrice(0).replace(nbsp, " ")).toBe("R$ 0,00")
  })
})
