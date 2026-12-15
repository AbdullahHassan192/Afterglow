import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/unifrakturmaguntia/latin-400.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "./globals.css";
import "./site.css";
import "./press.css";
import "./ui/controls.css";
import AnalyticsPreferences from "./analytics/preferences";
import { analyticsConfigured } from "./analytics/events";
import { siteUrl } from "./site-url";

export const metadata = {
  metadataBase: new URL(siteUrl),
  openGraph: { siteName: "Guestpaper", type: "website" },
  title: "Guestpaper | Live wedding gallery and newspaper",
  description: "Guests share photos from their phones. You show them on the projector during the reception, then print them in your own wedding newspaper.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth"><body>{children}{analyticsConfigured && <AnalyticsPreferences />}</body></html>;
}
