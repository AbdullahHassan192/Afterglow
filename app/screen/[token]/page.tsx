import { publicationMetadata, PublicationPage } from "../../publication/entry";

export const dynamic = "force-dynamic";
export const metadata = { ...publicationMetadata, title: "Venue screen | Guestpaper" };

export default async function Screen({ params }: { params: Promise<{ token: string }> }) {
  return <PublicationPage token={(await params).token} screen />;
}
