import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    if (process.env.NEXT_PUBLIC_YELLO_LEAD_PILOT !== "1") return [];
    return ["/lead-management", "/rep-leads"].map((source) => ({ source, headers: [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "Referrer-Policy", value: "same-origin" },
    ] }));
  },
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
