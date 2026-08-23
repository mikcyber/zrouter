import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [
      { source: "/v1", destination: "/api/v1" },
      { source: "/v1/:path*", destination: "/api/v1/:path*" },
    ];
  },
  /* config options here */
  reactStrictMode: false,
};

export default nextConfig;
