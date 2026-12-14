import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  async redirects() {
    // The old demo page is replaced by the rehearsal, which is how people try Guestpaper now.
    return [{ source: "/demo", destination: "/studio/new", permanent: false }];
  },
};
export default config;
