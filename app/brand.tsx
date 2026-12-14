import Link from "next/link";

function Wordmark() {
  return <><img src="/icon.svg" width={28} height={28} alt="" /><span>Guestpaper</span></>;
}

export function Brand({ className = "" }: { className?: string }) {
  return <Link href="/" className={`brand ${className}`}><Wordmark /></Link>;
}

export function PrintedBrand() {
  return <span className="brand printed-brand"><Wordmark /></span>;
}
