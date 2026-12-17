import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/index.json", "./data/eval_report.json"],
  },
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
