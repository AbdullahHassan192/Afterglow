import { publicationMetadata, PublicationPage } from "../../publication/entry";

export const dynamic = "force-dynamic";
export const metadata = { ...publicationMetadata, title: "Venue screen | Guestpaper" };

// ?samples is the couple's preview from the studio. Sample content shows only if they have turned it on.
export default async function Screen({ params, searchParams }: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PublicationPage token={(await params).token} screen samples={"samples" in (await searchParams)} />;
}
