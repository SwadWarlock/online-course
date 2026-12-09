import type { NextConfig } from "next";

// Backend manzili (faqat server tomonida ishlatiladi)
const API_URL = process.env.API_URL ?? "http://localhost:3000";

const isProd = process.env.NODE_ENV === "production";

/**
 * Xavfsizlik sarlavhalari. CSP faqat "skriptga ta'sir qilmaydigan" yo'naltirishlarni o'z ichiga oladi
 * (frame-ancestors, base-uri, form-action, object-src): Next.js ning ichki skriptlarini buzmaydi.
 * (To'liq script-src CSP nonce talab qiladi: alohida ish.)
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Docker uchun: kerakli fayllarni o'zi yig'adigan mustaqil server (node server.js)
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Video pleylist, segment va kalit so'rovlari brauzerdan to'g'ridan-to'g'ri backendga (token havolada)
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      { source: "/video/:path*", destination: `${API_URL}/video/:path*` },
      { source: "/media/:path*", destination: `${API_URL}/media/:path*` },
    ];
  },
};

export default nextConfig;
