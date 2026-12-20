import type { NextConfig } from "next";
import { IMAGE_HOSTS } from "./src/lib/image-hosts";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: IMAGE_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
    // Serve image files as they are instead of through Vercel's image
    // optimiser: the Hobby plan's optimisation allowance ran out (HTTP 402),
    // which blanked every photo. Product photos are already pre-sized WebP
    // (max 1200px, ~40 KB), so nothing is lost by skipping it.
    unoptimized: true,
  },
};

export default nextConfig;
