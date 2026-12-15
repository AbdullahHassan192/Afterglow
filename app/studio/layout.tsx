import { StudioSiteHeader } from "./studio-site-header";
import "./studio.css";
import "./tools.css";
import "../guest/invite.css";

export const metadata = { title: "Wedding studio | Guestpaper", robots: { index: false } };

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <main className="shell host">
    <StudioSiteHeader />
    {children}
  </main>;
}
