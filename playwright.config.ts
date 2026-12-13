import { defineConfig } from "@playwright/test";

const analyticsTest = process.env.TEST_ANALYTICS === "1";
const localSupabase = "http://127.0.0.1:3102";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45000,
  use: {
    baseURL: process.env.TEST_URL ?? "http://127.0.0.1:3100",
    channel: process.env.TEST_BROWSER,
  },
  webServer: process.env.TEST_URL ? undefined : {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    env: {
      NEXT_PUBLIC_SUPABASE_URL: analyticsTest ? localSupabase : "https://guestpaper.example.com",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      NEXT_PUBLIC_AUTH_METHOD: process.env.TEST_AUTH ?? "link",
      SUPABASE_SECRET_KEY: analyticsTest ? "fake-service-role" : "",
      NEXT_PUBLIC_GUESTPAPER_ANALYTICS: analyticsTest ? "1" : "0",
      ...(analyticsTest ? {
        POSTHOG_HOST: localSupabase,
        POSTHOG_PROJECT_TOKEN: "phc_test_guestpaper",
        GUESTPAPER_ANALYTICS_ENVIRONMENT: "development",
        GUESTPAPER_ANALYTICS_TRAFFIC: "automated",
        CRON_SECRET: "analytics-test-drain",
      } : {}),
    },
  },
});
