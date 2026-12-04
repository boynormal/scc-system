"use client"

import { useTranslations } from "next-intl"
import { NavbarModuleTabs } from "@/components/shell/navbar-module-tabs"
import type { HrSummaryView } from "./summary-views"

export function HrSummaryTabs({ active, views }: { active: HrSummaryView; views: HrSummaryView[] }) {
  const t = useTranslations("nav")
  return (
    <NavbarModuleTabs
      aria-label="บุคลากรและเวลา"
      activeKey={active}
      items={views.map((view) => ({
        key: view,
        href: `/dashboards/hr?view=${view}`,
        label: t(view === "reports" ? "hr_reports" : view === "exceptions" ? "hr_exceptions" : "hr_kpi"),
      }))}
    />
  )
}
