import { createClient } from "@supabase/supabase-js";
import { newId } from "../guest/shared";
import { fields, type Draft, type Wedding } from "./wedding";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db =
  url && key
    ? createClient(url, key, {
        auth: { flowType: "pkce", detectSessionInUrl: false },
      })
    : null;

const columns =
  "id,partner_one,partner_two,wedding_date,publication,venue,opening_story,editor_note,cover_path,crop,revision,access_level";
const bucket = db?.storage.from("wedding-covers");

export async function listWeddings() {
  const { data, error } = await db!
    .from("weddings")
    .select(
      "id,partner_one,partner_two,wedding_date,publication,updated_at,cover_path,guest_rooms(open,capacity,note_capacity,guest_stories(status,photo_path,sample))",
    )
    .order("updated_at", { ascending: false });
  if (error) throw new Error("We couldn't load your weddings. Check your connection and try again.");
  const paths = data.flatMap((w) => (w.cover_path ? [w.cover_path] : []));
  const signed = paths.length
    ? (await bucket!.createSignedUrls(paths, 300).catch(() => ({ data: null }))).data
    : [];
  return data.map((w) => ({ ...w, thumbnail: signed?.find((s) => s.path === w.cover_path)?.signedUrl }));
}

export async function retireData(weddingId: string, action: "delete" | "reset" | "story", story?: string) {
  const token = (await db!.auth.getSession()).data.session?.access_token;
  const response = await fetch("/api/wedding", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ weddingId, action, story }),
  });
  if (!response.ok) throw new Error("Unable to delete. Sign in and try again.");
  return response.json();
}

export async function readWedding(id: string): Promise<Wedding> {
  const { data, error } = await db!.from("weddings").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error("We couldn't load this wedding. Check your connection and try again.");
  if (!data) throw new Error("This paper isn't available to this account.");
  return { ...data, wedding_date: data.wedding_date ?? "" };
}

export async function readPhoto(path: string) {
  const { data, error } = await bucket!.download(path);
  if (error) throw new Error("We couldn't load the cover photo. Reload the paper to try again.");
  return data;
}

export class Conflict extends Error {}

export async function saveWedding(w: Draft, owner: string): Promise<Wedding> {
  let path = w.cover_path;
  if (w.replacement === null) path = null;
  if (w.replacement) {
    path = owner + "/" + w.id + "/" + newId() + ".jpg";
    const { error } = await bucket!.upload(path, w.replacement);
    if (error) throw new Error("We couldn't upload the photo. Check your connection and try again.");
  }

  const values = fields(w, path);
  const weddings = db!.from("weddings");
  const request = w.revision
    ? weddings.update(values).eq("id", w.id).eq("revision", w.revision)
    : weddings.insert({ id: w.id, ...values });
  const { data, error } = await request.select(columns).maybeSingle();
  if (error || !data) {
    // Storage policies prevent deleting the current cover if the response was lost.
    if (path && path !== w.cover_path) await bucket!.remove([path]);
    if (!error || error.code === "23505") throw new Conflict();
    throw new Error("We couldn't save this wedding. Check your connection and try again.");
  }
  if (w.cover_path && path !== w.cover_path) await bucket!.remove([w.cover_path]);
  return { ...data, wedding_date: data.wedding_date ?? "" };
}
