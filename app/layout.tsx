import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/unifrakturmaguntia/latin-400.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "./globals.css";
import "./site.css";
import "./press.css";
import AnalyticsPreferences from "./analytics/preferences";
import { analyticsConfigured } from "./analytics/events";

export const metadata = {
  title: "Guestpaper | Live wedding gallery and newspaper",
  description: "Show guest photos on a live wedding photo wall, customize a print-ready newspaper and download your full photo album.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth"><body>{children}{analyticsConfigured && <AnalyticsPreferences />}</body></html>;
}
