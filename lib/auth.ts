import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { prisma } from "./db";
import { HttpError } from "./http";
import {
  ADMIN_COOKIE,
  ADMIN_MAX_AGE,
  CUSTOMER_COOKIE,
  CUSTOMER_MAX_AGE,
  cookieSecure,
  verifyAdminToken,
  verifyCustomerToken,
  type CustomerClaims,
  type Role,
} from "./jwt";

export interface SessionUser {
  userId: string;
  role: Role;
  shopId: string | null;
  name: string;
}

export interface ShopSessionUser extends SessionUser {
  shopId: string;
}

export async function getAdminClaims() {
  const store = await cookies();
  return verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
}

/** Verifies the cookie AND re-checks the DB so disabled users/shops lose access immediately. */
export async function requireAdmin(roles: Role[]): Promise<SessionUser> {
  const claims = await getAdminClaims();
  if (!claims) throw new HttpError(401, "Please sign in", "UNAUTHENTICATED");

  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: {
      id: true,
      role: true,
      shopId: true,
      name: true,
      isActive: true,
      sessionsValidAfter: true,
      shop: { select: { isActive: true } },
    },
  });
  if (!user || !user.isActive) throw new HttpError(401, "Account disabled", "UNAUTHENTICATED");
  // Password reset, role change or disable ends every earlier sign-in.
  if (user.sessionsValidAfter && (claims.issuedAtMs ?? 0) < user.sessionsValidAfter.getTime()) {
    throw new HttpError(401, "Please sign in again", "SESSION_ENDED");
  }
  if (!roles.includes(user.role)) throw new HttpError(403, "You do not have access to this", "FORBIDDEN");
  if (user.role !== "SUPER_ADMIN" && (!user.shopId || !user.shop?.isActive)) {
    throw new HttpError(403, "This shop is currently disabled", "SHOP_INACTIVE");
  }
  return { userId: user.id, role: user.role, shopId: user.shopId, name: user.name };
}

export async function requireShopUser(roles: Role[] = ["SHOP_OWNER", "STAFF"]): Promise<ShopSessionUser> {
  const user = await requireAdmin(roles);
  if (!user.shopId) throw new HttpError(403, "No shop linked to this account", "FORBIDDEN");
  return user as ShopSessionUser;
}

export const requireOwner = () => requireShopUser(["SHOP_OWNER"]);
export const requireSuperAdmin = () => requireAdmin(["SUPER_ADMIN"]);

export function setAdminCookie(res: NextResponse, token: string) {
  res.cookies.set({
    name: ADMIN_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: ADMIN_MAX_AGE,
  });
}

export function clearAdminCookie(res: NextResponse) {
  res.cookies.set({ name: ADMIN_COOKIE, value: "", httpOnly: true, sameSite: "lax", secure: cookieSecure(), path: "/", maxAge: 0 });
}

export async function getCustomerSession(): Promise<CustomerClaims | null> {
  const store = await cookies();
  return verifyCustomerToken(store.get(CUSTOMER_COOKIE)?.value);
}

export async function requireCustomer(): Promise<CustomerClaims> {
  const session = await getCustomerSession();
  if (!session) throw new HttpError(401, "Please verify your WhatsApp number", "UNVERIFIED");
  return session;
}

export function setCustomerCookie(res: NextResponse, token: string) {
  res.cookies.set({
    name: CUSTOMER_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: CUSTOMER_MAX_AGE,
  });
}

export function clearCustomerCookie(res: NextResponse) {
  res.cookies.set({ name: CUSTOMER_COOKIE, value: "", httpOnly: true, sameSite: "lax", secure: cookieSecure(), path: "/", maxAge: 0 });
}
