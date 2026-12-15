import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { HttpError, handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { uploadRoot } from "@/lib/uploads";

export const runtime = "nodejs";

const MAX_BYTES = 6 * 1024 * 1024;
const PRESETS = {
  logo: { width: 512, height: 512, fit: "cover" as const, quality: 85 },
  banner: { width: 1600, height: 900, fit: "inside" as const, quality: 78 },
};

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, "Expected a file upload", "VALIDATION");

  const kind = form.get("kind");
  const file = form.get("file");
  if (kind !== "logo" && kind !== "banner") throw new HttpError(400, "Unknown upload type", "VALIDATION");
  if (!(file instanceof File)) throw new HttpError(400, "No file attached", "VALIDATION");
  if (file.size > MAX_BYTES) throw new HttpError(413, "Image must be smaller than 6 MB", "TOO_LARGE");
  if (!/^image\/(png|jpe?g|webp|gif|heic|heif|avif)$/i.test(file.type)) {
    throw new HttpError(415, "Please upload a PNG, JPG or WebP image", "UNSUPPORTED");
  }

  const preset = PRESETS[kind];
  let output: Buffer;
  try {
    output = await sharp(Buffer.from(await file.arrayBuffer()), { failOn: "error" })
      .rotate()
      .resize({ width: preset.width, height: preset.height, fit: preset.fit, withoutEnlargement: true })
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
