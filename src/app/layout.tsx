import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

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
  applicationName: "KREDENS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "KREDENS",
  },
  formatDetection: {
    telephone: false,
  },
};

// Viewport lintas perangkat: viewport-fit=cover untuk layar berponi (notch),
// tanpa maximumScale agar pinch-zoom tetap tersedia untuk aksesibilitas.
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
