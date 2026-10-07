import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { APP_NAME, APP_FULL_NAME } from "@/lib/constants";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KREDENS — Kredensial Tenaga Medis & Kesehatan Kutai Kartanegara",
  description:
    "Tata Kelola Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara. Satu pintu pengajuan, penilaian, rekomendasi, dan surat penugasan klinis.",
  keywords: ["KREDENS", "kredensial", "tenaga kesehatan", "Kutai Kartanegara", "Dinas Kesehatan", "RKK", "SPK"],
  authors: [{ name: "Dinas Kesehatan Kabupaten Kutai Kartanegara" }],
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
  },
};

/* Viewport lintas perangkat:
   - width=device-width + initial-scale=1 : smartphone/tablet Android & iOS
   - viewportFit=cover : dukungan layar ber-notch (safe-area)
   - tanpa maximumScale : pinch-zoom tetap diizinkan (aksesibilitas & TV jarak jauh) */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#047857",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
