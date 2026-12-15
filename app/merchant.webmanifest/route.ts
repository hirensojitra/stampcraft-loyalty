// Merchant dashboard PWA manifest. Served outside /admin so the middleware never redirects it,
// and as a route (not app/manifest.ts) so it doesn't override the per-shop customer manifests.
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: "StampCraft Merchant",
    short_name: "StampCraft",
    description: "Approve loyalty stamps and rewards at your counter",
    start_url: "/admin",
    scope: "/",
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
