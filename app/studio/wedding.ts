import { newId } from "../guest/shared";

export type Wedding = {
  id: string;
  partner_one: string;
  partner_two: string;
  // "" until the couple picks a date. The database stores that as null.
  wedding_date: string;
  publication: string | null;
  venue: string;
  opening_story: string;
  editor_note: string;
  cover_path: string | null;
  crop: number;
  revision: number;
  access_level?: "rehearsal" | "paid";
};

export type Draft = Wedding & {
  // A replacement stays in the browser until the host chooses Save.
  replacement?: Blob | null;
};

export function blankDraft(): Draft {
  return {
    id: newId(), partner_one: "", partner_two: "", wedding_date: "",
    publication: null, venue: "", opening_story: "", editor_note: "",
    cover_path: null, crop: 50, revision: 0,
  };
}

type Names = Pick<Wedding, "partner_one" | "partner_two">;

export function couple(w: Names) {
  return [w.partner_one.trim(), w.partner_two.trim()].filter(Boolean).join(" & ");
}

export function suggestedTitle(w: Names) {
  const names = couple(w);
  return names && names.length <= 50 ? "The " + names + " Times" : "The Wedding Times";
}

export function title(w: Names & Pick<Wedding, "publication">) {
  return w.publication?.trim() || suggestedTitle(w);
}

// Empty until the couple picks a date, so nothing prints a placeholder.
export function dateLine(date: string | null) {
  return date ? new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z")) : "";
}

export function fields(w: Draft, path: string | null) {
  return {
    partner_one: w.partner_one.trim(), partner_two: w.partner_two.trim(),
    wedding_date: w.wedding_date || null, venue: w.venue.trim(), publication: w.publication?.trim() || null,
    opening_story: w.opening_story.trim(), editor_note: w.editor_note.trim(),
    cover_path: path, crop: w.crop,
  };
}

export async function preparePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error("Choose a JPEG, PNG or WebP photo up to 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("We couldn't open this photo. Try another file.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#faf8f1";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Re-encode pixels to discard location metadata.
  const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .86));
  if (!image || image.size > 3 * 1024 * 1024) throw new Error("Try a smaller photo.");
  return image;
}
