import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/jwt";

// Page-level RBAC. API routes re-check roles (and DB state) in their handlers.
const OWNER_ONLY = ["/admin/offers", "/admin/customers", "/admin/profile", "/admin/staff"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const claims = await verifyAdminToken(req.cookies.get(ADMIN_COOKIE)?.value);

  const toLogin = () => {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  };
  const to = (path: string) => {
    const url = req.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    return NextResponse.redirect(url);
  };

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
