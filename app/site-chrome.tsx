import Link from "next/link";
import { Brand } from "./brand";

const pages = [
  { href: "/demo", label: "Demo" },
  { href: "/examples", label: "Sample editions" },
  { href: "/pricing", label: "Pricing" },
] as const;

type SitePath = (typeof pages)[number]["href"] | "/privacy" | "/help";
type Action = "sign_in" | "create_wedding" | "price";

export function SiteHeader({ active, onAction }: { active?: SitePath; onAction?: (action: Action) => void }) {
  return (
    <header className="site-header">
      <Brand />
      <nav className="site-nav" aria-label="Explore Guestpaper">
        {pages.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
            onClick={href === "/pricing" && onAction ? () => onAction("price") : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="site-account">
        <Link href="/studio" onClick={onAction ? () => onAction("sign_in") : undefined}>My weddings</Link>
        <Link className="btn" href="/studio/new" onClick={onAction ? () => onAction("create_wedding") : undefined}>Create a wedding</Link>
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
