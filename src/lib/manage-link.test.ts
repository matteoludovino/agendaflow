import { beforeAll, describe, expect, it, vi } from "vitest"
import { calendarFile } from "./ics"
import { appointmentIdFromToken, clientLinks, manageToken } from "./manage-link"

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-for-manage-links"
})

describe("manage links", () => {
  it("name the appointment they were made for", () => {
    expect(appointmentIdFromToken(manageToken("cmabc123"))).toBe("cmabc123")
  })

  it("refuse a forged, altered or malformed token", () => {
    const token = manageToken("cmabc123")
    const [, signature] = token.split(".")
    expect(appointmentIdFromToken(`cmother999.${signature}`)).toBeNull()
    expect(appointmentIdFromToken(`${token.slice(0, -1)}x`)).toBeNull()
    expect(appointmentIdFromToken("cmabc123")).toBeNull()
    expect(appointmentIdFromToken(`${token}.extra`)).toBeNull()
    expect(appointmentIdFromToken("")).toBeNull()
  })

  it("work with the secret under its older name, as Auth.js does", () => {
    const token = manageToken("cmabc123")
    delete process.env.AUTH_SECRET
    process.env.NEXTAUTH_SECRET = "test-secret-for-manage-links"
    expect(appointmentIdFromToken(token)).toBe("cmabc123")
    delete process.env.NEXTAUTH_SECRET
    process.env.AUTH_SECRET = "test-secret-for-manage-links"
  })

  it("without any secret: no links, and every token is simply not found", () => {
    const token = manageToken("cmabc123")
    delete process.env.AUTH_SECRET
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(clientLinks("cmabc123")).toBeNull()
    expect(appointmentIdFromToken(token)).toBeNull()
    expect(appointmentIdFromToken("x.y")).toBeNull()
    error.mockRestore()
    process.env.AUTH_SECRET = "test-secret-for-manage-links"
    expect(clientLinks("cmabc123")?.manageUrl).toContain(`/agendamento/${token}`)
  })

  it("depend on the secret", () => {
    const token = manageToken("cmabc123")
    process.env.AUTH_SECRET = "another-secret"
    expect(appointmentIdFromToken(token)).toBeNull()
    process.env.AUTH_SECRET = "test-secret-for-manage-links"
  })
})

describe("calendar file", () => {
  const event = {
    uid: "apt-1@agendaflow",
    start: new Date("2026-12-02T12:00:00Z"),
    end: new Date("2026-12-02T13:00:00Z"),
    title: "Consulta com Ana; retorno, revisão",
    description: "Linha 1\nLinha 2",
  }
  const now = new Date("2026-11-30T10:00:00Z")

  it("is one event in UTC with escaped text and CRLF lines", () => {
    const ics = calendarFile(event, now)
    expect(ics).toContain("DTSTART:20261202T120000Z\r\n")
    expect(ics).toContain("DTEND:20261202T130000Z\r\n")
    expect(ics).toContain("DTSTAMP:20261130T100000Z\r\n")
    expect(ics).toContain("SUMMARY:Consulta com Ana\\; retorno\\, revisão\r\n")
    expect(ics).toContain("DESCRIPTION:Linha 1\\nLinha 2\r\n")
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true)
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true)
  })

  it("folds long lines at 75 bytes", () => {
    const ics = calendarFile({ ...event, description: "á".repeat(100) }, now)
    for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75)
    const unfolded = ics.replace(/\r\n /g, "")
    expect(unfolded).toContain(`DESCRIPTION:${"á".repeat(100)}`)
  })

  it("marks a cancelled appointment as cancelled", () => {
    const ics = calendarFile({ ...event, cancelled: true, sequence: 2 }, now)
    expect(ics).toContain("STATUS:CANCELLED")
    expect(ics).toContain("METHOD:CANCEL")
    expect(ics).toContain("SEQUENCE:2")
  })
})
