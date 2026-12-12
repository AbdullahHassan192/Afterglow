import { expect, test } from "vitest";
import type { PublishedStory } from "../app/publication/edition";
import { editionFilename, paginateEdition, type EditionContent } from "../app/keepsake/pagination";

function story(id: string): PublishedStory {
  return { id, headline: id, caption: "", byline: "", photo: null, crop: 50 };
}

const issue: EditionContent = {
  names: "Rae & James", masthead: "The Brooklyn Wedding Times", date: "10 October 2026",
  venue: "Brooklyn", mode: "Demo wedding", editorNote: "", opening: story("opening"), stories: [],
};

test("an empty edition keeps its opening story on a single cover", () => {
  expect(paginateEdition(issue)).toEqual({ cover: issue.opening, pages: [] });
  expect(paginateEdition({ ...issue, opening: null })).toEqual({ cover: null, pages: [] });
});

test("the latest approval leads and every story appears once in publication order", () => {
  const stories = Array.from({ length: 200 }, (_, index) => story("approved " + index));
  const result = paginateEdition({ ...issue, stories });
  expect(result.cover).toBe(stories[0]);
  expect(result.pages).toHaveLength(100);
  expect(result.pages.every(page => page.length === 2)).toBe(true);
  expect(result.pages.flat()).toEqual([issue.opening, ...stories.slice(1)]);

  const withoutOpening = paginateEdition({ ...issue, stories: stories.slice(0, 2), opening: null });
  expect(withoutOpening.pages).toEqual([[stories[1]]]);
});

test("download names preserve Unicode letters and remove path separators", () => {
  expect(editionFilename("Méher & Ali / لاہور")).toBe("Méher-Ali-لاہور.pdf");
  expect(editionFilename("..?")).toBe("Guestpaper.pdf");
});
