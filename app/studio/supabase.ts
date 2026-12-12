import { createClient } from "@supabase/supabase-js";
import { newId } from "../guest/shared";
import { fields, type Draft, type Wedding } from "./wedding";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db = url && key ? createClient(url, key, {
  auth: { flowType: "pkce", detectSessionInUrl: false },
}) : null;

const columns = "id,partner_one,partner_two,wedding_date,publication,venue,opening_story,editor_note,cover_path,crop,revision";
const bucket = db?.storage.from("wedding-covers");

export async function listWeddings() {
  const { data, error } = await db!.from("weddings")
    .select("id,partner_one,partner_two,wedding_date,publication,updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("We couldn't load your papers. Check your connection and try again.");
  return data;
}

export async function readWedding(id: string): Promise<Wedding> {
  const { data, error } = await db!.from("weddings").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error("We couldn't load this paper. Check your connection and try again.");
  if (!data) throw new Error("This paper isn't available to this account.");
  return data;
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
    throw new Error("We couldn't save this paper. Check your connection and try again.");
  }
  if (w.cover_path && path !== w.cover_path) await bucket!.remove([w.cover_path]);
  return data;
}
