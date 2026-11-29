import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export so Amplify Hosting serves plain files (no server runtime, stays Free Tier).
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
