import { describe, expect, it } from "vitest"
import { rowsFromWeek, weekFromRows, weekProblem, type WeekDay } from "./weekly-hours"

const row = (dayOfWeek: string, startTime: string, endTime: string, isActive = true) => ({
  dayOfWeek,
  startTime,
  endTime,
  isActive,
})

function week(overrides: Partial<Record<WeekDay["dayOfWeek"], Partial<WeekDay>>> = {}) {
  return weekFromRows([]).map((day) => ({ ...day, ...overrides[day.dayOfWeek] }))
}

describe("weekFromRows", () => {
  it("a professional who never saved gets Mon–Fri 09:00–18:00", () => {
    const days = weekFromRows([])
    expect(days.filter((d) => d.isActive).map((d) => d.dayOfWeek)).toEqual([
      "MONDAY",
      "TUESDAY",
      "WEDNESDAY",
      "THURSDAY",
      "FRIDAY",
    ])
    expect(days[0].windows).toEqual([{ startTime: "09:00", endTime: "18:00" }])
  })

  it("groups several windows of a day, in order", () => {
    const days = weekFromRows([row("MONDAY", "14:00", "18:00"), row("MONDAY", "09:00", "12:00")])
    expect(days[0]).toEqual({
      dayOfWeek: "MONDAY",
      isActive: true,
      windows: [
        { startTime: "09:00", endTime: "12:00" },
        { startTime: "14:00", endTime: "18:00" },
      ],
    })
  })

  it("days missing from a saved week are off", () => {
    const days = weekFromRows([row("MONDAY", "09:00", "12:00")])
    expect(days.find((d) => d.dayOfWeek === "TUESDAY")?.isActive).toBe(false)
  })

  it("a day switched off keeps its windows", () => {
    const days = weekFromRows([row("FRIDAY", "08:00", "11:00", false)])
    const friday = days.find((d) => d.dayOfWeek === "FRIDAY")
    expect(friday).toEqual({
      dayOfWeek: "FRIDAY",
      isActive: false,
      windows: [{ startTime: "08:00", endTime: "11:00" }],
    })
  })

  it("round-trips through rows", () => {
    const rows = [
      row("MONDAY", "09:00", "12:00"),
      row("MONDAY", "14:00", "18:00"),
      row("SATURDAY", "10:00", "13:00", false),
    ]
    expect(weekFromRows(rowsFromWeek(weekFromRows(rows)))).toEqual(weekFromRows(rows))
  })
})

describe("weekProblem", () => {
  it("accepts a day with a lunch break", () => {
    expect(
      weekProblem(
        week({
          MONDAY: {
            windows: [
              { startTime: "09:00", endTime: "12:00" },
              { startTime: "13:00", endTime: "18:00" },
            ],
          },
        })
      )
    ).toBeNull()
  })

  it("windows may touch but not overlap", () => {
    const touching = [
      { startTime: "09:00", endTime: "12:00" },
      { startTime: "12:00", endTime: "18:00" },
    ]
    expect(weekProblem(week({ MONDAY: { windows: touching } }))).toBeNull()
    const overlapping = [
      { startTime: "13:00", endTime: "18:00" },
      { startTime: "09:00", endTime: "13:30" },
    ]
    expect(weekProblem(week({ MONDAY: { windows: overlapping } }))).toBe(
      "Segunda-feira: os intervalos não podem se sobrepor"
    )
  })

  it("refuses an empty week, a backwards window, an empty day and too many windows", () => {
    expect(weekProblem(weekFromRows([]).map((d) => ({ ...d, isActive: false })))).toBe(
      "Ative ao menos um dia de atendimento"
    )
    expect(
      weekProblem(week({ TUESDAY: { windows: [{ startTime: "18:00", endTime: "09:00" }] } }))
    ).toBe("Terça-feira: o início deve ser antes do término")
    expect(weekProblem(week({ MONDAY: { windows: [] } }))).toBe(
      "Segunda-feira: adicione um horário"
    )
    const five = ["08", "10", "12", "14", "16"].map((h) => ({
      startTime: `${h}:00`,
      endTime: `${h}:30`,
    }))
    expect(weekProblem(week({ MONDAY: { windows: five } }))).toBe(
      "Segunda-feira: no máximo 4 intervalos por dia"
    )
  })
})
