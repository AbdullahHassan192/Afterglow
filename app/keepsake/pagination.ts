import type { PublishedEdition, PublishedStory } from "../publication/edition";

export type EditionContent = Omit<PublishedEdition, "screen_layout" | "rotation_paused" | "joinToken" | "availability">;

export const printWidth = 525;
export const insidePhotoWidth = 250;

export function longestWord(text: string) {
  return Math.max(0, ...text.split(/\s+/u).map(word => Array.from(word).length));
}

export function coverPhotoHeight(edition: Pick<EditionContent, "masthead" | "names" | "editorNote">, cover: PublishedStory) {
  if (longestWord(edition.names) >= 28 && cover.caption.length > 180) return 150;
  if (longestWord(edition.masthead) >= 35 || (longestWord(cover.headline) >= 35 && cover.caption.length > 180)) return 186;
  if (cover.headline.length > 58 || cover.caption.length > 180 || edition.editorNote.length > 100) return 233;
  return 355;
}

export function insidePhotoHeight(story: PublishedStory, single: boolean) {
  if (!single) return 245;
  return story.caption.length > 180 || longestWord(story.headline) >= 35 ? 285 : 360;
}

export function paginateEdition(edition: EditionContent, compact = false, preserveCover = false) {
  const [lead, ...rest] = edition.stories;
  const cover = preserveCover ? edition.opening : lead ?? edition.opening;
  const briefs: PublishedStory[] = [];
  if (!preserveCover && compact && cover && edition.editorNote.length <= 120 && cover.caption.length <= 180
    && edition.names.length <= 76 && edition.masthead.length <= 55) {
    for (const story of rest.slice(0, 2)) {
      if (story.caption.length > 155) break;
      briefs.push(story);
    }
  }
  const remaining = preserveCover ? edition.stories : rest.slice(briefs.length);
  const inside = !preserveCover && lead && edition.opening ? [edition.opening, ...remaining] : remaining;
  const pages: PublishedStory[][] = [];
  for (let index = 0; index < inside.length;) {
    const longer = inside.slice(index, index + 6).some(story => story.caption.length > 155 || longestWord(story.headline) > 30);
    const size = compact ? (longer ? 4 : 6) : 2;
    pages.push(inside.slice(index, index + size));
    index += size;
  }
  return { cover, briefs, pages };
}

export function editionFilename(masthead: string) {
  const name = masthead.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  return (name || "Guestpaper") + ".pdf";
}
