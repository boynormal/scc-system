import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { AlertTriangle, FileSpreadsheet } from "lucide-react"
import { auth } from "@/lib/auth"
import { prisma } from "@/shared/db"
import type { UserRole } from "@/lib/permissions"
import { canReadHrAttendance, canReadHrPersonnel } from "@/lib/hr-settings-nav-access"
import { canReadPersonnel, countActivePersonnelByBranch, listAttendanceBranches, listPersonnelJobGroups } from "@/modules/hr"
import { compareBranchTabName } from "@/modules/hr/application/branch-tab-order"
import { listDepartments } from "@/modules/settings"
import { EmptyState } from "@/components/ui/empty-state"
import { GlassCard } from "@/components/glass"
import { todayInZone } from "../../hr/attendance/attendance-format"
import { AttendanceReportView } from "../../hr/reports/attendance-report-view"
import { AttendanceExceptionView } from "../../hr/exceptions/attendance-exception-view"
import { HrKpiView } from "../../hr/kpi/hr-kpi-view"
import { KPI_TABS, type KpiTab } from "../../hr/kpi/kpi-tabs"
import { HrSummaryTabs } from "./summary-tabs"
import { isHrSummaryView, type HrSummaryView } from "./summary-views"

export default async function HrSummaryPage(props: { searchParams: Promise<{ view?: string; tab?: string }> }) {
  const session = await auth()
  if (!session) redirect("/login")
  const roles = session.user.roles as UserRole[]
  const canPeople = canReadHrPersonnel(roles)
  const canAttendance = canReadHrAttendance(roles)
  const views: HrSummaryView[] = [
    ...(canAttendance ? (["reports", "exceptions"] as const) : []),
    ...(canPeople || canAttendance ? (["kpi"] as const) : []),
  ]
  if (views.length === 0) redirect("/")

  const searchParams = await props.searchParams
  const view = isHrSummaryView(searchParams.view) && views.includes(searchParams.view) ? searchParams.view : views[0]!

  return (
    <div className="space-y-3">
      <HrSummaryTabs active={view} views={views} />
      {view === "reports" ? <Reports roles={roles} companyId={session.user.companyId as string} /> : null}
      {view === "exceptions" ? <Exceptions roles={roles} companyId={session.user.companyId as string} /> : null}
      {view === "kpi" ? <Kpi roles={roles} companyId={session.user.companyId as string} tab={searchParams.tab} /> : null}
    </div>
  )
}

async function branchContext(roles: UserRole[], companyId: string) {
  const branches = await listAttendanceBranches(prisma, { companyId, roles })
  const sorted = [...branches].sort((a, b) => compareBranchTabName(a.name, b.name))
  const counts = canReadPersonnel(roles)
    ? await countActivePersonnelByBranch(prisma, { companyId, roles, branchIds: sorted.map((branch) => branch.id) })
    : undefined
  return { sorted, counts, today: todayInZone("Asia/Bangkok") }
}

async function Reports({ roles, companyId }: { roles: UserRole[]; companyId: string }) {
  const [context, departments] = await Promise.all([
    branchContext(roles, companyId),
    listDepartments(prisma, { companyId }),
  ])
  const t = await getTranslations("attendance")
  if (context.sorted.length === 0) {
    return (
      <GlassCard padding="none">
        <EmptyState icon={FileSpreadsheet} title={t("noBranchTitle")} description={t("noBranchDescription")} />
      </GlassCard>
    )
  }
  return (
    <AttendanceReportView
      branches={context.sorted}
      counts={context.counts}
      departments={departments.map((department) => ({ id: department.id, name: department.name }))}
      initialBranchId={context.sorted[0]!.id}
      today={context.today}
    />
  )
}

async function Exceptions({ roles, companyId }: { roles: UserRole[]; companyId: string }) {
  const [context, departments] = await Promise.all([
    branchContext(roles, companyId),
    listDepartments(prisma, { companyId }),
  ])
  const t = await getTranslations("attendance")
  if (context.sorted.length === 0) {
    return (
      <GlassCard padding="none">
        <EmptyState icon={AlertTriangle} title={t("noBranchTitle")} description={t("noBranchDescription")} />
      </GlassCard>
    )
  }
  return (
    <AttendanceExceptionView
      branches={context.sorted}
      counts={context.counts}
      departments={departments.map((department) => ({ id: department.id, name: department.name }))}
      initialBranchId={context.sorted[0]!.id}
      today={context.today}
    />
  )
}

async function Kpi({ roles, companyId, tab }: { roles: UserRole[]; companyId: string; tab?: string }) {
  const canPeople = canReadHrPersonnel(roles)
  const canAttendance = canReadHrAttendance(roles)
  const allowed = KPI_TABS.filter((item) => (item === "attendance" ? canAttendance : canPeople))
  const initialTab: KpiTab = allowed.includes(tab as KpiTab) ? (tab as KpiTab) : allowed[0]!
  const [context, jobGroups] = await Promise.all([
    canAttendance ? branchContext(roles, companyId) : Promise.resolve({ sorted: [], counts: undefined, today: todayInZone("Asia/Bangkok") }),
    canPeople ? listPersonnelJobGroups(prisma, { companyId, roles }).then((result) => result.data) : Promise.resolve([]),
  ])
  return (
    <HrKpiView
      branches={context.sorted}
      counts={context.counts}
      departments={jobGroups.map((group) => ({ id: group.id, name: group.name }))}
      today={context.today}
      tabs={allowed}
      initialTab={initialTab}
      summaryPath="/dashboards/hr"
    />
  )
}
