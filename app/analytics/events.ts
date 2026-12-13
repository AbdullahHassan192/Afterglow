import { isUUID } from "../guest/shared";

type Property = string | number | boolean;
type Rule<T extends Property = Property> = (value: unknown) => value is T;

function choice<const T extends readonly string[]>(...values: T): Rule<T[number]> {
  return (value): value is T[number] => typeof value === "string" && values.includes(value);
}

const integer: Rule<number> = (value): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 86_400_000;
const bool: Rule<boolean> = (value): value is boolean => typeof value === "boolean";
const id = isUUID;
const language = choice("en", "es", "it", "ur");
const sample = choice("lahore", "brooklyn", "tuscany");
const photo = choice("camera", "library", "sample", "restored");
const auth = choice("link", "code");
const status = choice("open", "paused", "full", "expired", "invalid", "unavailable");
const layout = choice("single", "broadsheet", "cinema", "album", "gallery");
const guestSource = choice("table_card", "projector_qr", "copied_link", "reminder", "reader_cta", "demo", "unknown");
const placement = choice("nav", "hero", "walkthrough", "examples", "pricing", "footer", "demo", "studio", "checkout", "guest", "receipt", "screen", "reader", "invite", "print");
const offer = { placement, offer_code: choice("wedding-edition"), payment_mode: choice("test"), amount_minor: integer, currency: choice("usd") };
const error = choice("unavailable", "conflict", "invalid", "decode_failed", "export_failed", "network", "offline", "timeout", "paused", "full", "expired", "auth_wrong_browser", "auth_invalid", "rate_limited", "unknown");

const context = {
  mode: choice("marketing", "sample", "solo_demo", "qr_demo", "rehearsal", "live", "unknown"),
  actor_role: choice("visitor", "host", "guest", "moderator", "reader", "display"),
  surface: choice("home", "studio", "guest_compose", "inbox", "reader", "screen", "checkout", "print", "invite"),
  device_class: choice("mobile", "desktop", "tablet"),
  entry_source: guestSource,
  visit_id: id, room_id: id, wedding_id: id, story_key: id, guest_visit_id: id,
  attempt_id: id, draft_key: id, screen_session_id: id, export_id: id, ui_language: language,
  onboarding_version: choice("host_rehearsal_v1", "guest_cover_v1", "solo_v1", "live_wall_v1", "guest_photo_v1"),
};

const browserEvents = {
  home_viewed: {},
  home_cta_clicked: { cta: choice("solo_demo", "qr_demo", "create_wedding", "sign_in", "price"), placement },
  sample_issue_opened: { sample_id: sample, placement },
  sample_pdf_opened: { sample_id: sample, placement },
  solo_demo_started: { sample_id: sample },
  demo_cover_ready: { sample_id: sample, duration_ms: integer, photo_source: photo },
  demo_story_sent: { sample_id: sample, duration_ms: integer },
  demo_story_published: { sample_id: sample, duration_ms: integer },
  qr_demo_room_created: { sample_id: sample },
  qr_demo_room_failed: { sample_id: sample, error_code: error },
  qr_demo_invite_ready: { sample_id: sample },
  host_draft_started: {},
  host_draft_resumed: {},
  host_preview_ready: { has_cover: bool, has_opening_story: bool },
  host_save_clicked: { authenticated: bool, save_kind: choice("new", "update", "copy") },
  host_auth_requested: { auth_method: auth, intent: choice("save", "sign_in") },
  host_auth_request_result: { auth_method: auth, outcome: choice("accepted", "failed"), error_code: error },
  host_auth_completed: { auth_method: auth, intent: choice("save", "sign_in") },
  host_auth_failed: { auth_method: auth, error_code: error },
  host_save_resume_result: { outcome: choice("restored", "missing", "invalid") },
  host_wedding_saved: { has_cover: bool, has_opening_story: bool },
  host_wedding_updated: {},
  host_save_failed: { error_code: error },
  host_onboarding_step_viewed: { step: choice("rehearsal") },
  studio_section_viewed: { section: choice("details", "invite", "inbox", "screen", "print") },
  rehearsal_created: { capacity_limit: integer },
  invite_action_completed: { action: choice("copy_invite", "copy_reminder", "copy_reader", "copy_screen", "copy_moderator", "copy_guest_link", "download_qr", "open_table_card") },
  moderator_review_opened: {},
  guest_join_viewed: { join_state: status },
  guest_composer_ready: { submission_available: bool, duration_ms: integer },
  guest_photo_picker_opened: { photo_source: photo },
  guest_photo_ready: { photo_source: photo, duration_ms: integer, orientation: choice("portrait", "landscape", "square"), is_replacement: bool },
  guest_photo_failed: { error_code: error, photo_source: photo },
  guest_writing_completed: { headline_source: choice("default", "edited", "sample"), has_byline: bool },
  guest_cover_ready: { duration_ms: integer, before_submission: bool, submission_available: bool },
  guest_cover_download_started: { before_submission: bool, join_state: status },
  guest_cover_download_failed: { error_code: error },
  guest_cover_share_result: { outcome: choice("shared", "cancelled", "failed") },
  guest_submit_clicked: { is_retry: bool, attempt_number: integer, has_byline: bool },
  guest_submit_failed: { error_code: error, attempt_number: integer, failure_origin: choice("server", "transport"), outcome_known: bool },
  guest_receipt_viewed: { is_restored: bool, is_retry: bool },
  guest_submission_blocked_viewed: { join_state: status, private_cover_available: bool },
  guest_reader_clicked: { placement },
  guest_language_changed: { previous_language: language },
  inbox_viewed: { pending_count: integer },
  story_moderation_applied: { action: choice("approve", "decline", "remove", "restore", "delete"), previous_status: choice("pending", "approved", "declined", "removed"), new_status: choice("pending", "approved", "declined", "removed", "deleted"), story_revision: integer, time_since_submission_ms: integer },
  story_moderation_failed: { error_code: error },
  screen_ready: { layout, approved_count: integer, has_opening_story: bool, iframe_preview: bool },
  screen_first_story_rendered: { layout, first_story_present_on_load: bool, iframe_preview: bool },
  screen_layout_changed: { layout },
  screen_connection_changed: { state: choice("reconnecting", "recovered") },
  reader_viewed: { approved_count: integer },
  publication_unavailable_viewed: { error_code: error },
  edition_offer_viewed: offer,
  edition_upgrade_clicked: offer,
  checkout_redirected: { payment_mode: choice("test") },
  checkout_returned: { return_kind: choice("returned", "cancelled"), payment_mode: choice("test") },
  checkout_confirmation_pending_viewed: { payment_mode: choice("test") },
  checkout_failed: { stage: choice("status", "start"), error_code: error, payment_mode: choice("test") },
  print_section_viewed: { edition_type: choice("full", "proof"), approved_count: integer },
  pdf_generation_requested: { edition_type: choice("full", "proof"), design: choice("classic", "garden", "modern", "rose", "postcard", "gazette", "night") },
  pdf_preview_ready: { edition_type: choice("full", "proof"), page_count: integer, duration_ms: integer },
  pdf_download_started: { edition_type: choice("full", "proof"), page_count: integer },
  pdf_export_failed: { edition_type: choice("full", "proof"), stage: choice("request", "preview"), error_code: error },
} satisfies Record<string, Record<string, Rule>>;

export const analyticsChoiceCookie = "guestpaper_usage";
export const analyticsConfigured = process.env.NEXT_PUBLIC_GUESTPAPER_ANALYTICS === "1";
export const hasAnalyticsChoice = (cookies: string) => cookies.split(";").some(cookie => cookie.trim() === `${analyticsChoiceCookie}=on`);

export type GuestEntrySource = Properties<{ source: typeof guestSource }>["source"];

export function guestEntrySource(value: unknown) {
  return guestSource(value) ? value : "unknown";
}

export function withGuestSource(path: string, source: GuestEntrySource) {
  return analyticsConfigured && source && source !== "unknown" ? `${path}?via=${source}` : path;
}

type Properties<T> = { [K in keyof T]?: T[K] extends Rule<infer V> ? V : never };
export type AnalyticsContext = Properties<typeof context>;
export type EventName = keyof typeof browserEvents;
export type EventProperties<T extends EventName> = AnalyticsContext & Properties<(typeof browserEvents)[T]>;

export function analyticsMode(sample: unknown, live: unknown) {
  return sample ? "qr_demo" : live ? "live" : "rehearsal";
}

export function parseBrowserEvent(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { event, browser_id, properties } = value as Record<string, unknown>;
  if (typeof event !== "string" || !Object.hasOwn(browserEvents, event) || !id(browser_id) || !properties || typeof properties !== "object" || Array.isArray(properties)) return null;
  const rules: Record<string, Rule> = { ...context, ...browserEvents[event as EventName] };
  const clean: Record<string, Property> = {};
  for (const [name, entry] of Object.entries(properties)) {
    if (!Object.hasOwn(rules, name) || !rules[name](entry)) return null;
    clean[name] = entry as Property;
  }
  if (!clean.mode || !clean.actor_role || !clean.surface || !clean.visit_id) return null;
  return { event: event as EventName, browserId: browser_id.toLowerCase(), properties: clean };
}
