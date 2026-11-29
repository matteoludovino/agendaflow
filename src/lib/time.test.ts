import { afterEach, describe, expect, it } from "vitest"
import {
  addDaysTo,
  calendarDateDbRange,
  calendarDateFromDb,
  calendarDateToDb,
  formatInZone,
  timezoneLabel,
  todayIn,
  weekdayOf,
  zonedDateTime,
  zonedDayRange,
  zonedMonthRange,
} from "./time"

const SP = "America/Sao_Paulo"

describe("zonedDateTime", () => {
  it("names the instant a wall-clock time has in the professional's zone", () => {
    expect(zonedDateTime("2026-12-02", "09:00", SP).toISOString()).toBe("2026-12-02T12:00:00.000Z")
    expect(zonedDateTime("2026-12-02", "09:00", "America/Manaus").toISOString()).toBe(
      "2026-12-02T13:00:00.000Z"
    )
    expect(zonedDateTime("2026-12-02", "09:00", "America/Rio_Branco").toISOString()).toBe(
      "2026-12-02T14:00:00.000Z"
    )
  })

  describe("whatever the server's own zone", () => {
    const original = process.env.TZ
    afterEach(() => {
      process.env.TZ = original
    })

    it.each(["UTC", SP, "Asia/Tokyo", "America/Los_Angeles"])("with TZ=%s", (serverZone) => {
      process.env.TZ = serverZone
      expect(zonedDateTime("2026-12-02", "09:00", SP).toISOString()).toBe(
        "2026-12-02T12:00:00.000Z"
      )
      expect(todayIn(SP, new Date("2026-12-01T02:00:00Z"))).toBe("2026-11-30")
      expect(formatInZone(new Date("2026-12-02T12:00:00Z"), "dd/MM HH:mm", SP)).toBe("02/12 09:00")
    })
  })
})

describe("calendar days and months", () => {
  it("a day runs from its midnight to the next, on the professional's clock", () => {
    const { start, end } = zonedDayRange("2026-12-02", SP)
    expect(start.toISOString()).toBe("2026-12-02T03:00:00.000Z")
    expect(end.toISOString()).toBe("2026-12-03T03:00:00.000Z")
  })

  it("23:30 on the last day of a month in São Paulo still belongs to that month", () => {
    const lateOnNov30 = new Date("2026-12-01T02:30:00Z")
    const { start, end } = zonedMonthRange(lateOnNov30, SP)
    expect(start.toISOString()).toBe("2026-11-01T03:00:00.000Z")
    expect(end.toISOString()).toBe("2026-12-01T03:00:00.000Z")
  })

  it("today is the professional's date, not UTC's", () => {
    expect(todayIn(SP, new Date("2026-12-01T02:30:00Z"))).toBe("2026-11-30")
    expect(todayIn("UTC", new Date("2026-12-01T02:30:00Z"))).toBe("2026-12-01")
  })

  it("adds days across months and years", () => {
    expect(addDaysTo("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDaysTo("2028-02-28", 1)).toBe("2028-02-29")
    expect(addDaysTo("2026-03-01", -1)).toBe("2026-02-28")
  })

  it("knows the day of the week of a date", () => {
    expect(weekdayOf("2026-11-29")).toBe("SUNDAY")
    expect(weekdayOf("2026-12-02")).toBe("WEDNESDAY")
  })
})

describe("blocked days", () => {
  it("are stored at noon UTC and read back as the same date", () => {
    const stored = calendarDateToDb("2026-11-30")
    expect(stored.toISOString()).toBe("2026-11-30T12:00:00.000Z")
    expect(calendarDateFromDb(stored)).toBe("2026-11-30")
  })

  it("rows written by the old code (noon of the server's zone) still match their date", () => {
    const range = calendarDateDbRange("2026-11-30")
    for (const old of ["2026-11-30T12:00:00Z", "2026-11-30T15:00:00Z"]) {
      const at = new Date(old)
      expect(at >= range.gte && at < range.lt).toBe(true)
    }
  })
})

it("labels the clock a page shows", () => {
  expect(timezoneLabel(SP)).toBe("horário de Brasília")
  expect(timezoneLabel("America/Porto_Velho")).toBe("horário de Porto Velho")
})
