// The studio follows the wedding day: before the wedding, during the reception, after the wedding.
export const studioSections = [
  {
    id: "before",
    label: "Before the wedding",
    views: [
      ["details", "Details"],
      ["card", "Table card"],
      ["guest", "Guest page"],
      ["game", "Game"],
    ],
  },
  { id: "during", label: "During the reception", views: [["reception", "Review & projector"]] },
  {
    id: "after",
    label: "After the wedding",
    views: [
      ["newspaper", "Newspaper"],
      ["album", "Album"],
      ["share", "Share"],
    ],
  },
] as const;

export type StudioSection = (typeof studioSections)[number];
export type StudioView = StudioSection["views"][number][0];

const views = studioSections.flatMap((section) => section.views.map(([view]) => view)) as StudioView[];

// Links saved before the studio was reorganized used the old tab names.
const legacy: Record<string, StudioView> = {
  invite: "card",
  inbox: "reception",
  screen: "reception",
  print: "newspaper",
};

export function viewFromHash(hash: string): StudioView | undefined {
  const name = hash.replace(/^#/, "");
  return views.includes(name as StudioView) ? (name as StudioView) : legacy[name];
}

export function sectionOf(view: StudioView) {
  return studioSections.find((section) => section.views.some(([id]) => id === view))!;
}

export function viewLabel(view: StudioView) {
  return sectionOf(view).views.find(([id]) => id === view)![1];
}

// "expires today at 1:35 AM", "expires tomorrow at 1:35 AM" or "expires on 18 Dec at 1:35 AM".
export function expiryLine(expiresAt: string, now = new Date(), locale?: string) {
  const end = new Date(expiresAt);
  if (end <= now) return "expired";
  const time = end.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(end) - day(now)) / 864e5);
  if (days === 0) return "expires today at " + time;
  if (days === 1) return "expires tomorrow at " + time;
  return "expires on " + end.toLocaleDateString(locale, { day: "numeric", month: "short" }) + " at " + time;
}
