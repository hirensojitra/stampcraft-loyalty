import { z } from "zod";
import { mediaUrl } from "./validation";

export const sectionSchema = z.object({
  name: z.string().trim().min(1, "Give the section a name").max(60),
  nameGu: z.string().trim().max(60).nullable().optional(),
});

export const itemSchema = z.object({
  sectionId: z.string().min(1).max(40),
  name: z.string().trim().min(1, "Give the item a name").max(80),
  nameGu: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(240).nullable().optional(),
  price: z.number().int().min(0).max(1_000_000).nullable().optional(),
  imageUrl: mediaUrl.optional(),
  diet: z.enum(["VEG", "NONVEG", "EGG"]).nullable().optional(),
  isAvailable: z.boolean().optional(),
  redeemable: z.boolean().optional(),
});

export const moveSchema = z.object({ move: z.enum(["up", "down"]) });
