import "server-only";
import {printOptions} from "./design";

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { editorRoom, guestDatabase, GuestError } from "../guest/server";
import { imagePath } from "../editions";
import { guestPhotoBucket, isUUID, sampleEdition, samplePublication, type SampleName } from "../guest/shared";
import { describeEdition, editionRecord } from "../publication/server";
import type { PublishedStory } from "../publication/edition";
import { coverPhotoHeight, insidePhotoHeight, insidePhotoWidth, paginateEdition, printWidth } from "./pagination";

type Database = ReturnType<typeof guestDatabase>;
export type PrintStory = Omit<PublishedStory, "photo"> & { image: Buffer | null; imageHeight: number };

async function loadContent(db: Database, credential: string, input: unknown) {
  const missing = new GuestError("This paper isn't available to this account.", 404);
  if (!input || typeof input !== "object") throw missing;
  if ("demo" in input && input.demo === true) {
    const room = await editorRoom(db, credential);
    const record = await editionRecord(db, room.reader_token);
    if (!record) throw missing;
    return describeEdition(record, (_id, photo) => photo);
  }

  if (!("weddingId" in input) || !isUUID(input.weddingId)) throw missing;
  const { data: auth, error: authError } = await db.auth.getUser(credential);
  if (authError || !auth?.user) throw new GuestError("Sign in to preview this paper.", 401);
  const { data: wedding, error } = await db
    .from("weddings")
    .select("partner_one,partner_two,wedding_date,publication,venue,opening_story,editor_note,cover_path,crop,access_level")
    .eq("id", input.weddingId)
    .eq("owner_id", auth.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!wedding) throw missing;

  const room = await db
    .from("guest_rooms")
    .select("reader_token")
    .eq("archived", false)
    .eq("wedding_id", input.weddingId)
    .eq("capacity", wedding.access_level === "paid" ? 200 : 5)
    .maybeSingle();
  if (room.error) throw room.error;
  const record = room.data && (await editionRecord(db, room.data.reader_token));
  const edition = describeEdition(record ?? { sample: null, wedding, stories: [] }, (_id, photo) => photo);
  return { ...edition, mode: wedding.access_level === "paid" ? "Wedding Edition" as const : "Rehearsal" as const };
}

async function readPhoto(db: Database | null, id: string, photo: string) {
  if (photo.startsWith("/weddings/")) return readFile(path.join(process.cwd(), "public", photo));
  if (!db) throw new Error("Missing photo.");
  const { data, error } = await db.storage
    .from(id === "opening" ? "wedding-covers" : guestPhotoBucket)
    .download(photo);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}

async function printPhoto(
  db: Database | null,
  { photo, crop, id }: PublishedStory,
  width: number,
  height: number,
  mono:boolean,
) {
  if (!photo) return null;
  const bytes = await readPhoto(db, id, photo);
  const source = sharp(bytes, { limitInputPixels: 24_000_000 });
  const { width: originalWidth, height: originalHeight } = await source.metadata();
  if (!originalWidth || !originalHeight) throw new Error("Missing photo dimensions.");
  const w = Math.min(originalWidth, Math.max(1, Math.round((originalHeight * width) / height)));
  const h = Math.min(originalHeight, Math.max(1, Math.round((originalWidth * height) / width)));
  return source
    .extract({
      // A portrait photo was positioned vertically in the guest editor. When a narrow
      // frame crops horizontally instead, keep the centre of the original composition.
      left: Math.round((originalWidth - w) * (originalWidth/originalHeight < 984/600 ? .5 : crop/100)),
      top: Math.round(((originalHeight - h) * crop) / 100),
      width: w,
      height: h,
    })
    .resize(width, height, { fit: "fill", withoutEnlargement: true })
    .grayscale(mono)
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}

export async function loadPrintEdition(credential: string, input: unknown) {
  const db = guestDatabase();
  return renderIssue(db, await loadContent(db, credential, input),printOptions(input));
}

export function samplePrintEdition(sample: SampleName) {
  const wedding = sampleEdition(sample);
  const [opening, ...stories] = wedding.stories.map((s) => ({
    id: s.photo,
    photo: imagePath(s.photo),
    crop: s.y,
    headline: s.headline,
    caption: s.caption,
    byline: s.by,
  }));
  return renderIssue(null, {
    names: wedding.couple,
    venue: wedding.city,
    masthead: samplePublication(wedding.city),
    date: wedding.date,
    editorNote: "",
    mode: "Demo wedding",
    stories: [opening, ...stories],
    opening: null,
  });
}

async function renderIssue(
  db: Database | null,
  { opening, stories, ...issue }: import("./pagination").EditionContent,
  options=printOptions(null),
) {
  const byId=new Map(stories.map(story=>[story.id,story]));
  const selected=options.order.flatMap(id=>{const story=byId.get(id);return story?[story]:[]});
  const ordered=[...selected,...stories.filter(story=>!options.order.includes(story.id))];
  const layout = paginateEdition({ ...issue, opening, stories:ordered });

  if(options.solo)layout.pages=layout.pages.flat().map(story=>[story]);
  async function withPhoto(story: PublishedStory, pointsWide: number, imageHeight: number): Promise<PrintStory> {
    const { photo, ...text } = story;
    if(pointsWide===printWidth && options.design==="postcard")imageHeight=Math.min(imageHeight,290);
    if(pointsWide===printWidth && options.design==="night" && story.caption.length<=155 && story.headline.split(/\s+/).every(word=>Array.from(word).length<25)){
      pointsWide=276;
      imageHeight=375;
    } else if(pointsWide===printWidth && options.design==="rose")pointsWide*=.84;
    const width = pointsWide >= 276 ? 1500 : 720;
    const height = Math.round((width * imageHeight) / pointsWide);
    return { ...text, image: await printPhoto(db, story, width, height,options.mono), imageHeight };
  }

  const cover = layout.cover && (await withPhoto(layout.cover, printWidth, coverPhotoHeight(issue, layout.cover)));
  const pages: PrintStory[][] = [];
  // Bound concurrent storage reads and decodes without serializing every spread.
  async function preparePage(page: PublishedStory[]) {
    const single = page.length === 1;
    return Promise.all(
      page.map((story) =>
        withPhoto(story, single ? printWidth : insidePhotoWidth, insidePhotoHeight(story, single)),
      ),
    );
  }
  for (let start = 0; start < layout.pages.length; start += 3) {
    const group = layout.pages.slice(start, start + 3);
    pages.push(...(await Promise.all(group.map(preparePage))));
  }
  return { ...issue, cover, pages,options };
}
