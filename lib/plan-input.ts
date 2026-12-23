import { z } from "zod";
import { SKIN_IDS } from "./skins";

export const planSchema = z.object({
  name: z.string().trim().min(2, "Plan name is too short").max(40),
  priceMonthly: z.number().int().min(0).max(1_000_000),
  priceYearly: z.number().int().min(0).max(10_000_000).nullable(),
  allowedSkins: z.array(z.enum(SKIN_IDS)).max(SKIN_IDS.length),
  rewardAlerts: z.boolean(),
  waMonthlyLimit: z.number().int().min(0).max(1_000_000).nullable(),
  maxStaff: z.number().int().min(0).max(1000).nullable(),
  maxOffers: z.number().int().min(1).max(1000).nullable(),
  rewardImages: z.boolean(),
  welcomeStamps: z.boolean(),
  scratchCard: z.boolean().default(true),
  luckyDraw: z.boolean().default(true),
  digitalMenu: z.boolean().default(true),
  standeePro: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
});
