import type { NextConfig } from "next";

// Until the public flip on 10/29, every response carries noindex.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The crons read files from paths built at run time, which the bundler cannot see. The daily brief reads Paula's
  // rubric for the promote gate. The weekly sync reads the agents' prompts, the screen verdicts and the committed
  // recordings it falls back to.
  outputFileTracingIncludes: {
    "/api/cron/precompute": ["./evals/digest/rubric.csv"],
    "/api/cron/sync": ["./prompts/team-pipeline-note.v1.md", "./prompts/team-pipeline-actions.v1.md", "./prompts/team-sync-cos.v1.md", "./lib/engine/guard/verdicts.json", "./recordings/sync-growth-show-day.json", "./recordings/sync-cos-show-day.json"],
  },
  // ?open=calendar on the desk serves the prebuilt /office/calendar page, so deep links stay static and cached.
  // It runs before the page check, because "/" is itself a page and would otherwise win.
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "query", key: "open", value: "(?<view>brief|ask|calendar|numbers|compare|engine|coffee|gm|cheers|king|corazon|transfer|funguys|deepend|jingle|landlord|fresh|orbit|omakase)" }],
          destination: "/office/:view",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
