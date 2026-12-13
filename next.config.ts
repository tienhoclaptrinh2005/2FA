import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export", // Static site: no server, no API routes, no server storage
  reactStrictMode: true,
};

export default nextConfig;
