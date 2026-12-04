import { cookies } from "next/headers"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { APPEARANCE_COOKIE, resolveAppearance } from "@/shared/appearance"
import { ModuleBackdrop } from "@/components/shell/module-backdrop"
import { PendingFade } from "@/components/shell/nav-pending"

export default async function FinanceSummaryLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session) redirect("/login")

  const cookieStore = await cookies()
  const isDark = resolveAppearance(cookieStore.get(APPEARANCE_COOKIE)?.value) === "dark"

  return (
    <ModuleBackdrop isDark={isDark}>
      <PendingFade scope="module" className="min-w-0">
        {children}
      </PendingFade>
    </ModuleBackdrop>
  )
}
