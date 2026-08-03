import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["192.168.1.16"],
  experimental: {
    serverActions: {
      // Server Actions cap request bodies at 1MB by default — well under
      // a real phone camera photo (typically 2-8MB), which silently
      // fails the checklist photo upload before uploadTaskPhoto's own
      // error handling ever runs.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
