import "server-only";
import path from "node:path";

export function uploadRoot(): string {
  const dir = process.env.UPLOAD_DIR || "./public/uploads";
  return path.resolve(process.cwd(), dir);
}

/** Resolves a relative media path inside the upload root, rejecting traversal. */
export function resolveUploadPath(relative: string): string | null {
  const root = uploadRoot();
  const full = path.resolve(root, relative);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}
