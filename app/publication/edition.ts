import type { ScreenSettings, StoryText } from "../guest/shared";

export type PublishedStory = StoryText & { id: string; photo: string | null; crop: number };

export type PublishedEdition = ScreenSettings & {
  names: string;
  masthead: string;
  date: string;
  venue: string;
  mode: "Demo wedding" | "Rehearsal" | "Wedding Edition";
  editorNote: string;
  availability: import("../guest/shared").GuestAvailability;
  joinToken: string;
  opening: PublishedStory | null;
  stories: PublishedStory[];
};
