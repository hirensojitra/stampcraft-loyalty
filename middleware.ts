import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/jwt";

// Page-level RBAC. API routes re-check roles (and DB state) in their handlers.
const OWNER_ONLY = ["/admin/offers", "/admin/customers", "/admin/profile", "/admin/staff"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const claims = await verifyAdminToken(req.cookies.get(ADMIN_COOKIE)?.value);

  // Build redirects from the Host / X-Forwarded-* headers: behind a reverse proxy
  // req.nextUrl carries the server's bind address (e.g. localhost:3120).
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const redirect = (location: string) => NextResponse.redirect(new URL(location, `${proto}://${host}`));
  const toLogin = () => redirect(`/login?next=${encodeURIComponent(pathname)}`);
  const to = (path: string) => redirect(path);

  if (pathname.startsWith("/super-admin")) {
    if (!claims) return toLogin();
    if (claims.role !== "SUPER_ADMIN") return to("/admin");
    return NextResponse.next();
  }

  if (pathname.startsWith("/admin")) {
    if (!claims) return toLogin();
    if (claims.role === "SUPER_ADMIN") return to("/super-admin");
    if (claims.role === "STAFF" && OWNER_ONLY.some((p) => pathname.startsWith(p))) return to("/admin");
    return NextResponse.next();
  }

  if (pathname === "/login" && claims) {
    return to(claims.role === "SUPER_ADMIN" ? "/super-admin" : "/admin");
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/super-admin/:path*", "/login"],
};
