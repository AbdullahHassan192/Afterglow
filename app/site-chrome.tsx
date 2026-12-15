import Link from "next/link";
import { Brand } from "./brand";

// A rehearsal is how people try Afterglow: a free 24-hour practice run. Every "Start a rehearsal" button starts one.
export const demoHref = "/studio/new";

const pages = [
  { href: "/#how", label: "How it works" },
  { href: "/examples", label: "Examples" },
  { href: "/pricing", label: "Pricing" },
] as const;

type SitePath = Exclude<(typeof pages)[number]["href"], "/#how"> | "/privacy" | "/help" | "/terms" | "/refunds" | "/contact";
export type SiteAction = "try_demo" | "sign_in" | "price" | "examples";

export function SiteHeader({
  active,
  onAction,
  variant = "site",
}: {
  active?: SitePath;
  onAction?: (action: SiteAction) => void;
  // Inside a wedding's studio the marketing links and "Start a rehearsal" step aside.
  // "demo" is the page that starts a rehearsal, so its own button isn't repeated.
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
      <nav className="site-nav" aria-label="Explore Afterglow">
        {pages.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
            onClick={href === "/pricing" ? tracked("price") : href === "/examples" ? tracked("examples") : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="site-account">
        <Link href="/studio" onClick={tracked("sign_in")}>My weddings</Link>
        {variant === "site" && <Link className="btn" href={demoHref} onClick={tracked("try_demo")}>Start a rehearsal</Link>}
        {/* On phones the links fold into a menu so the header stays one row. */}
        <details className="site-menu">
          <summary>
            <span className="site-menu-label">Menu</span>
          </summary>
          <nav aria-label="Menu">
            {pages.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
                {label}
              </Link>
            ))}
            <Link href="/studio" onClick={tracked("sign_in")}>My weddings</Link>
            <Link href="/help">Help</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({ active }: { active?: SitePath }) {
  const links = [
    ...pages,
    { href: "/studio", label: "My weddings" },
    { href: "/help", label: "Help" },
    { href: "/contact", label: "Contact" },
    { href: "/privacy", label: "Privacy" },
    { href: "/terms", label: "Terms" },
    { href: "/refunds", label: "Refunds" },
  ] as const;
  return (
    <footer className="site-footer">
      <div className="site-footer-brand">
        <Brand />
        <p>Your wedding, as everyone saw it. Guests’ photos on the big screen, then in your own wedding newspaper.</p>
      </div>
      <nav aria-label="Afterglow information">
        {links.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
        <Link href={demoHref}>Start a rehearsal</Link>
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
