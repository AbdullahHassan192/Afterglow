import type { ScreenSettings, StoryText } from "../guest/shared";

export type PublishedStory = StoryText & { id: string; photo: string | null; crop: number };

export type PublishedEdition = ScreenSettings & {
  analytics?: { room_id: string; wedding_id?: string };
  names: string;
  masthead: string;
  date: string;
  venue: string;
  mode: "Demo wedding" | "Rehearsal" | "Wedding Edition";
  editorNote: string;
  availability: import("../guest/shared").GuestAvailability;
  language?: import("../guest/shared").GuestRoom["guest_language"];
  joinToken: string;
  // A live wedding's projector preview that includes sample content.
  samplePreview?: boolean;
  opening: PublishedStory | null;
  stories: PublishedStory[];
};
