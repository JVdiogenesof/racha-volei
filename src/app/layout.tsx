import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Anton, Geist, Geist_Mono } from "next/font/google";
import { ToastProvider } from "@/components/Toast";
import { TouchActiveFix } from "@/components/TouchActiveFix";
import { THEME_2027_BOOT_SCRIPT } from "@/lib/theme2027";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Títulos grandes do estilo mosaico.
const anton = Anton({
  variable: "--font-anton",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VPA Racha",
  description: "Organização do racha de vôlei: presença, times e avisos do grupo.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/pwa-icon-v3-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa-icon-v3-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon-v3.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VPA Racha",
  },
};

export const viewport: Viewport = {
  themeColor: "#5b4894",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} ${anton.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Visual 2027: liga antes de pintar a tela, para não piscar. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_2027_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <TouchActiveFix />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
