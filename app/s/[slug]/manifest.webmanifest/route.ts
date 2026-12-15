import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Per-shop PWA manifest so "Add to Home Screen" opens straight to this shop's card. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const shop = await prisma.shop.findUnique({ where: { slug }, select: { name: true, nameGu: true, themeAccent: true } });
  if (!shop) return new Response("Not found", { status: 404 });

  const manifest = {
    name: shop.name,
    short_name: shop.name.length > 14 ? shop.name.slice(0, 14).trim() : shop.name,
    description: `${shop.nameGu ?? shop.name} — loyalty stamp card`,
    start_url: `/s/${slug}`,
    scope: `/s/${slug}`,
    display: "standalone",
    background_color: "#FAF8F2",
    theme_color: "#FAF8F2",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
