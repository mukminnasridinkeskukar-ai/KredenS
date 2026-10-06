import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

// Catatan: font tidak lagi diunduh dari Google saat build (next/font/google).
// Pengunduhan font eksternal pada tahap build sering gagal di Vercel
// (rate-limit/blokir jaringan) sehingga Build Failed. Seluruh definisi font
// kini berupa tumpukan font sistem pada globals.css (--font-geist-sans/mono),
// sehingga build selalu berjalan tanpa akses internet ke pihak ketiga.

export const metadata: Metadata = {
  title: "KREDENS — Kredensial Tenaga Medis & Kesehatan Kutai Kartanegara",
  description:
    "Tata Kelola Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara. Satu pintu pengajuan, penilaian, rekomendasi, dan surat penugasan klinis.",
  keywords: ["KREDENS", "kredensial", "tenaga kesehatan", "Kutai Kartanegara", "Dinas Kesehatan", "RKK", "SPK"],
  authors: [{ name: "Dinas Kesehatan Kabupaten Kutai Kartanegara" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
