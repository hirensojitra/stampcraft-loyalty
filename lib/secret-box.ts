import "server-only";
import crypto from "node:crypto";

// AES-256-GCM for secrets stored in the database (e.g. the WhatsApp access token).
// Key: SETTINGS_ENCRYPTION_KEY if set, otherwise derived from JWT_SECRET. Changing
// whichever is in use makes stored secrets unreadable, so they must be entered again.

function key(): Buffer {
  const dedicated = process.env.SETTINGS_ENCRYPTION_KEY;
  if (dedicated && dedicated.length >= 32) return crypto.createHash("sha256").update(dedicated).digest();
  const jwt = process.env.JWT_SECRET;
  if (jwt && jwt.length >= 32) {
    return Buffer.from(crypto.hkdfSync("sha256", jwt, "stampcraft", "settings-encryption-v1", 32));
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set SETTINGS_ENCRYPTION_KEY or JWT_SECRET (at least 32 characters) to store secrets");
  }
  return crypto.createHash("sha256").update("stampcraft-dev-only-settings-key").digest();
}

export function seal(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

/** Returns null when the value cannot be decrypted (wrong key or tampered). */
export function unseal(sealed: string): string | null {
  try {
    const [version, iv, tag, ct] = sealed.split(".");
    if (version !== "v1" || !iv || !tag || !ct) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
