import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(
    req,
    z.object({ body: z.string().trim().min(1, "Write a note").max(2000), followUpAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() }),
  );
  if (!(await prisma.shop.findUnique({ where: { id }, select: { id: true } }))) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  const note = await prisma.shopNote.create({
    data: {
      shopId: id,
      body: body.body,
      followUpAt: body.followUpAt ? new Date(`${body.followUpAt}T09:00:00+05:30`) : null,
      authorName: admin.name,
    },
  });
  return json({ note }, { status: 201 });
});
