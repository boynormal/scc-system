import { describe, expect, it } from "vitest"
import { employmentWindow, workedOnDate } from "@/modules/hr/application/attendance-employment"

describe("employment window", () => {
  it("treats the start day and the exit day as work days", () => {
    const window = employmentWindow({
      startDate: new Date("2026-10-10T01:00:00.000Z"),
      endDate: new Date("2026-10-20T10:00:00.000Z"),
    })
    expect(window).toEqual({ startDate: "2026-10-10", endDate: "2026-10-20" })
    expect(workedOnDate(window, "2026-10-09")).toBe(false)
    expect(workedOnDate(window, "2026-10-10")).toBe(true)
    expect(workedOnDate(window, "2026-10-20")).toBe(true)
    expect(workedOnDate(window, "2026-10-21")).toBe(false)
  })

  it("counts every day when neither date is set", () => {
    const window = employmentWindow({ startDate: null, endDate: null })
    expect(workedOnDate(window, "2020-01-01")).toBe(true)
    expect(workedOnDate(window, "2026-12-31")).toBe(true)
  })

  it("uses the Bangkok date when the stored time crosses midnight", () => {
    const window = employmentWindow({
      startDate: new Date("2026-10-18T17:30:00.000Z"),
      endDate: new Date("2026-11-01T17:30:00.000Z"),
    })
    expect(window).toEqual({ startDate: "2026-10-19", endDate: "2026-11-02" })
    expect(workedOnDate(window, "2026-10-18")).toBe(false)
    expect(workedOnDate(window, "2026-10-19")).toBe(true)
    expect(workedOnDate(window, "2026-11-02")).toBe(true)
    expect(workedOnDate(window, "2026-11-03")).toBe(false)
  })
})
