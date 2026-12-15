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

const signalEvent = "guestpaper:tour";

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
  // "stack" puts the caption above or below the control instead of beside it. Use it when the
  // control sits in a side column and the caption would otherwise cover the fields it mentions.
  placement?: "stack";
  done: (state: TourState) => boolean;
};

export const stepIds = [
  "details",
  "card",
  "card-print",
  "welcome",
  "game",
  "guest",
  "approve",
  "projector",
  "newspaper",
] as const;
export type StepId = (typeof stepIds)[number];

const has = (state: TourState, signal: TourSignal) => state.signals.includes(signal);

export const steps: TourStep[] = [
  {
    id: "details",
    title: "Add your cover photo and opening story",
    body: "The first page of your newspaper.",
    section: "details",
    target: "cover",
    placement: "stack",
    caption: "Add a photo of the two of you here. Then write how you met under Opening story and save.",
    done: ({ wedding }) => !!wedding.cover_path || !!wedding.opening_story?.trim(),
  },
  {
    id: "card",
    title: "Customize your table card",
    body: "Pick a design and wording, then save it.",
    section: "card",
    target: "table-card",
    caption: "Open the card editor, choose a design and press Save card.",
    done: (state) => has(state, "card-saved"),
  },
  {
    id: "card-print",
    title: "Print or download your table card",
    body: "Use the card editor's print button, or download the QR code.",
    section: "card",
    target: "table-card",
    caption: "In the card editor, press Print or save PDF. You can also download the QR image.",
    done: (state) => has(state, "card-printed"),
  },
  {
    id: "welcome",
    title: "Write what guests see",
    body: "A short welcome at the top of the guest page.",
    section: "guest",
    target: "welcome",
    caption: "Write a line or two for your guests. The phone preview shows what they'll see. Then save.",
    done: ({ wedding }) => !!wedding.editor_note?.trim(),
  },
  {
    id: "game",
    title: "Add a game question",
    body: "Guests vote on who is more likely to…",
    section: "game",
    target: "game",
    caption: "Write your own question, pick your answer and save the game.",
    done: ({ questions, baselineQuestions }) =>
      questions.some((q) => q.prompt.trim()) && questionSignature(questions) !== baselineQuestions,
  },
  {
    id: "guest",
    title: "Be a guest: send a photo",
    body: "Scan the QR code with your phone, or open the guest page, and send a photo.",
    section: "card",
    target: "guest-qr",
    caption: "Scan this with your phone, or use Open guest page. Send any photo and come back here.",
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
    title: "See it on the projector",
    body: "Open the projector, then try another layout.",
    section: "reception",
    target: "projector",
    caption: "Open projector opens a new tab. Then pick another layout and watch the preview change.",
    done: (state) => has(state, "screen-opened") && has(state, "layout-changed"),
  },
  {
    id: "newspaper",
    title: "Build your newspaper",
    body: "Find your photo, edit a headline, try Draft with AI and open print preview.",
    section: "newspaper",
    target: "newspaper",
    caption: "Your pages are laid out already. Change something: a headline, a layout or a page title.",
    done: (state) => has(state, "newspaper-opened") && has(state, "newspaper-edited"),
  },
];

export function completed(state: TourState) {
  return new Set(steps.filter((step) => step.done(state)).map((step) => step.id));
}

// The next step to point at after `from`, skipping finished ones. Wraps around to earlier steps.
export function nextStep(done: Set<StepId>, from?: StepId) {
  const start = from ? steps.findIndex((step) => step.id === from) + 1 : 0;
  const order = [...steps.slice(start), ...steps.slice(0, start)];
  return order.find((step) => !done.has(step.id));
}
