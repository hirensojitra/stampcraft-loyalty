import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, clientIp, handle, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/redis";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  shop: z.string().trim().min(2, "Enter your shop name").max(80),
  city: z.string().trim().max(80).optional().default(""),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))
    .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), "Enter a 10-digit mobile number")
    .optional()
    .default(""),
  /** Bots fill every field; people never see this one. */
  website: z.string().max(200).optional().default(""),
});

/** Enquiry from the landing page. The page still opens WhatsApp afterwards. */
export const POST = handle(async (req: Request) => {
  const ip = clientIp(req);
  if ((await rateLimit(`rl:lead:${ip}`, 5, 3600)) > 5) throw new HttpError(429, "Too many enquiries. Please call or WhatsApp us.", "RATE_LIMITED");
  const body = await parseBody(req, schema);
  if (body.website) return json({ ok: true }, { status: 201 });
  // The same person sending twice in a day updates their enquiry instead of adding another.
  const recent = body.phone
    ? await prisma.lead.findFirst({ where: { phone: body.phone, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } } })
    : null;
  if (recent) {
    await prisma.lead.update({ where: { id: recent.id }, data: { name: body.name, shopName: body.shop, city: body.city || null } });
  } else {
    await prisma.lead.create({ data: { name: body.name, shopName: body.shop, city: body.city || null, phone: body.phone || null } });
  }
  return json({ ok: true }, { status: 201 });
});
