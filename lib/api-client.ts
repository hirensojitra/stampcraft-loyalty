import type { CropRect, ImageKind } from "./image-kinds";
// Browser-side fetch helper with typed JSON and structured errors.
import { isDictKey, type DictKey } from "./i18n";

export class ApiError extends Error {
  status: number;
  code?: string;
  data: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }

  /** Dictionary key for this error, so the UI can show it in the current language. */
  get dictKey(): DictKey | null {
    const key = `err.${this.code}`;
    return this.code && isDictKey(key) ? key : null;
  }
}

export async function api<T>(url: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
      headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Network error", "NETWORK");
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  if (res.status === 401 && data.code === "SESSION_ENDED" && typeof window !== "undefined") {
    // Password or access changed: clear the old sign-in and go to the login page.
    const admin = window.location.pathname.startsWith("/super-admin");
    await fetch(`/api/auth/logout?portal=${admin ? "admin" : "shop"}`, { method: "POST" }).catch(() => undefined);
    window.location.href = `${admin ? "/super-admin/login" : "/login"}?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof data.error === "string" ? data.error : `Request failed (${res.status})`,
      typeof data.code === "string" ? data.code : undefined,
      data,
    );
  }
  return data as T;
}

export async function uploadImage(file: File, kind: ImageKind, crop?: CropRect | null): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("kind", kind);
  if (crop) form.append("crop", JSON.stringify(crop));
  let res: Response;
  try {
    res = await fetch("/api/merchant/upload", { method: "POST", body: form, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "Network error", "NETWORK");
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string; code?: string };
  if (!res.ok || !data.url) throw new ApiError(res.status, data.error ?? "Upload failed", data.code);
  return data.url;
}

/** "4h 12m", "8m", "45s" — compact durations for cooldowns and expiries. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${s}s`;
}
