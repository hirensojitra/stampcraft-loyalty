import { NextResponse, type NextRequest } from "next/server";
import {
  CUSTOMER_COOKIE,
  CUSTOMER_RENEW_AFTER_MS,
  PORTAL_COOKIE,
  PORTAL_HOME,
  PORTAL_LOGIN,
  customerCookie,
  signCustomerToken,
  verifyCustomerToken,
  verifyPortalToken,
  type Portal,
} from "@/lib/jwt";

// Page-level RBAC. API routes re-check roles (and DB state) in their handlers.
// The shop counter (/admin, signs in at /login) and the platform admin (/super-admin, signs in at
// /super-admin/login) use separate cookies, so each only sees its own sign-in.
const OWNER_ONLY = ["/admin/offers", "/admin/customers", "/admin/profile", "/admin/staff"];

/** Keeps a customer signed in: a visit to a shop page renews their cookie (at most once a day). */
async function renewCustomer(req: NextRequest) {
  const res = NextResponse.next();
  const claims = await verifyCustomerToken(req.cookies.get(CUSTOMER_COOKIE)?.value);
  if (claims && Date.now() - (claims.issuedAtMs ?? 0) > CUSTOMER_RENEW_AFTER_MS) {
    res.cookies.set(customerCookie(await signCustomerToken({ phone: claims.phone, name: claims.name })));
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/s/")) return renewCustomer(req);
  const claimsFor = (portal: Portal) => verifyPortalToken(portal, req.cookies.get(PORTAL_COOKIE[portal])?.value);

  // Build redirects from the Host / X-Forwarded-* headers: behind a reverse proxy
  // req.nextUrl carries the server's bind address (e.g. localhost:3120).
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const to = (location: string) => NextResponse.redirect(new URL(location, `${proto}://${host}`));
  const toLogin = (portal: Portal) => to(`${PORTAL_LOGIN[portal]}?next=${encodeURIComponent(pathname)}`);

  if (pathname === PORTAL_LOGIN.admin) {
    return (await claimsFor("admin")) ? to(PORTAL_HOME.admin) : NextResponse.next();
  }

  if (pathname.startsWith("/super-admin")) {
    return (await claimsFor("admin")) ? NextResponse.next() : toLogin("admin");
  }

  if (pathname.startsWith("/admin")) {
    const claims = await claimsFor("shop");
    if (!claims) return toLogin("shop");
    if (claims.role === "STAFF" && OWNER_ONLY.some((p) => pathname.startsWith(p))) return to(PORTAL_HOME.shop);
    return NextResponse.next();
  }

  if (pathname === PORTAL_LOGIN.shop && (await claimsFor("shop"))) {
    return to(PORTAL_HOME.shop);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/super-admin/:path*", "/login", "/s/:path*"],
};
