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
  expect(paginateEdition(issue)).toEqual({ cover: issue.opening, briefs: [], pages: [] });
  expect(paginateEdition({ ...issue, opening: null })).toEqual({ cover: null, briefs: [], pages: [] });
});

test("Broadsheet keeps two briefs beside the lead and gives longer stories extra room", () => {
  const stories = Array.from({ length: 11 }, (_, index) => story("Story " + index));
  const short = paginateEdition({ ...issue, stories, opening: null }, true);
  expect(short.cover).toBe(stories[0]);
  expect(short.briefs).toEqual(stories.slice(1, 3));
  expect(short.pages).toEqual([stories.slice(3, 9), stories.slice(9)]);
  const longer = { ...stories[3], caption: "A longer wedding story. ".repeat(12) };
  stories[3] = longer;
  expect(paginateEdition({ ...issue, stories, opening: null }, true).pages).toEqual([stories.slice(3, 7), stories.slice(7)]);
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

test("a saved wedding keeps its own cover and puts every guest story inside", () => {
  const stories = Array.from({length:7},(_,index)=>story("Guest photo "+(index+1)));
  const result=paginateEdition({...issue,mode:"Rehearsal",stories},true,true);
  expect(result.cover).toBe(issue.opening);
  expect(result.briefs).toEqual([]);
  expect(result.pages.flat()).toEqual(stories);
});
