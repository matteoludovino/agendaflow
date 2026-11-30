import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // The end-to-end suite builds into its own folder, so it can run beside `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "utfs.io" },
    ],
  },
}

export default nextConfig
