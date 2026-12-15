import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { handleRequest } from "@/lib/stamps";

export const runtime = "nodejs";

const schema = z.object({
  action: z.enum(["approve", "decline"]),
  billAmount: z.number().int().min(0).max(10_000_000).nullable().optional(),
  note: z.string().trim().max(200).nullable().optional(),
});

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireShopUser();
  const body = await parseBody(req, schema);
  const result = await handleRequest({
    requestId: id,
    shopId: user.shopId,
    userId: user.userId,
    action: body.action,
    billAmount: body.billAmount ?? null,
    note: body.note ?? null,
  });
  return json(result);
});
