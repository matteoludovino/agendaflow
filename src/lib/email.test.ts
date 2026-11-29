import { afterEach, describe, expect, it, vi } from "vitest"
import { sendProfessionalNotificationEmail } from "./email"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("emails", () => {
  it("escape what the client typed", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test")
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response("{}"))
    vi.stubGlobal("fetch", fetch)

    await sendProfessionalNotificationEmail({
      clientName: '<a href="https://evil.example">Clique</a>',
      clientEmail: "x@example.com",
      professionalName: "Ana",
      professionalEmail: "ana@example.com",
      serviceName: "Consulta",
      serviceDuration: 60,
      servicePriceCents: 12000,
      startAt: new Date("2026-12-02T12:00:00Z"),
      timezone: "America/Sao_Paulo",
    })

    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body))
    expect(body.html).not.toContain('<a href="https://evil.example">')
    expect(body.html).toContain("&lt;a href=&quot;https://evil.example&quot;&gt;Clique&lt;/a&gt;")
    expect(body.html).toContain("02/12/2026 às 09:00")
    expect(body.subject).toBe(
      'Novo agendamento: <a href="https://evil.example">Clique</a> — 02/12/2026'
    )
  })
})
