import type { NextConfig } from "next";

const printAssets = [
  "./node_modules/@fontsource/newsreader/files/*-normal.woff",
  "./node_modules/@fontsource/noto-sans-arabic/files/*-arabic-*-normal.woff",
  "./node_modules/@fontsource/unifrakturmaguntia/files/*-latin-400-normal.woff",
  "./public/weddings/*.webp",
];

const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: {
    "/api/edition": printAssets,
    "/api/sample/preview": printAssets,
  },
};
export default config;
