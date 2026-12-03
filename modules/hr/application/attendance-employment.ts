import { personnelDateKey } from "./personnel-date-time"

export type EmploymentWindow = {
  startDate: string | null
  endDate: string | null
}

/** วันเริ่มงานและวันที่ออกตามเวลาไทย ใช้แค่วันที่ไม่ตัดตามเวลา */
export function employmentWindow(person: { startDate: Date | null; endDate: Date | null }): EmploymentWindow {
  return {
    startDate: personnelDateKey(person.startDate),
    endDate: personnelDateKey(person.endDate),
  }
}

/** วันเริ่มงานและวันที่ออกนับเป็นวันทำงาน วันก่อนเริ่มและวันหลังออกไม่นับ */
export function workedOnDate(window: EmploymentWindow, date: string): boolean {
  if (window.startDate && date < window.startDate) return false
  if (window.endDate && date > window.endDate) return false
  return true
}
