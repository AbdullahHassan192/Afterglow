import type { Inbox, Question } from "../../guest/shared";
import type { StudioView } from "../sections";

// The tour opens a step's studio view (Before → Table card, During → Review & projector…) before pointing.
export type TourSection = StudioView;

// Things that happen in the studio but are not saved in the database (the table card is kept in
// this browser, and opening a tab or the newspaper editor leaves no record). Components announce
// them with tourSignal() and the tour stores them with the rehearsal's progress.
export type TourSignal =
  | "card-saved"
  | "card-printed"
  | "screen-opened"
  | "layout-changed"
  | "newspaper-opened"
  | "newspaper-edited";

const signalEvent = "afterglow:tour";

export function tourSignal(signal: TourSignal) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<TourSignal>(signalEvent, { detail: signal }));
}

export function onTourSignal(listener: (signal: TourSignal) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<TourSignal>).detail);
  window.addEventListener(signalEvent, handle);
  return () => window.removeEventListener(signalEvent, handle);
}

// What a step's completion check reads. Every check uses saved data or a recorded action, so
// pressing Next in the tour never ticks a step off.
export type TourState = {
  wedding: { cover_path?: string | null; opening_story?: string | null; editor_note?: string | null };
  questions: Question[];
  stories: Pick<Inbox["stories"][number], "id" | "status" | "sample" | "isMessage">[];
  signals: TourSignal[];
  // The game as it was when the rehearsal first opened, so the sample questions don't count.
  baselineQuestions: string;
};

export const questionSignature = (questions: Question[]) =>
  JSON.stringify(questions.map((q) => [q.prompt.trim(), q.answer]));

// The first photo a real guest (usually the couple, on their phone) sent to this rehearsal.
export const firstRealPhoto = (stories: TourState["stories"]) =>
  stories.filter((story) => !story.sample && !story.isMessage).at(-1);

export type TourStep = {
  id: StepId;
  title: string;
  body: string;
  section: TourSection;
  // The element marked data-tour="…" that the pointer outlines.
  target: string;
  caption: string;
  // On a phone, where the couple can't scan their own screen.
  narrow?: { target: string; caption: string };
  // "stack" puts the caption above or below the control instead of beside it. Use it when the
  // control sits in a side column and the caption would otherwise cover the fields it mentions.
  placement?: "stack";
  // Optional steps are "make it yours" polish. They don't count toward the tour's progress.
  optional?: true;
  // An optional step offered where it comes up, from the caption of a core step.
  tip?: { text: string; step: StepId };
  done: (state: TourState) => boolean;
};

// The core steps follow one photo from the couple's phone to the projector and into the newspaper.
// The optional steps come after, and each is also offered from the core step where it fits.
export const stepIds = [
  "card",
  "guest",
  "approve",
  "projector",
  "newspaper",
  "details",
  "welcome",
  "game",
  "card-print",
] as const;
export type StepId = (typeof stepIds)[number];

const has = (state: TourState, signal: TourSignal) => state.signals.includes(signal);

export const steps: TourStep[] = [
  {
    id: "card",
    title: "Pick a table card design",
    body: "Your names are on it already.",
    section: "card",
    target: "table-card",
    caption: "Open the card editor, pick a design and press Save card. The other options can wait.",
    tip: { text: "Print it whenever you like, from the same editor.", step: "card-print" },
    done: (state) => has(state, "card-saved"),
  },
  {
    id: "guest",
    title: "Be your own first guest",
    body: "Send any photo from your phone, the way guests will.",
    section: "card",
    target: "guest-qr",
    caption: "Scan this QR code with your phone camera and send any photo. There's no app to install.",
    narrow: {
      target: "guest-link",
      caption: "Open the guest page, send any photo, then come back to this tab.",
    },
    tip: { text: "Guests see your welcome line at the top of that page.", step: "welcome" },
    done: ({ stories }) => !!firstRealPhoto(stories),
  },
  {
    id: "approve",
    title: "Approve your photo",
    body: "It waits at the top of the review list.",
    section: "reception",
    target: "your-photo",
    caption: "This is the photo you sent. Open it and approve it.",
    done: ({ stories }) => firstRealPhoto(stories)?.status === "approved",
  },
  {
    id: "projector",
    title: "Watch it on the projector",
    body: "Open the projector, then try another layout.",
    section: "projector",
    // The Open projector button, not the whole view, so the caption sits under it instead of over it.
    target: "projector-open",
    placement: "stack",
    caption: "Open projector opens a new tab with your photo in it. Then pick another layout and watch the preview change.",
    tip: { text: "Between photos, the projector can run your game.", step: "game" },
    done: (state) => has(state, "screen-opened") && has(state, "layout-changed"),
  },
  {
    id: "newspaper",
    title: "Find it in your newspaper",
    body: "Your approved photo is already on a page.",
    section: "newspaper",
    target: "newspaper",
    caption: "Your pages are laid out already, with your photo in them. Change something: a headline, a layout or a page title.",
    tip: { text: "Your cover photo and opening story fill the front page.", step: "details" },
    done: (state) => has(state, "newspaper-opened") && has(state, "newspaper-edited"),
  },
  {
    id: "details",
    title: "Add your cover photo and opening story",
    body: "The front page of your newspaper.",
    section: "details",
    target: "cover",
    placement: "stack",
    optional: true,
    caption: "Add a photo of the two of you here. Then write how you met under Opening story and save.",
    done: ({ wedding }) => !!wedding.cover_path || !!wedding.opening_story?.trim(),
  },
  {
    id: "welcome",
    title: "Write what guests see",
    body: "A short welcome at the top of the guest page.",
    section: "guest",
    target: "welcome",
    optional: true,
    caption: "Write a line or two for your guests. The phone preview shows what they'll see. Then save.",
    done: ({ wedding }) => !!wedding.editor_note?.trim(),
  },
  {
    id: "game",
    title: "Add a game question",
    body: "Guests vote on who is more likely to…",
    section: "game",
    target: "game",
    optional: true,
    caption: "Write your own question, pick your answer and save the game.",
    done: ({ questions, baselineQuestions }) =>
      questions.some((q) => q.prompt.trim()) && questionSignature(questions) !== baselineQuestions,
  },
  {
    id: "card-print",
    title: "Print your table card",
    body: "Or download the QR code. Do this whenever you're ready.",
    section: "card",
    target: "table-card",
    optional: true,
    caption: "In the card editor, press Print or save PDF. You can also download the QR image.",
    done: (state) => has(state, "card-printed"),
  },
];

export const coreSteps = steps.filter((step) => !step.optional);
export const optionalSteps = steps.filter((step) => step.optional);

export function completed(state: TourState) {
  return new Set(steps.filter((step) => step.done(state)).map((step) => step.id));
}

// The next step to point at after `from`, skipping finished ones. Core steps wrap around to earlier
// core steps. An optional step is a detour, so after one the tour goes back to the first unfinished
// core step. Optional steps are only pointed at when asked for.
export function nextStep(done: Set<StepId>, from?: StepId) {
  const index = coreSteps.findIndex((step) => step.id === from);
  const start = index + 1;
  const order = [...coreSteps.slice(start), ...coreSteps.slice(0, start)];
  return order.find((step) => !done.has(step.id));
}
