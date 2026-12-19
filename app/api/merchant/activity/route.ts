import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { UNDO_WINDOW_MS } from "@/lib/stamps";
import { startOfTodayInTz } from "@/lib/time";
import type { ActivityItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Today's handled requests: all of them for the owner, staff see only their own. */
export const GET = handle(async () => {
  const user = await requireShopUser();
  const isOwner = user.role === "SHOP_OWNER";
  const rows = await prisma.stampRequest.findMany({
    where: {
      shopId: user.shopId,
      handledAt: { gte: startOfTodayInTz() },
      status: { in: ["APPROVED", "DECLINED", "REVERSED"] },
      ...(isOwner ? {} : { handledById: user.userId }),
    },
    orderBy: { handledAt: "desc" },
    take: 40,
    include: {
      customer: { select: { name: true, phone: true } },
      offer: { select: { title: true } },
      reward: { select: { rewardTitle: true } },
      handledBy: { select: { name: true } },
      reversedBy: { select: { name: true } },
    },
  });

  const now = Date.now();
  const items: ActivityItem[] = rows.map((r) => {
    // A decline can only be undone while the customer's request could still be accepted.
    const undoable =
      (isOwner || r.handledById === user.userId) &&
      (r.status === "APPROVED" || (r.status === "DECLINED" && r.expiresAt.getTime() > now + 5_000));
    return {
      id: r.id,
      type: r.type,
      status: r.status,
      fromCounter: r.fromCounter,
      method: !r.fromCounter ? null : r.note === "PIN" ? "PIN" : r.note?.startsWith("Phone") ? "PHONE" : null,
      overridden: Boolean(r.fromCounter && r.note?.startsWith("Phone · rules skipped")),
      handledAt: r.handledAt!.toISOString(),
      customer: { name: r.customer.name, phone: r.customer.phone },
      offerTitle: r.offer.title,
      rewardTitle: r.reward?.rewardTitle ?? null,
      billAmount: r.billAmount,
      // Counter markers become labels; an owner's reason for skipping the rules stays as the note.
      note: !r.fromCounter || !r.note || r.note === "Counter entry" || r.note === "PIN" || r.note === "Phone"
        ? r.fromCounter ? null : r.note
        : r.note.replace(/^Phone · rules skipped: /, ""),
      handledBy: r.handledBy?.name ?? null,
      reversedBy: r.reversedBy?.name ?? null,
      undoUntil: undoable ? new Date(r.handledAt!.getTime() + UNDO_WINDOW_MS).toISOString() : null,
      canReverse: isOwner && r.status === "APPROVED",
    };
  });
  return json({ items });
});
