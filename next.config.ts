import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // next dev가 AGENTS.md에 안내 블록을 자동으로 넣지 않게 한다. 규칙 기준은 CLAUDE.md다.
  agentRules: false,
  // ExcelJS가 사용하는 unzipper의 선택 기능인 S3 SDK를 번들에 포함하지 않는다.
  serverExternalPackages: ["unzipper"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
