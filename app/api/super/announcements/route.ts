import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const announcementSchema = z.object({
  title: z.string().trim().min(3, "Write a short title").max(120),
  body: z.string().trim().max(600).nullable().optional(),
  tone: z.enum(["info", "warn"]).default("info"),
  endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const GET = handle(async () => {
  await requireSuperAdmin();
  return json({ announcements: await prisma.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) });
});

export const POST = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, announcementSchema);
  const a = await prisma.announcement.create({
    data: { title: body.title, body: body.body || null, tone: body.tone, endsAt: body.endsAt ? new Date(`${body.endsAt}T23:59:59+05:30`) : null },
  });
  await logAction(admin, "announcement.create", `Posted announcement "${a.title}"`);
  return json({ id: a.id }, { status: 201 });
});
