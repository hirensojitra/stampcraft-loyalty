import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { HttpError, handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { uploadRoot } from "@/lib/uploads";
import { IMAGE_KINDS, isImageKind } from "@/lib/image-kinds";

export const runtime = "nodejs";

const MAX_BYTES = 6 * 1024 * 1024;

const cropSchema = z.object({
  x: z.number().finite().min(0),
  y: z.number().finite().min(0),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

/**
 * Saves an uploaded image at the exact size for its kind. When the owner cropped it, the
 * crop area (in the photo's pixels, after camera rotation) is cut out first; otherwise
 * the middle of the photo is used.
 */
export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  await assertCanEdit(user.shopId);
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, "Expected a file upload", "VALIDATION");

  const kind = form.get("kind");
  const file = form.get("file");
  if (!isImageKind(kind)) throw new HttpError(400, "Unknown upload type", "VALIDATION");
  if (!(file instanceof File)) throw new HttpError(400, "No file attached", "VALIDATION");
  if (file.size > MAX_BYTES) throw new HttpError(413, "Image must be smaller than 6 MB", "TOO_LARGE");
  if (!/^image\/(png|jpe?g|webp|gif|heic|heif|avif)$/i.test(file.type)) {
    throw new HttpError(415, "Please upload a PNG, JPG or WebP image", "UNSUPPORTED");
  }
  let crop: z.infer<typeof cropSchema> | null = null;
  const rawCrop = form.get("crop");
  if (typeof rawCrop === "string" && rawCrop) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(rawCrop);
    } catch {
      raw = null;
    }
    const parsed = cropSchema.safeParse(raw);
    if (!parsed.success) throw new HttpError(400, "Invalid crop", "VALIDATION");
    crop = parsed.data;
  }

  const preset = IMAGE_KINDS[kind];
  let output: Buffer;
  try {
    // Apply the camera rotation first, so crop coordinates match what the owner saw.
    let image = sharp(await sharp(Buffer.from(await file.arrayBuffer()), { failOn: "error" }).rotate().toBuffer());
    if (crop) {
      const meta = await image.metadata();
      const w = meta.width ?? 0;
      const h = meta.height ?? 0;
      const left = Math.min(Math.max(0, Math.round(crop.x)), Math.max(0, w - 1));
      const top = Math.min(Math.max(0, Math.round(crop.y)), Math.max(0, h - 1));
      const width = Math.max(1, Math.min(Math.round(crop.width), w - left));
      const height = Math.max(1, Math.min(Math.round(crop.height), h - top));
      image = image.extract({ left, top, width, height });
    }
    output = await image
      .resize({ width: preset.width, height: preset.height, fit: "cover", position: "centre" })
      .webp({ quality: preset.quality, effort: 4 })
      .toBuffer();
  } catch {
    throw new HttpError(422, "That image could not be processed", "UNSUPPORTED");
  }

  const dir = path.join(uploadRoot(), user.shopId);
  await mkdir(dir, { recursive: true });
  const filename = `${kind}-${randomUUID()}.webp`;
  await writeFile(path.join(dir, filename), output);

  return json({ url: `/api/media/${user.shopId}/${filename}`, bytes: output.length }, { status: 201 });
});
