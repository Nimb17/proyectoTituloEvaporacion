import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The desktop preview pane opens the dev server on 127.0.0.1, not localhost.
  allowedDevOrigins: ["127.0.0.1"],
  partialPrefetching: true,
  images: {
    // Sentinel-2 scenes served from the public "sentinel" Storage bucket.
    remotePatterns: [
      new URL("https://cedlmptjkyujsczsfzme.supabase.co/storage/v1/object/public/sentinel/**"),
    ],
  },
  turbopack: {
    // A stray package-lock.json in the user's home folder confuses root detection.
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
