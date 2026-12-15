import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // The README opens the dev server at 127.0.0.1; without this its pages never hydrate.
  allowedDevOrigins: ["127.0.0.1"],
  async redirects() {
    // The old demo page is replaced by the rehearsal, which is how people try Afterglow now.
    return [{ source: "/demo", destination: "/studio/new", permanent: false }];
  },
};
export default config;
