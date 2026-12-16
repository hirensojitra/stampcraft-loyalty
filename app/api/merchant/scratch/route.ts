import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { rulesSchema } from "@/lib/scratch-input";
import { scratchAdminView } from "@/lib/scratch-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  return json(await scratchAdminView(user.shopId));
});

/** How customers get cards. */
export const PATCH = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, rulesSchema);
  await assertCanEdit(user.shopId);
  await prisma.shop.update({
    where: { id: user.shopId },
    data: {
      scratchPerVisit: body.scratchPerVisit,
      scratchMilestones: body.scratchMilestones ? [...new Set(body.scratchMilestones)].sort((a, b) => a - b) : undefined,
      scratchLimitCount: body.scratchLimitCount,
      scratchLimitPeriod: body.scratchLimitPeriod,
      scratchExpiryHours: body.scratchExpiryHours,
      scratchStyle: body.scratchStyle,
    },
  });
  return json(await scratchAdminView(user.shopId));
});
