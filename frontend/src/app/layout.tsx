import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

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
    <html lang="en" className="dark scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-canvas text-on-surface font-body antialiased selection:bg-primary/30 selection:text-on-surface">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
