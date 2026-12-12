import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: {
    "/api/edition": [
      "./node_modules/@fontsource/newsreader/files/*-normal.woff",
      "./node_modules/@fontsource/noto-sans-arabic/files/*-arabic-*-normal.woff",
      "./node_modules/@fontsource/unifrakturmaguntia/files/*-latin-400-normal.woff",
      "./public/weddings/*.webp",
    ],
  },
};
export default config;
