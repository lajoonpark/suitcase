import type { NextConfig } from "next";

/**
 * No other site may frame the studio: its visitors would spend their day's music there.
 * Scripts aren't limited: pages are prerendered, so inline ones can't carry a nonce.
 */
const CSP = "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  headers: () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: CSP },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default nextConfig;
