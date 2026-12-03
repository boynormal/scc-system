import { prisma } from "@/shared/db"
import { withAuth } from "@/lib/api-handler"
import type { UserRole } from "@/lib/permissions"
import { forbidUnlessPermission } from "@/lib/require-permission"
import { readPurchaseAttachmentFile } from "@/modules/procurement"
import { contentDispositionAttachment, contentDispositionInline } from "@/modules/storage"

export const runtime = "nodejs"

export const GET = withAuth(async (req, ctx, session) => {
  const denied = forbidUnlessPermission(session.user.roles as UserRole[], "purchase_orders", "read")
  if (denied) return denied
  const { id, attachmentId } = await ctx.params
  const file = await readPurchaseAttachmentFile(prisma, {
    companyId: session.user.companyId as string,
    roles: session.user.roles as UserRole[],
    id,
    attachmentId,
  })
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.bytes.length),
      "Content-Disposition":
        file.contentType.startsWith("image/") && req.nextUrl.searchParams.get("download") !== "1"
          ? contentDispositionInline(file.originalName)
          : contentDispositionAttachment(file.originalName),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
})
