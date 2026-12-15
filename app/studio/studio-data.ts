"use client";

import { useCallback, useMemo } from "react";
import { track } from "../analytics/browser";
import { trackModeration } from "../analytics/moderation";
import type { AnalyticsContext } from "../analytics/events";
import { screenRequest } from "../guest/inbox";
import { cacheInboxPhotos, useInbox } from "../guest/use-inbox";
import {
  guestPhotoBucket,
  guestStoryColumns,
  joinPath,
  moderationParams,
  readerPath,
  samplePhotoUrl,
  samplesVisible,
  screenPath,
  visibleStories,
  type GuestRoom,
  type GuestStory,
  type Inbox,
  type Moderation,
  type Question,
  type ScreenChange,
} from "../guest/shared";
import type { GuestAppearance, ProjectorAppearance } from "../guest/presentation";
import type { RehearsalDeskData, RehearsalLink } from "./rehearsal";
import { db, readWedding, saveWedding } from "./supabase";
import type { Wedding } from "./wedding";

// The studio works the same way for a rehearsal opened with its editor key and for a wedding in a
// signed-in account. Each source loads the same shape and saves changes its own way.

export type StudioRoom = RehearsalDeskData["room"] & Partial<GuestRoom>;
export type Scene = NonNullable<GuestRoom["screen_scene"]>;
export type Details = Pick<Wedding, "partner_one" | "partner_two" | "wedding_date" | "venue" | "opening_story"> & {
  publication: string;
};

export type StudioActions = {
  details: (details: Details) => Promise<void>;
  welcome: (note: string) => Promise<void>;
  cover: (photo: Blob) => Promise<void>;
  // Signed-in weddings can move the cover's crop and remove it. A rehearsal only replaces it.
  coverCrop?: (crop: number) => Promise<void>;
  removeCover?: () => Promise<void>;
  moderate: (edit: Moderation) => Promise<void>;
  screen: (change: ScreenChange) => Promise<void>;
  presentation: (kind: "guest" | "projector", settings: Partial<GuestAppearance> | ProjectorAppearance) => Promise<void>;
  interval: (seconds: number) => Promise<void>;
  scene: (scene: Scene) => Promise<void>;
  step: (direction: 1 | -1) => Promise<void>;
  submissions: (open: boolean) => Promise<void>;
  layout: (layout: object) => Promise<void>;
  // Signed-in weddings save the game themselves. A rehearsal saves it with its editor key.
  game?: (questions: Question[]) => Promise<void>;
};

export type StudioData = {
  wedding: Wedding;
  // A wedding saved before rehearsals started with the wedding may not have a guest room yet.
  room: StudioRoom | null;
  inbox?: Inbox;
  layout: object | null;
};

export type StudioSource = {
  kind: "rehearsal" | "account";
  data?: StudioData;
  error: string;
  // The rehearsal has expired or the wedding isn't available.
  gone?: boolean;
  refresh: () => Promise<void>;
  actions: StudioActions;
  editorToken?: string;
};

export function studioLinks(room: StudioRoom) {
  const alias = room.guest_slug && room.slug_join_token === room.join_token ? room.guest_slug : undefined;
  return {
    alias,
    join: alias ? "/w/" + alias : joinPath(room.join_token),
    reader: readerPath(room.reader_token),
    screen: screenPath(room.reader_token),
  };
}

export function isLive(data: StudioData) {
  return data.wedding.access_level === "paid" || data.room?.capacity === 200;
}

export function studioAnalytics(data: StudioData | undefined, surface: NonNullable<AnalyticsContext["surface"]> = "studio") {
  return {
    actor_role: "host",
    mode: data && isLive(data) ? "live" : "rehearsal",
    surface,
    wedding_id: data?.wedding.id,
    room_id: data?.room?.id,
  } satisfies AnalyticsContext;
}

async function send(url: string, editor: string, body: object, method = "PATCH") {
  const response = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + editor, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error ?? "Could not save this change. Try again.");
  }
}

// A rehearsal started without an account. Its editor key, kept in this browser, authorizes every change.
export function useRehearsalSource(link: RehearsalLink | null | undefined, onGone: () => void): StudioSource {
  const editor = link?.editor;
  const load = useCallback(async (): Promise<StudioData> => {
    const response = await fetch("/api/rehearsal", {
      headers: { Authorization: "Bearer " + editor },
      cache: "no-store",
    });
    if (response.status === 404) onGone();
    if (!response.ok) throw new Error();
    const desk: RehearsalDeskData = await response.json();
    return { ...desk, layout: desk.layout ?? null };
  }, [editor, onGone]);
  const { data, error, refresh } = useInbox(editor ? load : null);

  const actions = useMemo((): StudioActions => {
    const update = async (body: object, url = "/api/rehearsal") => {
      await send(url, editor!, body);
      await refresh();
    };
    return {
      details: async ({ opening_story, ...details }) => {
        await send("/api/rehearsal", editor!, { action: "details", ...details });
        if (opening_story !== data?.wedding.opening_story)
          await send("/api/rehearsal", editor!, { action: "welcome", note: data?.wedding.editor_note ?? "", opening: opening_story });
        await refresh();
      },
      welcome: (note) => update({ action: "welcome", note, opening: data?.wedding.opening_story ?? "" }),
      cover: async (photo) => {
        const body = new FormData();
        body.set("cover", photo, "cover.jpg");
        body.set("crop", "50");
        const response = await fetch("/api/rehearsal/cover", {
          method: "POST",
          headers: { Authorization: "Bearer " + editor },
          body,
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => null);
          throw new Error(failure?.error ?? "Could not save your cover photo. Try again.");
        }
        await refresh();
      },
      moderate: (edit) => update(edit, "/api/demo"),
      screen: (change) => update(screenRequest(change), "/api/demo"),
      presentation: (kind, settings) => update({ action: "presentation", kind, settings }),
      interval: (seconds) => update({ action: "timing", seconds }),
      scene: (scene) => update({ action: "scene", scene }),
      step: (step) => update({ action: "step", step }),
      submissions: (open) => update({ action: "submissions", open }),
      layout: (layout) => send("/api/rehearsal", editor!, { action: "layout", layout }),
      game: (questions) => send("/api/rehearsal", editor!, { action: "game", questions }),
    };
  }, [editor, data, refresh]);

  return { kind: "rehearsal", data, error, refresh, actions, editorToken: editor };
}

// A wedding in a signed-in account, read and saved through Supabase as the host.
export function useAccountSource(weddingId: string, owner: string): StudioSource {
  const signedPhotos = useMemo(cacheInboxPhotos, [weddingId]);
  const load = useCallback(async (): Promise<StudioData> => {
    const [wedding, roomResult, saved] = await Promise.all([
      readWedding(weddingId),
      db!.from("guest_rooms").select("*").eq("wedding_id", weddingId).maybeSingle<GuestRoom>(),
      db!.from("newspaper_layouts").select("layout").eq("wedding_id", weddingId).maybeSingle<{ layout: object }>(),
    ]);
    if (roomResult.error) throw roomResult.error;
    const room = roomResult.data;
    const layout = saved.error ? null : (saved.data?.layout ?? null);
    if (!room) return { wedding, room: null, layout };
    const rows = await db!
      .from("guest_stories")
      .select(guestStoryColumns)
      .eq("room_id", room.id)
      .order("created_at", { ascending: false })
      .returns<GuestStory[]>();
    if (rows.error) throw rows.error;
    // Sample content the couple has hidden stays out of the studio.
    const stories = visibleStories(rows.data, samplesVisible(room, wedding.wedding_date));
    const photos = db!.storage.from(guestPhotoBucket);
    const urls = await signedPhotos(
      stories.flatMap((story) => (story.photo_path && !story.sample ? [story.photo_path] : [])),
      async (paths) => (await photos.createSignedUrls(paths, 300)).data,
    );
    return {
      wedding,
      room,
      layout,
      inbox: {
        readerToken: room.reader_token,
        capacity: room.capacity,
        noteCapacity: room.note_capacity,
        screen: {
          projector_style: room.projector_style,
          screen_count: room.screen_count,
          auto_approve: room.auto_approve,
          screen_layout: room.screen_layout,
          rotation_paused: room.rotation_paused,
        },
        stories: stories.map(({ photo_path, ...story }) => ({
          ...story,
          isMessage: photo_path === null,
          photo: photo_path ? (samplePhotoUrl(photo_path) ?? urls.get(photo_path)) : undefined,
        })),
      },
    };
  }, [weddingId, signedPhotos]);
  const { data, error, refresh } = useInbox(load);

  const actions = useMemo((): StudioActions => {
    const room = data?.room;
    const analytics = studioAnalytics(data, "inbox");
    const rpc = async (name: string, params: object) => {
      const { error } = await db!.rpc(name, params);
      if (error) throw error;
      await refresh();
    };
    const saveWeddingFields = async (patch: Partial<Wedding> & { replacement?: Blob | null }) => {
      await saveWedding({ ...data!.wedding, ...patch }, owner);
      await refresh();
    };
    return {
      details: ({ publication, ...details }) =>
        saveWeddingFields({ ...details, publication: publication.trim() || null }),
      welcome: (note) => saveWeddingFields({ editor_note: note }),
      cover: (photo) => saveWeddingFields({ replacement: photo, crop: 50 }),
      coverCrop: (crop) => saveWeddingFields({ crop }),
      removeCover: () => saveWeddingFields({ replacement: null, crop: 50 }),
      moderate: async (edit) => {
        const { data: saved, error } = await db!.rpc("moderate_guest_story", moderationParams(room!.id, edit));
        if (error || !saved)
          track("story_moderation_failed", { ...analytics, story_key: edit.id, error_code: error ? "unavailable" : "conflict" });
        if (error) throw new Error("Couldn't update this story. Try again.");
        trackModeration(analytics, edit, data?.inbox?.stories.find((story) => story.id === edit.id));
        await refresh();
        if (!saved) throw new Error("This story changed in another tab. Reopen it to see the latest version.");
      },
      screen: async (change) => {
        const name = "p_auto" in change || "p_count" in change ? "configure_reception" : "set_guest_screen";
        await rpc(name, { p_room: room!.id, ...change });
        if ("p_layout" in change && change.p_layout !== room?.screen_layout)
          track("screen_layout_changed", { ...analytics, surface: "screen", layout: change.p_layout });
      },
      presentation: (kind, settings) => rpc("save_presentation", { p_room: room!.id, p_kind: kind, p_settings: settings }),
      interval: (seconds) => rpc("set_wedding_tools", { p_room: room!.id, p_interval: seconds }),
      scene: (scene) => rpc("set_wedding_tools", { p_room: room!.id, p_scene: scene }),
      step: (step) => rpc("set_wedding_tools", { p_room: room!.id, p_step: step, p_scene: "stories" }),
      submissions: (open) => rpc("manage_rehearsal", { p_wedding: weddingId, p_action: open ? "resume" : "pause" }),
      layout: async (layout) => {
        const { data: saved, error } = await db!.rpc("save_newspaper_layout", { p_wedding: weddingId, p_layout: layout });
        if (error || !saved) throw error ?? new Error("Could not save your newspaper.");
      },
    };
  }, [data, refresh, owner, weddingId]);

  return { kind: "account", data, error, refresh, actions };
}
