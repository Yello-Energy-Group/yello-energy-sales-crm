import type { NextConfig } from "next";

const hosted = process.env.YELLO_FULL_BUILD_PROFILE === "hosted";
const temporaryTypeConfig = process.env.YELLO_FULL_NEXT_TYPESCRIPT_CONFIG ?? "";
const typeConfig = /^\.sales-next-types-[a-f0-9-]{36}\.json$/.test(temporaryTypeConfig)
  ? temporaryTypeConfig
  : hosted ? "tsconfig.full-hosted.json" : "tsconfig.full-local.json";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: hosted ? ".next-hosted" : ".next",
  typescript: { tsconfigPath: typeConfig },
  env: { NEXT_PUBLIC_YELLO_HOSTED_REVIEW: hosted ? "1" : "0" },
  ...(hosted && {
    generateEtags: false,
    images: { unoptimized: true },
    async headers() {
      return [{
        source: "/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "strict-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      }];
    },
  }),
  experimental: {
    agentUpgrade: false,
    ...(hosted && { proxyClientMaxBodySize: "1mb" }),
  },
};

export default nextConfig;
