import type { NextConfig } from "next";

// "standalone" hanya untuk pratinjau/self-host di sandbox.
// Di Vercel output standalone tidak diperlukan (Vercel punya Build Output
// API sendiri) dan bisa memicu perilaku aneh — dimatikan saat VERCEL=1.
const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
