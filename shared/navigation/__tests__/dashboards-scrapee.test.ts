import { describe, expect, it } from "vitest"
import { MODULE_NAV_REGISTRY, type NavLinkNode } from "@/shared/navigation/moduleRegistry"
import { DEPARTMENT_BY_ID } from "@/shared/navigation/departmentRegistry"
import { PRODUCT_LINE_BY_ID } from "@/shared/navigation/productLineRegistry"
import { flattenNavForLauncher } from "@/shared/navigation/flattenNav"
import { isExternalHref } from "@/shared/navigation/isExternalHref"

function findLink(key: string): NavLinkNode | undefined {
  for (const node of MODULE_NAV_REGISTRY) {
    if (node.type !== "section") continue
    const found = node.children.find((c): c is NavLinkNode => c.type === "link" && c.key === key)
    if (found) return found
  }
  return undefined
}

describe("dashboards Scrapee launcher", () => {
  it("registers Scrapee as an external Dashboard launcher tile", () => {
    const scrapee = findLink("dashboards_scrapee")
    expect(scrapee).toBeDefined()
    expect(scrapee?.href).toBe("https://scrapee.scharoenchai.cloud/")
    expect(isExternalHref(scrapee!.href)).toBe(true)
    expect(scrapee?.permission).toEqual({ resource: "dashboards", action: "read" })
    expect(scrapee?.launcher?.departmentId).toBe("dashboards")
    expect(scrapee?.launcher?.isPrimary).toBe(true)

    expect(DEPARTMENT_BY_ID.dashboards?.label).toBe("Dashboard")
    expect(PRODUCT_LINE_BY_ID.dashboards?.departmentIds).toContain("dashboards")
  })

  it("opens HR from one summary button", () => {
    const hr = findLink("dashboards_hr")
    expect(hr?.href).toBe("/dashboards/hr")
    expect(hr?.launcher?.departmentId).toBe("dashboards")
    expect(hr?.anyOfPermissions).toEqual([
      { resource: "hr_personnel", action: "read" },
      { resource: "hr_attendance", action: "read" },
    ])
    expect(findLink("hr_reports")?.href).toBe("/hr/reports")
    expect(findLink("hr_exceptions")?.href).toBe("/hr/exceptions")
    expect(findLink("hr_kpi")?.href).toBe("/hr/kpi")

    const finance = findLink("dashboards_finance")
    expect(finance?.href).toBe("/dashboards/finance")
    expect(finance?.launcher?.departmentId).toBe("dashboards")
    expect(finance?.anyOfPermissions).toEqual([
      { resource: "expenses", action: "read" },
      { resource: "incomes", action: "read" },
    ])

    const tiles = flattenNavForLauncher(MODULE_NAV_REGISTRY).filter((item) => item.departmentId === "dashboards")
    expect(tiles.map((item) => item.moduleId).sort()).toEqual(["dashboards_finance", "dashboards_hr", "dashboards_scrapee"])
  })
})
