import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page depends on the signed-in user (cookies), so pages render per request; no Cache Components.
  cacheComponents: false,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
