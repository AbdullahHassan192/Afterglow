"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "../site-chrome";

// The wedding library and sign-in keep the full site header. A wedding's studio gets a slim bar,
// and the page that starts a rehearsal drops its own "Start a rehearsal" button.
export function StudioSiteHeader() {
  const path = usePathname();
  const variant = path === "/studio/new" ? "demo" : path === "/studio" ? "site" : "studio";
  return <SiteHeader variant={variant} />;
}
