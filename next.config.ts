import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  outputFileTracingRoot: process.cwd(),
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**.jabama.com" },
      { protocol: "https", hostname: "**.jajiga.com" },
      { protocol: "https", hostname: "**.shab.ir" },
    ],
  },
};

export default nextConfig;
