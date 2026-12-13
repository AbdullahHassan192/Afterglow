import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/unifrakturmaguntia/latin-400.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "./globals.css";
import AnalyticsPreferences from "./analytics/preferences";
import { analyticsConfigured } from "./analytics/events";

export const metadata = {
  title: "Guestpaper — Your guests’ photos on the big screen",
  description: "Collect guest photos by QR code, show your favorites on the venue screen and print a wedding newspaper.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}{analyticsConfigured && <AnalyticsPreferences />}</body></html>;
}
