import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: hasil build berupa folder "out/" yang dapat dipublikasikan
  // langsung ke Cloudflare Pages tanpa adapter tambahan.
  output: "export",
  images: { unoptimized: true },
  devIndicators: false,
};

export default nextConfig;
