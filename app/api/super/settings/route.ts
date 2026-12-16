import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction, platformSettings } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  return json({ settings: await platformSettings() });
});

const schema = z
  .object({
    graceDays: z.number().int().min(0).max(90),
    renewalNoticeDays: z.number().int().min(0).max(60),
    lockAfterGrace: z.boolean(),
    waCostOtp: z.number().min(0).max(100),
    waCostReward: z.number().min(0).max(100),
  })
  .partial();

export const PATCH = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  await platformSettings();
  const settings = await prisma.platformSettings.update({ where: { id: "default" }, data: body });
  await logAction(admin, "settings.edit", `Changed billing settings: ${Object.keys(body).join(", ")}`);
  return json({ settings });
});
