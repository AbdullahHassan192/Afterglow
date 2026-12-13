import { notFound, redirect } from "next/navigation";
import { guestDatabase } from "../../guest/server";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default async function WeddingLink({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) notFound();
  const { data } = await guestDatabase().rpc("resolve_guest_slug", { p_slug: slug });
  if (!data) notFound();
  redirect("/join/" + data);
}
