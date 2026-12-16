import { z } from "zod";
import { STAMP_ICONS, mediaUrl } from "./validation";
import { instantAmountInput, waitHoursInput } from "./stamp-rules";

export const rewardInput = z.object({
  id: z.string().max(40).optional(),
  stampsRequired: z.number().int().min(1).max(20),
  rewardTitle: z.string().trim().min(2, "Reward title is too short").max(120),
  rewardNote: z.string().trim().max(200).nullable().optional(),
  imageUrl: mediaUrl,
});

const offerFields = {
  title: z.string().trim().min(2, "Title is too short").max(80),
  titleGu: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  bannerUrl: mediaUrl,
  totalStamps: z.number().int().min(2, "At least 2 stamps").max(20, "At most 20 stamps"),
  stampIcon: z.enum(STAMP_ICONS),
  welcomeStamps: z.number().int().min(0).max(5).optional(),
  waitHours: waitHoursInput.optional(),
  instantAmount: instantAmountInput.optional(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(999),
  rewards: z.array(rewardInput).min(1, "Add at least one reward").max(10),
};

export const createOfferSchema = z.object(offerFields).superRefine((v, ctx) => {
  for (const issue of rewardIssues(v.rewards, v.totalStamps)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["rewards", issue.index, "stampsRequired"], message: issue.message });
  }
  const welcomeIssue = welcomeStampsIssue(v.welcomeStamps ?? 0, v.rewards);
  if (welcomeIssue) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["welcomeStamps"], message: welcomeIssue });
});

/** A head start must stay below the first reward, or new customers would get it for free. */
export function welcomeStampsIssue(welcomeStamps: number, rewards: { stampsRequired: number }[]): string | null {
  if (welcomeStamps <= 0) return null;
  const first = Math.min(...rewards.map((r) => r.stampsRequired));
  return welcomeStamps >= first ? `Welcome stamps must be fewer than the first reward (${first} stamps)` : null;
}
export const updateOfferSchema = z.object(offerFields).partial();

export type RewardInput = z.infer<typeof rewardInput>;

/** Rewards must fit on the card and each milestone needs its own stamp count. */
export function rewardIssues(rewards: RewardInput[], totalStamps: number): { index: number; message: string }[] {
  const issues: { index: number; message: string }[] = [];
  const seen = new Set<number>();
  rewards.forEach((r, index) => {
    if (r.stampsRequired > totalStamps) {
      issues.push({ index, message: `A reward needs ${r.stampsRequired} stamps but the card only has ${totalStamps}` });
    }
    if (seen.has(r.stampsRequired)) {
      issues.push({ index, message: "Two rewards cannot share the same stamp count" });
    }
    seen.add(r.stampsRequired);
  });
  return issues;
}
