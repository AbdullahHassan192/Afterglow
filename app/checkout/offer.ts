import { rehearsalLimit } from "../guest/shared";

export const weddingEdition = {
  name: "Guestpaper Wedding Edition",
  code: "wedding-edition",
  amount: 3900,
  currency: "usd",
  capacity: 200,
} as const;

export const editionPrice = "$" + weddingEdition.amount / 100;
// What each plan includes. The homepage, /pricing and checkout all read these lists, so they can't disagree.
export const rehearsalHours = 24;
export const rehearsalBenefits = [
  `No account needed. A rehearsal lasts ${rehearsalHours} hours`,
  `${rehearsalLimit} photos and 3 notes from guests, plus sample content to try`,
  "A table card, projector and guest game to test with",
  "A customizable newspaper with a rehearsal watermark",
  "A download of the photos sent to the rehearsal",
] as const;
export const editionBenefits = [
  `Up to ${weddingEdition.capacity} photos and notes from your guests, in total`,
  "A live guest link and printable table cards",
  "A live projector for the reception",
  "A printable A4 newspaper without the watermark, and an online edition to share",
  "A download of every photo your guests send",
  "Stays in your account until you delete it",
] as const;

export type CheckoutState = "ready" | "pending" | "paid" | "unavailable";
