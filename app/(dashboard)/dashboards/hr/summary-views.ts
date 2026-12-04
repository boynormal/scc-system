export const HR_SUMMARY_VIEWS = ["reports", "exceptions", "kpi"] as const
export type HrSummaryView = (typeof HR_SUMMARY_VIEWS)[number]

export function isHrSummaryView(value: string | undefined): value is HrSummaryView {
  return HR_SUMMARY_VIEWS.some((view) => view === value)
}
