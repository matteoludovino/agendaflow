import { describe, expect, it } from "vitest"
import { calculateAvailableSlots } from "./slots"

const SP = "America/Sao_Paulo"
const at = (iso: string) => new Date(iso)

function slots(overrides: Partial<Parameters<typeof calculateAvailableSlots>[0]> = {}) {
  return calculateAvailableSlots({
    date: "2026-12-02",
    timeZone: SP,
    windows: [{ startTime: "09:00", endTime: "12:00" }],
    serviceDuration: 60,
    bufferMinutes: 0,
    existingAppointments: [],
    now: at("2026-12-01T12:00:00Z"),
    ...overrides,
  })
}

describe("calculateAvailableSlots", () => {
  it("offers each start time whose whole service fits the window", () => {
    expect(slots()).toEqual(["09:00", "10:00", "11:00"])
    expect(
      slots({ serviceDuration: 45, windows: [{ startTime: "09:00", endTime: "11:00" }] })
    ).toEqual(["09:00", "09:45"])
  })

  it("leaves out times already past on the professional's clock", () => {
    // 10:30 in São Paulo
    expect(slots({ now: at("2026-12-02T13:30:00Z") })).toEqual(["11:00"])
    // exactly 10:00: a slot starting now is gone
    expect(slots({ now: at("2026-12-02T13:00:00Z") })).toEqual(["11:00"])
  })

  it("leaves out times that overlap an appointment", () => {
    const taken = [{ startAt: at("2026-12-02T13:00:00Z"), endAt: at("2026-12-02T14:00:00Z") }]
    expect(slots({ existingAppointments: taken })).toEqual(["09:00", "11:00"])
  })

  it("lets a slot start where an appointment ends, and end where one starts", () => {
    const taken = [{ startAt: at("2026-12-02T13:30:00Z"), endAt: at("2026-12-02T14:00:00Z") }]
    expect(slots({ serviceDuration: 30 })).toContain("10:00")
    expect(slots({ serviceDuration: 30, existingAppointments: taken })).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "11:00",
      "11:30",
    ])
  })

  it("keeps the buffer free after each appointment", () => {
    const taken = [{ startAt: at("2026-12-02T12:00:00Z"), endAt: at("2026-12-02T13:00:00Z") }]
    expect(slots({ existingAppointments: taken, bufferMinutes: 15 })).toEqual(["11:00"])
    expect(slots({ existingAppointments: taken, bufferMinutes: 0 })).toEqual(["10:00", "11:00"])
  })

  it("reads the window in the professional's zone", () => {
    // 09:00 in Manaus is 13:00 UTC; at 12:30 UTC nothing has passed yet there.
    expect(slots({ timeZone: "America/Manaus", now: at("2026-12-02T12:30:00Z") })).toEqual([
      "09:00",
      "10:00",
      "11:00",
    ])
  })

  it("offers each window of the day, each from its own start", () => {
    const lunchBreak = [
      { startTime: "09:00", endTime: "12:00" },
      { startTime: "13:30", endTime: "16:00" },
    ]
    expect(slots({ windows: lunchBreak })).toEqual(["09:00", "10:00", "11:00", "13:30", "14:30"])
  })

  it("offers nothing without windows", () => {
    expect(slots({ windows: [] })).toEqual([])
  })
})
