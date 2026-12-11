import type { NextConfig } from "next";

const imageHosts = [
  "https://www.pathologyoutlines.com",
  "https://pathologyoutlines.com",
  "https://www.ncbi.nlm.nih.gov",
  "https://pmc.ncbi.nlm.nih.gov",
  "https://upload.wikimedia.org",
  "https://www.jpgmonline.com",
  "http://www.jpgmonline.com",
  "https://jpgmonline.com",
  "http://jpgmonline.com",
  "https://pbs.twimg.com",
  "https://media.springernature.com",
  "https://www.brown.edu",
];

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${imageHosts.join(" ")}`,
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  trailingSlash: true,
  serverExternalPackages: ["better-sqlite3", "@node-rs/argon2"],
  webpack: (config, { isServer }) => {
    if (isServer) {
      const externals = Array.isArray(config.externals) ? config.externals : [config.externals].filter(Boolean);
      config.externals = [
        ...externals,
        {
          "better-sqlite3": "commonjs better-sqlite3",
          "@node-rs/argon2": "commonjs @node-rs/argon2",
        },
      ];
    }
    return config;
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
