import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45000,
  use: {
    baseURL: process.env.TEST_URL ?? "http://127.0.0.1:3100",
    channel: process.env.TEST_BROWSER,
  },
  webServer: process.env.TEST_URL ? undefined : {
    command: "npm run dev -- --port 3100",
    url: "http://127.0.0.1:3100",
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://guestpaper.example.com",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      NEXT_PUBLIC_AUTH_METHOD: process.env.TEST_AUTH ?? "link",
      SUPABASE_SECRET_KEY: "",
    },
  },
});
