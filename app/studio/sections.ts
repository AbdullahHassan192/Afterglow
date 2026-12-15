// The studio is one row of views, in the order of the wedding: set it up, run the reception, make the newspaper.
export const studioViews = [
  ["details", "Details"],
  ["card", "Table card"],
  ["guest", "Guest page"],
  ["game", "Game"],
  ["reception", "Reception"],
  ["projector", "Projector"],
  ["newspaper", "Newspaper"],
] as const;

export type StudioView = (typeof studioViews)[number][0];

const views = studioViews.map(([view]) => view) as StudioView[];

// Links saved before the studio was reorganized used the old view names. The album is now the
// review list's All filter, and sharing the newspaper lives in the Newspaper view.
const legacy: Record<string, StudioView> = {
  invite: "card",
  inbox: "reception",
  screen: "projector",
  album: "reception",
  print: "newspaper",
  share: "newspaper",
};

export function viewFromHash(hash: string): StudioView | undefined {
  const name = hash.replace(/^#/, "");
  return views.includes(name as StudioView) ? (name as StudioView) : legacy[name];
}

export function viewLabel(view: StudioView) {
  return studioViews.find(([id]) => id === view)![1];
}

// The views that set the wedding up before the day.
export const beforeTheWedding: readonly StudioView[] = ["details", "card", "guest", "game"];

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
