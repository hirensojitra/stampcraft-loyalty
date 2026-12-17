import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { redis } from "./redis";
import { HttpError } from "./http";

export const OTP_TTL_SECONDS = 300;
export const OTP_RESEND_SECONDS = 60;
export const OTP_MAX_PER_HOUR = 5;
export const OTP_MAX_ATTEMPTS = 3;

/** "otp": customer card codes. "pwd": staff-side password reset codes. Separate keys so they never clash. */
export type OtpPurpose = "otp" | "pwd";

const keyset = (ns: OtpPurpose) => ({
  code: (phone: string) => `${ns}:code:${phone}`,
  attempts: (phone: string) => `${ns}:att:${phone}`,
  cooldown: (phone: string) => `${ns}:cd:${phone}`,
  hourly: (phone: string) => `${ns}:hr:${phone}`,
});

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Generates and stores a hashed OTP, enforcing resend cooldown and hourly cap. */
export async function issueOtp(phone: string, purpose: OtpPurpose = "otp"): Promise<string> {
  const keys = keyset(purpose);
  const cooldown = await redis.ttl(keys.cooldown(phone));
  if (cooldown > 0) {
    throw new HttpError(429, `Please wait ${cooldown}s before requesting another code`, "OTP_COOLDOWN", {
      retryAfter: cooldown,
    });
  }

  const sent = await redis.incr(keys.hourly(phone));
  if (sent === 1) await redis.expire(keys.hourly(phone), 3600);
  if (sent > OTP_MAX_PER_HOUR) {
    const ttl = await redis.ttl(keys.hourly(phone));
    throw new HttpError(429, "Too many codes requested. Try again later.", "OTP_LIMIT", { retryAfter: ttl > 0 ? ttl : 3600 });
  }

  const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  await redis
    .multi()
    .set(keys.code(phone), sha256(otp), "EX", OTP_TTL_SECONDS)
    .del(keys.attempts(phone))
    .set(keys.cooldown(phone), "1", "EX", OTP_RESEND_SECONDS)
    .exec();
  return otp;
}

/** Undo an issued OTP when the WhatsApp send fails, so the customer can retry straight away. */
export async function revokeOtp(phone: string, purpose: OtpPurpose = "otp"): Promise<void> {
  const keys = keyset(purpose);
  await redis.multi().del(keys.code(phone)).del(keys.cooldown(phone)).decr(keys.hourly(phone)).exec();
}

export async function verifyOtp(phone: string, otp: string, purpose: OtpPurpose = "otp"): Promise<void> {
  const keys = keyset(purpose);
  const stored = await redis.get(keys.code(phone));
  if (!stored) throw new HttpError(400, "This code has expired. Request a new one.", "OTP_EXPIRED");

  const a = Buffer.from(sha256(otp), "hex");
  const b = Buffer.from(stored, "hex");
  const valid = a.length === b.length && timingSafeEqual(a, b);

  if (!valid) {
    const attempts = await redis.incr(keys.attempts(phone));
    await redis.expire(keys.attempts(phone), OTP_TTL_SECONDS);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await redis.del(keys.code(phone), keys.attempts(phone));
      throw new HttpError(400, "Too many wrong attempts. Request a new code.", "OTP_LOCKED");
    }
    throw new HttpError(400, "That code is not correct.", "OTP_INVALID", {
      attemptsLeft: OTP_MAX_ATTEMPTS - attempts,
    });
  }

  await redis.del(keys.code(phone), keys.attempts(phone));
}
