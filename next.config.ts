import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone hanya untuk preview lokal/sandbox; di Vercel output bawaan
  // dipakai agar build resmi (vercel.json → vercel-build.mjs) berjalan normal.
  output: process.env.VERCEL ? undefined : "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
