import type { Metadata, Viewport } from "next";
import { Anek_Gujarati, Inter } from "next/font/google";
import "./globals.css";
import "./skins.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const anek = Anek_Gujarati({
  subsets: ["gujarati", "latin"],
  variable: "--font-anek",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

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
    <html lang="en" className={`${inter.variable} ${anek.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
