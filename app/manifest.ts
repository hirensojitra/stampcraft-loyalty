import type { MetadataRoute } from "next";

/** Merchant dashboard PWA (customers get a per-shop manifest under /s/[slug]). */
export default function manifest(): MetadataRoute.Manifest {
  return {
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
}
