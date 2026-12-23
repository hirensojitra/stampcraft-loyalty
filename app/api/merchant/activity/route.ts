import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { UNDO_WINDOW_MS } from "@/lib/stamps";
import { settleDueChoices } from "@/lib/visits";
import { startOfTodayInTz } from "@/lib/time";
import type { ActivityItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Today's handled requests: all of them for the owner, staff see only their own. */
export const GET = handle(async () => {
  const user = await requireShopUser();
  const isOwner = user.role === "SHOP_OWNER";
  void settleDueChoices();
  const visits = await prisma.counterVisit.findMany({
    where: { shopId: user.shopId, createdAt: { gte: startOfTodayInTz() }, ...(isOwner ? {} : { handledById: user.userId }) },
    orderBy: { createdAt: "desc" },
    take: 40,
    include: { customer: { select: { name: true, phone: true } } },
  });
  // A stamp the customer chose for a visit is shown on its visit, and undone with it.
  const visitStamps = new Set(visits.map((v) => v.stampRequestId).filter((id): id is string => Boolean(id)));
  const people = await prisma.user.findMany({
    where: { id: { in: [...new Set(visits.flatMap((v) => [v.handledById, v.reversedById]).filter((id): id is string => Boolean(id)))] } },
    select: { id: true, name: true },
  });
  const offerTitles = await prisma.offer.findMany({
    where: { id: { in: [...new Set(visits.map((v) => v.chosenOfferId).filter((id): id is string => Boolean(id)))] } },
    select: { id: true, title: true },
  });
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
  const visitItems: ActivityItem[] = visits.map((v) => ({
    id: v.id,
    type: "STAMP",
    status: v.reversedAt ? "REVERSED" : "APPROVED",
    fromCounter: true,
    method: v.method === "PHONE" ? "PHONE" : "PIN",
    overridden: false,
    handledAt: v.createdAt.toISOString(),
    customer: { name: v.customer.name, phone: v.customer.phone },
    offerTitle: offerTitles.find((o) => o.id === v.chosenOfferId)?.title ?? "",
    rewardTitle: null,
    billAmount: v.billAmount,
    note: null,
    handledBy: people.find((p) => p.id === v.handledById)?.name ?? null,
    reversedBy: people.find((p) => p.id === v.reversedById)?.name ?? null,
    undoUntil:
      !v.reversedAt && (isOwner || v.handledById === user.userId) ? new Date(v.createdAt.getTime() + UNDO_WINDOW_MS).toISOString() : null,
    canReverse: isOwner && !v.reversedAt,
    visit: {
      kind: v.kind === "CHOICE" ? "CHOICE" : "BILL",
      choice: (v.choiceStatus as NonNullable<ActivityItem["visit"]>["choice"]) ?? null,
      until: v.choiceUntil?.toISOString() ?? null,
    },
  }));
  const items: ActivityItem[] = rows.filter((r) => !visitStamps.has(r.id)).map((r) => {
    // A decline can only be undone while the customer's request could still be accepted.
    const undoable =
      (isOwner || r.handledById === user.userId) &&
      (r.status === "APPROVED" || (r.status === "DECLINED" && r.expiresAt.getTime() > now + 5_000));
    return {
      id: r.id,
      type: r.type,
      status: r.status,
      fromCounter: r.fromCounter,
      method: !r.fromCounter ? null : r.note?.startsWith("PIN") ? "PIN" : r.note?.startsWith("Phone") ? "PHONE" : null,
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
  const all = [...items, ...visitItems].sort((a, b) => b.handledAt.localeCompare(a.handledAt)).slice(0, 40);
  return json({ items: all });
});
