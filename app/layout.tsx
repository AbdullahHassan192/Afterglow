import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/unifrakturmaguntia/latin-400.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "./globals.css";

export const metadata = {
  title: "Guestpaper — Your wedding makes headlines",
  description: "Turn photos and stories from your wedding into a newspaper you can keep.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
