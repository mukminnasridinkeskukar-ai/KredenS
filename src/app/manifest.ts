import type { MetadataRoute } from "next";

/**
 * Manifest PWA — membuat KREDENS dapat dipasang (install) langsung dari
 * peramban pada Android/Chrome/Edge/TV tanpa perlu toko aplikasi.
 * Tampilan "standalone" menyerupai aplikasi native di layar penuh.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KREDENS — Kredensial Tenaga Medis & Kesehatan Kutai Kartanegara",
    short_name: "KREDENS",
    description:
      "Tata Kelola Kredensial Tenaga Medis dan Tenaga Kesehatan Kabupaten Kutai Kartanegara. Satu pintu pengajuan, penilaian, rekomendasi, dan surat penugasan klinis.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#047857",
    lang: "id",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
