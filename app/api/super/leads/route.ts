import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  const leads = await prisma.lead.findMany({ orderBy: { createdAt: "desc" }, take: 1000 });
  return json({ leads });
});

/** A lead added by hand, e.g. after a phone call. */
export const POST = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(
    req,
    z.object({
      name: z.string().trim().min(2).max(80),
      shopName: z.string().trim().min(2).max(80),
      city: z.string().trim().max(80).optional().default(""),
      phone: z.string().trim().regex(/^([6-9]\d{9})?$/, "Enter a 10-digit mobile number").optional().default(""),
      note: z.string().trim().max(1000).optional().default(""),
    }),
  );
  const lead = await prisma.lead.create({
    data: { name: body.name, shopName: body.shopName, city: body.city || null, phone: body.phone || null, note: body.note || null, source: "manual" },
  });
  await logAction(admin, "lead.create", `Added lead ${lead.shopName}`);
  return json({ id: lead.id }, { status: 201 });
});
