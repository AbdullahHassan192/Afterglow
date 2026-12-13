import Link from "next/link";
import "./studio.css";
import "./tools.css";
import "../guest/invite.css";

export const metadata = { title: "Wedding studio | Guestpaper", robots: { index: false } };

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <main className="shell host">
    <header className="nav flex items-center justify-between">
      <Link href="/" className="logo">Guestpaper</Link>
      <nav className="flex items-center">
        <Link href="/studio">My weddings</Link>
        <Link href="/studio/new" className="btn">Create a wedding</Link>
      </nav>
    </header>
    {children}
  </main>;
}
