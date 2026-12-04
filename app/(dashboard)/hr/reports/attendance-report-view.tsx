"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { FileSpreadsheet } from "lucide-react"
import { fetchJson } from "@/lib/client-fetch"
import { ListFrame } from "@/components/shell/list-frame"
import { AppDataTable, AppDataTableBody, AppDataTableHead } from "@/components/shell/app-data-table"
import { SubTabs } from "@/components/shell/sub-tabs"
import { GlassDialog } from "@/components/glass"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { LoadingState } from "@/components/ui/loading-state"
import { Select } from "@/components/ui/select"
import { monthKeyOf } from "@/modules/hr/application/attendance-day-calendar"
import { monthBounds } from "@/modules/hr/application/hr-kpi"
import { formatMinutes, formatTime } from "../attendance/attendance-format"
import { MonthPicker } from "../exceptions/attendance-exception-view"

type LeaveCounts = { PERSONAL: number; SICK: number; ABSENT: number; INTRA_DAY: number }
type DayStatus = "COMPLETE" | "SINGLE_PUNCH" | "NO_SCAN"
type FilterKey = "pending" | "single" | "none"

type DayRow = {
  date: string
  present: number
  manMinutes: number
  confirmedOtMinutes: number
  pendingOtCount: number
  singlePunch: number
  noScan: number
  leave: LeaveCounts
}

type PersonDay = {
  date: string
  status: DayStatus
  manMinutes: number
  lateMinutes: number
  intraMinutes?: number
  otBeforeMinutes: number
  otAfterMinutes: number
  noteReason: string | null
  note?: string | null
  firstIn?: string | null
  lastOut?: string | null
}

type PersonRow = {
  personnelId: string
  displayName: string
  departmentName: string | null
  jobGroupName?: string | null
  presentDays: number
  manMinutes: number
  lateMinutes: number
  lateCount?: number
  fullLeaveHours?: number
  intraMinutes?: number
  otBeforeMinutes: number
  otAfterMinutes: number
  pendingOtCount: number
  singlePunch: number
  noScan: number
  leave: LeaveCounts
  days: PersonDay[]
}

type ReportData = {
  branch?: { timezone: string }
  cards: {
    presentPeople: number
    manMinutes: number
    confirmedOtMinutes: number
    pendingOtCount: number
    leave: LeaveCounts
  }
  days: DayRow[]
  people: PersonRow[]
}

const REASONS = ["PERSONAL", "SICK", "ABSENT", "INTRA_DAY"] as const

function formatHours(minutes: number): string {
  const hours = minutes / 60
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1)
}

function remainPercent(row: PersonRow): string {
  const days = row.days.length
  const capacity = days * 8 * 60
  if (capacity <= 0) return "—"
  const used = (row.fullLeaveHours ?? 0) * 60 + (row.intraMinutes ?? 0) + row.lateMinutes
  return ((Math.max(0, capacity - used) / capacity) * 100).toFixed(1)
}

function personSummaryCsv(rows: PersonRow[], label: string): string[] {
  const total = summarizePeople(rows)
  const remain = total.capacity <= 0 ? "—" : ((Math.max(0, total.capacity - total.used) / total.capacity) * 100).toFixed(1)
  return [
    label,
    "",
    String(total.presentDays),
    formatMinutes(total.manMinutes),
    String(total.fullLeaveHours),
    formatHours(total.intraMinutes),
    String(total.lateCount),
    String(total.lateMinutes),
    remain,
    formatMinutes(total.otBeforeMinutes),
    formatMinutes(total.otAfterMinutes),
    ...REASONS.map(() => ""),
  ]
}

function summarizePeople(rows: PersonRow[]) {
  return rows.reduce(
    (sum, row) => {
      sum.presentDays += row.presentDays
      sum.manMinutes += row.manMinutes
      sum.fullLeaveHours += row.fullLeaveHours ?? 0
      sum.intraMinutes += row.intraMinutes ?? 0
      sum.lateCount += row.lateCount ?? 0
      sum.lateMinutes += row.lateMinutes
      sum.otBeforeMinutes += row.otBeforeMinutes
      sum.otAfterMinutes += row.otAfterMinutes
      sum.capacity += row.days.length * 8 * 60
      sum.used += (row.fullLeaveHours ?? 0) * 60 + (row.intraMinutes ?? 0) + row.lateMinutes
      return sum
    },
    {
      presentDays: 0,
      manMinutes: 0,
      fullLeaveHours: 0,
      intraMinutes: 0,
      lateCount: 0,
      lateMinutes: 0,
      otBeforeMinutes: 0,
      otAfterMinutes: 0,
      capacity: 0,
      used: 0,
    }
  )
}

function summarizeDays(rows: DayRow[]) {
  return rows.reduce(
    (sum, day) => {
      sum.present += day.present
      sum.manMinutes += day.manMinutes
      sum.confirmedOtMinutes += day.confirmedOtMinutes
      sum.pendingOtCount += day.pendingOtCount
      sum.singlePunch += day.singlePunch
      sum.noScan += day.noScan
      for (const reason of REASONS) sum.leave[reason] += day.leave[reason]
      return sum
    },
    {
      present: 0,
      manMinutes: 0,
      confirmedOtMinutes: 0,
      pendingOtCount: 0,
      singlePunch: 0,
      noScan: 0,
      leave: { PERSONAL: 0, SICK: 0, ABSENT: 0, INTRA_DAY: 0 },
    }
  )
}

function leaveText(leave: LeaveCounts, label: (reason: (typeof REASONS)[number]) => string): string {
  const parts = REASONS.filter((reason) => leave[reason] > 0).map((reason) => `${label(reason)} ${leave[reason]}`)
  return parts.join(", ")
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\n")
  const blob = new Blob([`\uFEFF${body}`], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function AttendanceReportView({
  branches,
  counts,
  departments,
  initialBranchId,
  today,
}: {
  branches: { id: string; code: string; name: string }[]
  counts?: Record<string, number>
  departments: { id: string; name: string }[]
  initialBranchId: string
  today: string
}) {
  const t = useTranslations("attendance")
  const [branchId, setBranchId] = useState(initialBranchId)
  const [month, setMonth] = useState(() => monthKeyOf(today))
  const bounds = monthBounds(month, today)
  const from = bounds?.start ?? `${month}-01`
  const to = bounds?.asOf ?? from
  const [departmentId, setDepartmentId] = useState("")
  const [view, setView] = useState<"day" | "person">("day")
  const [filter, setFilter] = useState<FilterKey | null>(null)
  const [report, setReport] = useState<ReportData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [person, setPerson] = useState<PersonRow | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({ branchId, from, to })
    if (departmentId) params.set("departmentId", departmentId)
    try {
      const res = await fetchJson<{ data: ReportData }>(`/api/hr/attendance/reports?${params}`)
      setReport(res.data)
    } catch (err: unknown) {
      setReport(null)
      setError(err instanceof Error ? err.message : t("loading"))
    } finally {
      setLoading(false)
    }
  }, [branchId, departmentId, from, t, to])

  useEffect(() => {
    void load()
  }, [load])

  const reasonLabel = useCallback((reason: (typeof REASONS)[number]) => t(`report.reason.${reason}`), [t])

  const days = useMemo(() => {
    if (!report) return []
    if (filter === "pending") return report.days.filter((day) => day.pendingOtCount > 0)
    if (filter === "single") return report.days.filter((day) => day.singlePunch > 0)
    if (filter === "none") return report.days.filter((day) => day.noScan > 0)
    return report.days
  }, [filter, report])

  const people = useMemo(() => {
    if (!report) return []
    if (filter === "pending") return report.people.filter((row) => row.pendingOtCount > 0)
    if (filter === "single") return report.people.filter((row) => row.singlePunch > 0)
    if (filter === "none") return report.people.filter((row) => row.noScan > 0)
    return report.people
  }, [filter, report])

  function toggleFilter(next: FilterKey) {
    setFilter((current) => (current === next ? null : next))
  }

  function exportTable() {
    if (!report) return
    const reasonHeaders = REASONS.map((reason) => t(`report.reason.${reason}`))
    if (view === "day") {
      downloadCsv(`attendance-${from}-${to}-days.csv`, [
        [t("day.date"), t("report.present"), t("report.manHour"), t("report.confirmedOt"), t("report.pendingOt"), t("report.singlePunch"), t("report.noScan"), ...reasonHeaders],
        ...days.map((day) => [
          day.date,
          String(day.present),
          formatMinutes(day.manMinutes),
          formatMinutes(day.confirmedOtMinutes),
          String(day.pendingOtCount),
          String(day.singlePunch),
          String(day.noScan),
          ...REASONS.map((reason) => String(day.leave[reason])),
        ]),
        (() => {
          const total = summarizeDays(days)
          return [
            t("report.summary"),
            String(total.present),
            formatMinutes(total.manMinutes),
            formatMinutes(total.confirmedOtMinutes),
            String(total.pendingOtCount),
            String(total.singlePunch),
            String(total.noScan),
            ...REASONS.map((reason) => String(total.leave[reason])),
          ]
        })(),
      ])
      return
    }
    downloadCsv(`attendance-${from}-${to}-people.csv`, [
      [t("report.name"), t("report.jobGroup"), t("report.presentDays"), t("report.manHour"), t("report.fullLeaveHours"), t("report.intraLeaveHours"), t("report.lateCount"), t("report.lateMinutes"), t("report.remainPct"), t("report.otBefore"), t("report.otAfter"), ...reasonHeaders],
      ...people.map((row) => [
        row.displayName,
        row.jobGroupName ?? "",
        String(row.presentDays),
        formatMinutes(row.manMinutes),
        String(row.fullLeaveHours ?? 0),
        formatHours(row.intraMinutes ?? 0),
        String(row.lateCount ?? 0),
        String(row.lateMinutes),
        remainPercent(row),
        formatMinutes(row.otBeforeMinutes),
        formatMinutes(row.otAfterMinutes),
        ...REASONS.map((reason) => String(row.leave[reason])),
      ]),
      personSummaryCsv(people, t("report.summary")),
    ])
  }

  const singleTotal = report?.days.reduce((sum, day) => sum + day.singlePunch, 0) ?? 0
  const noScanTotal = report?.days.reduce((sum, day) => sum + day.noScan, 0) ?? 0
  const pending = report?.cards.pendingOtCount ?? 0

  return (
    <>
      <div className="space-y-3">
      {branches.length > 1 && (
        <SubTabs
          aria-label={t("branch")}
          activeKey={branchId}
          onChange={setBranchId}
          items={branches.map((branch) => ({
            key: branch.id,
            label: branch.name,
            ...(counts ? { count: counts[branch.id] ?? 0 } : {}),
          }))}
        />
      )}
      <ListFrame
        title={t("report.title")}
        description={t("report.description")}
        filterOverflow
        actions={
          <Button size="sm" variant="outline" disabled={!report || loading} onClick={exportTable}>
            {t("report.export")}
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-sm font-medium text-foreground">{t("exceptions.month")}</span>
            <MonthPicker month={month} today={today} onChange={setMonth} />
            <span className="text-sm font-medium text-foreground">{t("report.department")}</span>
            <Select
              aria-label={t("report.department")}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-52"
              placeholder={t("report.allDepartments")}
              options={departments.map((department) => ({ value: department.id, label: department.name }))}
            />
          </div>
        }
      >
        {loading ? (
          <LoadingState title={t("loading")} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void load()} />
        ) : !report ? (
          <EmptyState icon={FileSpreadsheet} title={t("report.emptyTitle")} description={t("report.emptyDescription")} />
        ) : (
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <SummaryCard label={t("report.presentPeople")} value={String(report.cards.presentPeople)} />
              <SummaryCard label={t("report.manHour")} value={formatMinutes(report.cards.manMinutes)} />
              <SummaryCard label={t("report.confirmedOt")} value={formatMinutes(report.cards.confirmedOtMinutes)} />
              <button type="button" onClick={() => toggleFilter("pending")} className="rounded-lg border border-border bg-background p-3 text-left">
                <div className={`font-mono text-2xl font-semibold tabular-nums ${pending > 0 ? "text-red-600" : "text-foreground"}`}>
                  {pending}
                </div>
                <div className="mt-1 text-sm text-foreground">{t("report.pendingOt")}</div>
              </button>
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="text-sm font-medium text-foreground">{t("report.leave")}</div>
                <ul className="mt-1 space-y-0.5 text-sm text-foreground">
                  {REASONS.map((reason) => (
                    <li key={reason} className="flex justify-between gap-3">
                      <span>{t(`report.reason.${reason}`)}</span>
                      <span className="font-mono tabular-nums">{report.cards.leave[reason]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
              <FilterChip active={filter === "pending"} onClick={() => toggleFilter("pending")}>
                {t("report.pendingOt")} {pending}
              </FilterChip>
              <FilterChip active={filter === "single"} onClick={() => toggleFilter("single")}>
                {t("report.singlePunch")} {singleTotal}
              </FilterChip>
              <FilterChip active={filter === "none"} onClick={() => toggleFilter("none")}>
                {t("report.noScan")} {noScanTotal}
              </FilterChip>
              <span className="mx-1 text-foreground">·</span>
              <Button size="sm" variant={view === "day" ? "primary" : "outline"} onClick={() => setView("day")}>
                {t("report.byDay")}
              </Button>
              <Button size="sm" variant={view === "person" ? "primary" : "outline"} onClick={() => setView("person")}>
                {t("report.byPerson")}
              </Button>
            </div>

            {view === "day" ? (
              <div className="overflow-x-auto rounded-lg border border-border">
                <AppDataTable>
                  <AppDataTableHead sticky={false}>
                    <tr>
                      <th>{t("day.date")}</th>
                      <th className="text-right">{t("report.present")}</th>
                      <th className="text-right">{t("report.manHour")}</th>
                      <th className="text-right">{t("report.confirmedOt")}</th>
                      <th className="text-right">{t("report.pendingOt")}</th>
                      <th>{t("report.leave")}</th>
                    </tr>
                  </AppDataTableHead>
                  <AppDataTableBody>
                    {days.map((day) => (
                      <tr key={day.date}>
                        <td className="px-4 py-2">
                          <Link className="font-medium text-foreground underline-offset-2 hover:underline" href={`/hr/attendance?${new URLSearchParams({ branchId, tab: "day", date: day.date })}`}>
                            {day.date}
                          </Link>
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{day.present}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(day.manMinutes)}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(day.confirmedOtMinutes)}</td>
                        <td className={`px-4 py-2 text-right font-mono tabular-nums ${day.pendingOtCount > 0 ? "text-red-600" : ""}`}>{day.pendingOtCount}</td>
                        <td className="px-4 py-2">{leaveText(day.leave, reasonLabel) || "—"}</td>
                      </tr>
                    ))}
                    <DaySummaryRow rows={days} label={t("report.summary")} reasonLabel={reasonLabel} />
                  </AppDataTableBody>
                </AppDataTable>
              </div>
            ) : people.length === 0 ? (
              <EmptyState icon={FileSpreadsheet} title={t("report.emptyTitle")} description={t("report.emptyDescription")} />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <AppDataTable>
                  <AppDataTableHead sticky={false}>
                    <tr>
                      <th>{t("report.name")}</th>
                      <th>{t("report.jobGroup")}</th>
                      <th className="text-right">{t("report.presentDays")}</th>
                      <th className="text-right">{t("report.manHour")}</th>
                      <th className="text-right">{t("report.fullLeaveHours")}</th>
                      <th className="text-right">{t("report.intraLeaveHours")}</th>
                      <th className="text-right">{t("report.lateCount")}</th>
                      <th className="text-right">{t("report.lateMinutes")}</th>
                      <th className="text-right">{t("report.remainPct")}</th>
                      <th className="text-right">{t("report.otBefore")}</th>
                      <th className="text-right">{t("report.otAfter")}</th>
                    </tr>
                  </AppDataTableHead>
                  <AppDataTableBody>
                    {people.map((row) => (
                      <tr key={row.personnelId}>
                        <td className="px-4 py-2">
                          <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setPerson(row)}>
                            {row.displayName}
                          </button>
                        </td>
                        <td className="px-4 py-2">{row.jobGroupName ?? "—"}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{row.presentDays}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(row.manMinutes)}</td>
                        <td className={`px-4 py-2 text-right font-mono tabular-nums ${(row.fullLeaveHours ?? 0) > 0 ? "text-red-600" : ""}`}>{row.fullLeaveHours || "—"}</td>
                        <td className={`px-4 py-2 text-right font-mono tabular-nums ${(row.intraMinutes ?? 0) > 0 ? "text-red-600" : ""}`}>{(row.intraMinutes ?? 0) > 0 ? formatHours(row.intraMinutes ?? 0) : "—"}</td>
                        <td className={`px-4 py-2 text-right font-mono tabular-nums ${(row.lateCount ?? 0) > 0 ? "text-red-600" : ""}`}>{(row.lateCount ?? 0) > 0 ? row.lateCount : "—"}</td>
                        <td className={`px-4 py-2 text-right font-mono tabular-nums ${row.lateMinutes > 0 ? "text-red-600" : ""}`}>{row.lateMinutes || "—"}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{remainPercent(row)}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(row.otBeforeMinutes)}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(row.otAfterMinutes)}</td>
                      </tr>
                    ))}
                    <PersonSummaryRow rows={people} label={t("report.summary")} />
                  </AppDataTableBody>
                </AppDataTable>
              </div>
            )}
          </div>
        )}
      </ListFrame>
      </div>

      <GlassDialog open={person != null} onOpenChange={(open) => !open && setPerson(null)} title={person ? t("report.personDays", { name: person.displayName }) : ""} solid>
        {person && (
          <div className="overflow-x-auto rounded-lg border border-border">
            <AppDataTable>
              <AppDataTableHead sticky={false}>
                <tr>
                  <th>{t("day.date")}</th>
                  <th>{t("day.in")}</th>
                  <th>{t("day.out")}</th>
                  <th>{t("day.status")}</th>
                  <th className="text-right">{t("report.lateMinutes")}</th>
                  <th className="text-right">{t("report.intraLeaveHours")}</th>
                  <th className="text-right">{t("report.manHour")}</th>
                  <th className="text-right">{t("report.otBefore")}</th>
                  <th className="text-right">{t("report.otAfter")}</th>
                  <th>{t("report.leave")}</th>
                  <th>{t("day.note")}</th>
                </tr>
              </AppDataTableHead>
              <AppDataTableBody>
                {person.days.map((day) => (
                  <tr key={day.date}>
                    <td className="px-4 py-2">{day.date}</td>
                    <td className="px-4 py-2 font-mono tabular-nums">{day.firstIn ? formatTime(day.firstIn, report?.branch?.timezone || "Asia/Bangkok", "th") : "—"}</td>
                    <td className="px-4 py-2 font-mono tabular-nums">{day.lastOut ? formatTime(day.lastOut, report?.branch?.timezone || "Asia/Bangkok", "th") : "—"}</td>
                    <td className="px-4 py-2">{t(`status.${day.status}`)}</td>
                    <td className={`px-4 py-2 text-right font-mono tabular-nums ${day.lateMinutes > 0 ? "text-red-600" : ""}`}>{day.lateMinutes || "—"}</td>
                    <td className={`px-4 py-2 text-right font-mono tabular-nums ${(day.intraMinutes ?? 0) > 0 ? "text-red-600" : ""}`}>{(day.intraMinutes ?? 0) > 0 ? formatHours(day.intraMinutes ?? 0) : "—"}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(day.manMinutes)}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(day.otBeforeMinutes)}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(day.otAfterMinutes)}</td>
                    <td className="px-4 py-2">{day.noteReason ? t(`report.reason.${day.noteReason as (typeof REASONS)[number]}`) : "—"}</td>
                    <td className="px-4 py-2">{day.note || "—"}</td>
                  </tr>
                ))}
              </AppDataTableBody>
            </AppDataTable>
          </div>
        )}
      </GlassDialog>
    </>
  )
}

function DaySummaryRow({
  rows,
  label,
  reasonLabel,
}: {
  rows: DayRow[]
  label: string
  reasonLabel: (reason: (typeof REASONS)[number]) => string
}) {
  const total = summarizeDays(rows)
  return (
    <tr data-tone="plain" className="bg-slate-100 font-semibold dark:bg-slate-800">
      <td className="px-4 py-2 text-foreground">{label}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{total.present}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(total.manMinutes)}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(total.confirmedOtMinutes)}</td>
      <td className={`px-4 py-2 text-right font-mono tabular-nums ${total.pendingOtCount > 0 ? "text-red-600" : ""}`}>{total.pendingOtCount}</td>
      <td className="px-4 py-2">{leaveText(total.leave, reasonLabel) || "—"}</td>
    </tr>
  )
}

function PersonSummaryRow({ rows, label }: { rows: PersonRow[]; label: string }) {
  const total = summarizePeople(rows)
  const remain = total.capacity <= 0 ? "—" : ((Math.max(0, total.capacity - total.used) / total.capacity) * 100).toFixed(1)
  return (
    <tr data-tone="plain" className="bg-slate-100 font-semibold dark:bg-slate-800">
      <td className="px-4 py-2 text-foreground">{label}</td>
      <td className="px-4 py-2">—</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{total.presentDays}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(total.manMinutes)}</td>
      <td className={`px-4 py-2 text-right font-mono tabular-nums ${total.fullLeaveHours > 0 ? "text-red-600" : ""}`}>{total.fullLeaveHours || "—"}</td>
      <td className={`px-4 py-2 text-right font-mono tabular-nums ${total.intraMinutes > 0 ? "text-red-600" : ""}`}>{total.intraMinutes > 0 ? formatHours(total.intraMinutes) : "—"}</td>
      <td className={`px-4 py-2 text-right font-mono tabular-nums ${total.lateCount > 0 ? "text-red-600" : ""}`}>{total.lateCount || "—"}</td>
      <td className={`px-4 py-2 text-right font-mono tabular-nums ${total.lateMinutes > 0 ? "text-red-600" : ""}`}>{total.lateMinutes || "—"}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{remain}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(total.otBeforeMinutes)}</td>
      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(total.otAfterMinutes)}</td>
    </tr>
  )
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">{value}</div>
      <div className="mt-1 text-sm text-foreground">{label}</div>
    </div>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-foreground ${active ? "border-foreground bg-background font-medium" : "border-border bg-background"}`}
    >
      {children}
    </button>
  )
}
