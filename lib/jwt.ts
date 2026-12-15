// Edge-safe JWT helpers (used by middleware and route handlers).
import { SignJWT, jwtVerify } from "jose";

export const ADMIN_COOKIE = "sc_session";
export const CUSTOMER_COOKIE = "sc_customer";
export const ADMIN_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
export const CUSTOMER_MAX_AGE = 60 * 60 * 24 * 365; // 365 days

export type Role = "SUPER_ADMIN" | "SHOP_OWNER" | "STAFF";

export interface AdminClaims {
  sub: string;
  role: Role;
  shopId: string | null;
  name: string;
}

export interface CustomerClaims {
  phone: string;
  name: string;
}

const DEV_FALLBACK_SECRET = "stampcraft-dev-only-secret-do-not-use-in-production-0001";

function secretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be set to at least 32 characters in production");
    }
    return new TextEncoder().encode(DEV_FALLBACK_SECRET);
  }
  return new TextEncoder().encode(secret);
}

export async function signAdminToken(claims: AdminClaims): Promise<string> {
  return new SignJWT({ kind: "admin", role: claims.role, shopId: claims.shopId, name: claims.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_MAX_AGE}s`)
    .sign(secretKey());
}

export async function signCustomerToken(claims: CustomerClaims): Promise<string> {
  return new SignJWT({ kind: "customer", phone: claims.phone, name: claims.name })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${CUSTOMER_MAX_AGE}s`)
    .sign(secretKey());
}

const ROLES: Role[] = ["SUPER_ADMIN", "SHOP_OWNER", "STAFF"];

export async function verifyAdminToken(token: string | undefined | null): Promise<AdminClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (payload.kind !== "admin" || typeof payload.sub !== "string") return null;
    const role = payload.role as Role;
    if (!ROLES.includes(role)) return null;
    return {
      sub: payload.sub,
      role,
      shopId: typeof payload.shopId === "string" ? payload.shopId : null,
      name: typeof payload.name === "string" ? payload.name : "",
    };
  } catch {
    return null;
  }
}

export async function verifyCustomerToken(token: string | undefined | null): Promise<CustomerClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (payload.kind !== "customer" || typeof payload.phone !== "string") return null;
    if (!/^[6-9]\d{9}$/.test(payload.phone)) return null;
    return { phone: payload.phone, name: typeof payload.name === "string" ? payload.name : "" };
  } catch {
    return null;
  }
}

export function cookieSecure(): boolean {
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}
