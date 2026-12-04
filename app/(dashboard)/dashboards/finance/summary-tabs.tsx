"use client"

import { NavbarModuleTabs } from "@/components/shell/navbar-module-tabs"

export function FinanceSummaryTabs() {
  return (
    <NavbarModuleTabs
      aria-label="การเงินและบัญชี"
      activeKey="reports"
      items={[{ key: "reports", href: "/dashboards/finance", label: "รายงาน" }]}
    />
  )
}
