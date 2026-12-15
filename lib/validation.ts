import { z } from "zod";
import { normalizeIndianPhone } from "./phone";
import { WEEK_DAYS } from "./types";

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const phone = normalizeIndianPhone(v);
    if (!phone) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid 10-digit Indian mobile number" });
      return z.NEVER;
    }
    return phone;
  });

export const nameSchema = z.string().trim().min(2, "Name is too short").max(60, "Name is too long");
export const langSchema = z.enum(["en", "gu"]).default("gu");
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(100);

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\//i.test(v), "Links must start with http:// or https://")
  .optional()
  .default("");

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const dayHours = z.object({ open: time, close: time, closed: z.boolean() });

export const openingHoursSchema = z
  .object(Object.fromEntries(WEEK_DAYS.map((d) => [d, dayHours.optional()])) as Record<
    (typeof WEEK_DAYS)[number],
    z.ZodOptional<typeof dayHours>
  >)
  .strict();

export const socialLinksSchema = z.object({
  googleReview: optionalUrl,
  instagram: optionalUrl,
  facebook: optionalUrl,
  youtube: optionalUrl,
  whatsapp: optionalUrl,
});

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #C84B31");

export const mediaUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || v.startsWith("/api/media/") || /^https:\/\//.test(v), "Invalid image URL")
  .nullable()
  .optional();

export const STAMP_ICONS = ["stamp", "star", "heart", "smartphone", "gift", "crown", "shield", "printer", "coffee"] as const;
