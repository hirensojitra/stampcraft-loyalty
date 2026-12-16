import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { sameRule, stampRuleInput } from "@/lib/stamp-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Most saved rules a shop can keep. */
const MAX_RULES = 20;

const toRow = (r: { id: string; name: string; waitHours: number; instantAmount: number | null }) => ({
  id: r.id,
  name: r.name,
  waitHours: r.waitHours,
  instantAmount: r.instantAmount,
});

/** The owner's saved stamp rules (ready-made ones are built into the app). */
export const GET = handle(async () => {
  const user = await requireOwner();
  const rules = await prisma.stampRule.findMany({ where: { shopId: user.shopId }, orderBy: { createdAt: "asc" } });
  return json({ rules: rules.map(toRow) });
});

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, stampRuleInput);
  await assertCanEdit(user.shopId);
  const existing = await prisma.stampRule.findMany({ where: { shopId: user.shopId } });
  if (existing.length >= MAX_RULES) throw new HttpError(400, `You can save up to ${MAX_RULES} rules`, "VALIDATION");
  const values = { waitHours: body.waitHours, instantAmount: body.instantAmount ?? null };
  if (existing.some((r) => sameRule(r, values))) {
    throw new HttpError(409, "You already have a rule with these settings", "RULE_EXISTS");
  }
  if (existing.some((r) => r.name.toLowerCase() === body.name.toLowerCase())) {
    throw new HttpError(409, "You already have a rule with this name", "RULE_EXISTS");
  }
  const rule = await prisma.stampRule.create({ data: { shopId: user.shopId, name: body.name, ...values } });
  return json({ rule: toRow(rule) }, { status: 201 });
});
