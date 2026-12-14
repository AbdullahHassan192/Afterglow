import "server-only";
import {voteResults,type VoteRow} from "../vote-results";
import type {GuestRoom} from "../guest/shared";
import { printOptions, printText, sampleGame } from "./design";

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { editorRoom, guestDatabase, GuestError } from "../guest/server";
import { imagePath } from "../editions";
import { guestPhotoBucket, isUUID, sampleEdition, samplePhotoUrl, samplePublication, storyTextLimits, type SampleName } from "../guest/shared";
import { describeEdition, editionRecord } from "../publication/server";
import type { PublishedStory } from "../publication/edition";
import { coverPhotoHeight, insidePhotoHeight, insidePhotoWidth, paginateEdition, printWidth, type EditionContent } from "./pagination";

type Database = ReturnType<typeof guestDatabase>;
export type PrintStory = Omit<PublishedStory, "photo"> & { image: Buffer | null; imageHeight: number };
type PrintMessage = { caption: string; byline: string };
type PrintContent = EditionContent & { messages: PrintMessage[]; resultRows?:VoteRow[]; partners: readonly [string, string] };

// A live wedding never prints sample content. A rehearsal prints it while it is showing.
async function approvedMessages(db: Database, room: string, samples: boolean) {
  let query = db.from("guest_stories").select("caption,byline")
    .eq("room_id", room).eq("status", "approved").is("photo_path", null);
  if (!samples) query = query.eq("sample", false);
  const { data, error } = await query.order("created_at").returns<PrintMessage[]>();
  if (error) throw error;
  return data;
}

function samplePartners(sample: SampleName): [string, string] {
  const [first, second] = sampleEdition(sample).couple.split(" & ");
  return [first, second];
}

async function loadContent(db: Database, credential: string, input: unknown): Promise<PrintContent> {
  const missing = new GuestError("This paper isn't available to this account.", 404);
  if (!input || typeof input !== "object") throw missing;
  if ("demo" in input && input.demo === true) {
    const room = await editorRoom(db, credential);
    const samples = room.capacity !== 200 && room.show_samples !== false;
    const [record, messages] = await Promise.all([editionRecord(db, room.reader_token), approvedMessages(db, room.id, samples)]);
    if (!record) throw missing;
    const partners = record.sample ? samplePartners(record.sample)
      : [record.wedding!.partner_one, record.wedding!.partner_two] as const;
    return { ...describeEdition(record, printPath), partners, messages,resultRows:voteResults(room,partners,samples) };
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
    .select("id,reader_token,questions,tallies,sample_tallies,show_samples")
    .eq("archived", false)
    .eq("wedding_id", input.weddingId)
    .eq("capacity", wedding.access_level === "paid" ? 200 : 5)
    .maybeSingle<Pick<GuestRoom,"id"|"reader_token"|"questions"|"tallies"|"sample_tallies"|"show_samples">>();
  if (room.error) throw room.error;
  const samples = wedding.access_level !== "paid" && room.data?.show_samples !== false;
  const [record, messages] = room.data ? await Promise.all([
    editionRecord(db, room.data.reader_token), approvedMessages(db, room.data.id, samples),
  ]) : [null, []];
  const edition = describeEdition(record ?? { sample: null, wedding, stories: [] }, printPath);
  const partners=[wedding.partner_one,wedding.partner_two] as const;
  return { ...edition, messages, partners,resultRows:room.data?voteResults(room.data,partners,samples):undefined, mode: wedding.access_level === "paid" ? "Wedding Edition" : "Rehearsal" };
}

const printPath = (_id: string, photo: string) => samplePhotoUrl(photo) ?? photo;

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

export function samplePrintEdition(sample: SampleName, input?: unknown) {
  const wedding = sampleEdition(sample);
  const draft = (input ?? {}) as Record<string, unknown>;
  const selected = draft.samplePhoto as { id?: unknown; caption?: unknown } | undefined;
  const photos = wedding.stories.map((s) => ({
    id: s.photo,
    photo: imagePath(s.photo),
    crop: s.y,
    headline: s.headline,
    caption: selected?.id === s.photo ? printText(selected.caption, storyTextLimits.caption) : s.caption,
    byline: s.by,
  }));
  const opts = printOptions(input ?? { game: sampleGame }, photos.map(story => story.id));
  const sampleMessage = printText(draft.sampleMessage, storyTextLimits.caption);
  const briefCopy = [
    ["The table that kept growing", "Every time someone pulled up a chair, another story started. By dessert, the table had doubled in size.", "Noor"],
    ["A speech worth the wait", "The shortest toast got the biggest laugh. The room raised its glasses before the speaker could sit down.", "Imaan"],
    ["The song everyone knew", "The music dipped halfway through the chorus. The guests sang the rest without missing a beat.", "Sana"],
    ["A last look at the room", "The lights were still on when the last friends waved goodbye. Someone left a sprig from the flowers on the couple’s table.", "Zara"],
  ];
  const briefs = briefCopy.map(([headline, caption, byline], index) => ({
    id: "sample-brief-" + index, headline, caption, byline, photo: null, crop: 50,
  }));
  return renderIssue(null, {
    names: wedding.couple,
    venue: wedding.city,
    masthead: printText(draft.sampleTitle, 55) || samplePublication(wedding.city),
    date: wedding.date,
    editorNote: "",
    mode: "Demo wedding",
    stories: [...photos, ...briefs],
    opening: null,
    partners: samplePartners(sample),
    messages: [
      { caption: "May your kitchen always be too loud and your table always have space for one more.", byline: "Noor" },
      { caption: "Every time you looked across the room, you found each other. Keep doing that.", byline: "Sana" },
      ...(sampleMessage ? [{ caption: sampleMessage, byline: "A wedding guest" }] : []),
    ],
  }, opts);
}

async function renderIssue(
  db: Database | null,
  { opening, stories, ...issue }: PrintContent,
  options=printOptions(null),
) {
  const byId=new Map(stories.map(story=>[story.id,story]));
  const selected=options.order.flatMap(id=>{const story=byId.get(id);return story?[story]:[]});
  const ordered=[...selected,...stories.filter(story=>!options.order.includes(story.id))];
  const compact = options.design === "classic" && !options.solo;
  const preserveCover=issue.mode!=="Demo wedding";
  const coverStory=opening??(preserveCover?{id:"opening",headline:issue.names,caption:"",byline:"",crop:50,photo:null}:null);
  const layout = paginateEdition({ ...issue, opening:coverStory, stories:ordered }, compact,preserveCover);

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

  const coverHeight = layout.cover && coverPhotoHeight(issue, layout.cover);
  const cover = layout.cover && (await withPhoto(layout.cover, printWidth, layout.briefs.length ? Math.min(coverHeight!, 284) : coverHeight!));
  const briefs = await Promise.all(layout.briefs.map(story => withPhoto(story, 76, 62)));
  const pages: PrintStory[][] = [];
  // Bound concurrent storage reads and decodes without serializing every spread.
  async function preparePage(page: PublishedStory[]) {
    const single = page.length === 1 && !compact;
    return Promise.all(
      page.map((story) =>
        withPhoto(story, single ? printWidth : insidePhotoWidth, compact ? (page.length > 4 ? 92 : 115) : insidePhotoHeight(story, single)),
      ),
    );
  }
  for (let start = 0; start < layout.pages.length; start += 3) {
    const group = layout.pages.slice(start, start + 3);
    pages.push(...(await Promise.all(group.map(preparePage))));
  }
  return { ...issue, messages: options.includeMessages ? issue.messages : [], cover, briefs, pages, options, compact };
}
