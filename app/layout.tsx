import type { Metadata, Viewport } from "next";
import { Anek_Gujarati, Anton, Inter } from "next/font/google";
import "./globals.css";
import "./skins.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const anek = Anek_Gujarati({
  subsets: ["gujarati", "latin"],
  variable: "--font-anek",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});
/** Tall condensed display type for the promo QR standees; fetched only when a standee is drawn. */
const anton = Anton({ subsets: ["latin"], variable: "--font-display", display: "swap", weight: "400", preload: false });

export const metadata: Metadata = {
  title: { default: "StampCraft", template: "%s" },
  description: "Loyalty stamp cards for local shops, verified on WhatsApp.",
  icons: {
    icon: [{ url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" }],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "StampCraft" },
};

export const viewport: Viewport = {
  themeColor: "#FAF8F2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${anek.variable} ${anton.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
