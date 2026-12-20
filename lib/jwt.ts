// Edge-safe JWT helpers (used by middleware and route handlers).
import { SignJWT, jwtVerify } from "jose";

/** Shop sign-in (owners and staff). */
export const ADMIN_COOKIE = "sc_session";
/** Platform admin sign-in, kept apart from the shop one so each has its own login page. */
export const SUPER_COOKIE = "sc_admin";
export const CUSTOMER_COOKIE = "sc_customer";
export const ADMIN_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
/**
 * Customers stay signed in for good: the token itself has no end date, and the cookie is
 * renewed (at most once a day) each time they open a shop page. 400 days is the longest a
 * browser keeps a cookie, so only a customer who stays away that long verifies again.
 */
export const CUSTOMER_MAX_AGE = 60 * 60 * 24 * 400;
/** How old a customer cookie gets before a visit renews it. */
export const CUSTOMER_RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

export type Role = "SUPER_ADMIN" | "SHOP_OWNER" | "STAFF";

/** Which login a session belongs to: the shop counter or the platform admin. */
export type Portal = "shop" | "admin";
export const PORTAL_COOKIE: Record<Portal, string> = { shop: ADMIN_COOKIE, admin: SUPER_COOKIE };
export const PORTAL_ROLES: Record<Portal, Role[]> = { shop: ["SHOP_OWNER", "STAFF"], admin: ["SUPER_ADMIN"] };
export const PORTAL_HOME: Record<Portal, string> = { shop: "/admin", admin: "/super-admin" };
export const PORTAL_LOGIN: Record<Portal, string> = { shop: "/login", admin: "/super-admin/login" };
export const portalOfRole = (role: Role): Portal => (role === "SUPER_ADMIN" ? "admin" : "shop");

/** Reads a portal's cookie value and accepts it only if the role belongs to that portal. */
export async function verifyPortalToken(portal: Portal, token: string | undefined | null): Promise<AdminClaims | null> {
  const claims = await verifyAdminToken(token);
  return claims && PORTAL_ROLES[portal].includes(claims.role) ? claims : null;
}

export interface AdminClaims {
  sub: string;
  role: Role;
  shopId: string | null;
  name: string;
  /** When the token was issued, in ms (set when verifying; older tokens fall back to `iat`). */
  issuedAtMs?: number;
}

export interface CustomerClaims {
  phone: string;
  name: string;
  /** When the token was issued, in ms (set when verifying). */
  issuedAtMs?: number;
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
  // iatMs: issue time to the millisecond, so a password reset ends every sign-in made before it.
  return new SignJWT({ kind: "admin", role: claims.role, shopId: claims.shopId, name: claims.name, iatMs: Date.now() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_MAX_AGE}s`)
    .sign(secretKey());
}

export async function signCustomerToken(claims: CustomerClaims): Promise<string> {
  // No expiry claim: the sign-in lasts until the cookie is cleared (see CUSTOMER_MAX_AGE).
  return new SignJWT({ kind: "customer", phone: claims.phone, name: claims.name })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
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
      issuedAtMs:
        typeof payload.iatMs === "number" ? payload.iatMs : typeof payload.iat === "number" ? payload.iat * 1000 : undefined,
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
    return {
      phone: payload.phone,
      name: typeof payload.name === "string" ? payload.name : "",
      issuedAtMs: typeof payload.iat === "number" ? payload.iat * 1000 : undefined,
    };
  } catch {
    return null;
  }
}

export function cookieSecure(): boolean {
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}

/** Cookie settings for the customer sign-in (shared by sign-in and the daily renewal). */
export function customerCookie(value: string) {
  return { name: CUSTOMER_COOKIE, value, httpOnly: true, sameSite: "lax" as const, secure: cookieSecure(), path: "/", maxAge: CUSTOMER_MAX_AGE };
}
