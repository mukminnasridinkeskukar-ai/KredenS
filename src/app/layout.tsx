import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui";
import { SWRegister } from "@/components/SWRegister";
import { AuthProvider } from "@/lib/auth";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

export const metadata: Metadata = {
  title: {
    default: "KREDENS Kukar — Kredensial Tenaga Medis dan Tenaga Kesehatan",
    template: "%s | KREDENS Kukar",
  },
  description:
    "Platform kredensial dan rekredensial tenaga medis serta tenaga kesehatan Kabupaten Kutai Kartanegara — Dinas Kesehatan Kutai Kartanegara.",
  manifest: "/manifest.webmanifest",
  applicationName: "KREDENS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KREDENS",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  ...(APP_URL ? { metadataBase: new URL(APP_URL) } : {}),
};

export const viewport: Viewport = {
  themeColor: "#0B3B5C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        {/* AuthProvider WAJIB terpasang di root: seluruh shell dashboard,
            profil, dan laporan bergantung pada useAuth(). */}
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
        <SWRegister />
      </body>
    </html>
  );
}
