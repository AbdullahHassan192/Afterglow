import Link from "next/link";
import { Brand } from "./brand";

// The rehearsal is how people try Guestpaper, so every "Try the demo" button starts one.
export const demoHref = "/studio/new";

const pages = [
  { href: "/#how", label: "How it works" },
  { href: "/examples", label: "Examples" },
  { href: "/pricing", label: "Pricing" },
] as const;

type SitePath = Exclude<(typeof pages)[number]["href"], "/#how"> | "/privacy" | "/help";
export type SiteAction = "try_demo" | "sign_in" | "price" | "examples";

export function SiteHeader({
  active,
  onAction,
  variant = "site",
}: {
  active?: SitePath;
  onAction?: (action: SiteAction) => void;
  // Inside a wedding's studio the marketing links and "Try the demo" step aside.
  // "demo" is the page that starts the demo, so its own button isn't repeated.
  variant?: "site" | "studio" | "demo";
}) {
  const tracked = (action: SiteAction) => (onAction ? () => onAction(action) : undefined);
  if (variant === "studio")
    return (
      <header className="site-header studio-bar">
        <Brand />
        <div className="site-account">
          <Link href="/studio" onClick={tracked("sign_in")}>My weddings</Link>
          <Link href="/help" target="_blank">Help</Link>
        </div>
      </header>
    );
  return (
    <header className="site-header">
      <Brand />
      <nav className="site-nav" aria-label="Explore Guestpaper">
        {pages.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
            onClick={href === "/pricing" ? tracked("price") : href === "/examples" ? tracked("examples") : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="site-account">
        <Link href="/studio" onClick={tracked("sign_in")}>My weddings</Link>
        {variant === "site" && <Link className="btn" href={demoHref} onClick={tracked("try_demo")}>Try the demo</Link>}
      </div>
    </header>
  );
}

export function SiteFooter({ active }: { active?: SitePath }) {
  return (
    <footer className="site-footer">
      <Brand />
      <nav aria-label="Guestpaper information">
        <Link href="/privacy" aria-current={active === "/privacy" ? "page" : undefined}>Privacy</Link>
        <Link href="/help" aria-current={active === "/help" ? "page" : undefined}>Help</Link>
      </nav>
    </footer>
  );
}

export function SitePage({ active, children }: { active: SitePath; children: React.ReactNode }) {
  return (
    <div className="shell site-shell">
      <SiteHeader active={active} />
      <main>{children}</main>
      <SiteFooter active={active} />
    </div>
  );
}
