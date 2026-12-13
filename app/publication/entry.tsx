import { loadEdition } from "./server";
import { LiveEdition, PaperNotice } from "./view";
import "./publication.css";

export const publicationMetadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export async function PublicationPage({ token, screen }: { token: string; screen: boolean }) {
  try {
    const edition = await loadEdition(token, true);
    if (edition) return <LiveEdition token={token} initial={edition} screen={screen} />;
    return <PaperNotice screen={screen} />;
  } catch {
    return <PaperNotice unavailable screen={screen} />;
  }
}
