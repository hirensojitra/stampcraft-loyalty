import { z } from "zod";
import { mediaUrl } from "./validation";
import { MAX_SCRATCH_EXPIRY_HOURS, SCRATCH_STYLE_IDS } from "./scratch-styles";

export const prizeSchema = z.object({
  title: z.string().trim().min(1, "Give the prize a name").max(80),
  titleGu: z.string().trim().max(80).nullable().optional(),
  imageUrl: mediaUrl.optional(),
  chance: z.number().min(0.01, "Use at least 0.01%").max(100, "A chance can't be more than 100%"),
  stock: z.number().int().min(0).max(1_000_000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const rulesSchema = z
  .object({
    scratchPerVisit: z.boolean(),
    scratchMilestones: z.array(z.number().int().min(1).max(200)).max(20),
    /** Visit cards per period; 0 means no limit. */
    scratchLimitCount: z.number().int().min(0).max(50),
    scratchLimitPeriod: z.enum(["day", "week"]),
    /** Hours to scratch a new card before it expires. */
    scratchExpiryHours: z.number().int().min(1).max(MAX_SCRATCH_EXPIRY_HOURS),
    scratchStyle: z.enum(SCRATCH_STYLE_IDS),
  })
  .partial();
