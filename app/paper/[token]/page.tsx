import { publicationMetadata, PublicationPage } from "../../publication/entry";

export const dynamic = "force-dynamic";
export const metadata = { ...publicationMetadata, title: "The wedding paper | Guestpaper" };

export default async function Reader({ params }: { params: Promise<{ token: string }> }) {
  return <PublicationPage token={(await params).token} screen={false} />;
}
