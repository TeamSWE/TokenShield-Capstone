import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  manifest: "/manifest.json",
  title: "Kella | ኬላ — Intelligent AI API Gateway",
  description:
    "Control every token before it costs you. Intent-Verified Semantic Caching, Loop Detection, PII Redaction, and Cost-Anomaly Circuit Breaking.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/images/tokenshield-icon.png", type: "image/png" },
    ],
    apple: "/images/tokenshield-icon.png",
  },
  openGraph: {
    title: "Kella | ኬላ — Intelligent AI API Gateway",
    description: "Control every token before it costs you.",
    images: [
      {
        url: "/images/tokenshield-banner.png",
        width: 1024,
        height: 1024,
        alt: "Kella | ኬላ — Intelligent AI API Gateway",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kella | ኬላ — Intelligent AI API Gateway",
    description: "Control every token before it costs you.",
    images: ["/images/tokenshield-banner.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark scroll-smooth ${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-canvas text-on-surface font-sans antialiased selection:bg-primary/30 selection:text-on-surface">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
