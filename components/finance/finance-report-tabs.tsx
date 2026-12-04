"use client"

import { SubTabs } from "@/components/shell/sub-tabs"

export function FinanceReportTabs({
  active,
  basePath = "/finance/reports",
}: {
  active: "expenses" | "incomes"
  basePath?: string
}) {
  return (
    <SubTabs
      size="sm"
      aria-label="ประเภทรายงาน"
      activeKey={active}
      items={[
        { key: "expenses", label: "ค่าใช้จ่าย", href: basePath },
        { key: "incomes", label: "รายรับ", href: `${basePath}?view=incomes` },
      ]}
    />
  )
}
