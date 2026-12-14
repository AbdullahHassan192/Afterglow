export const weddingEdition = {
  name: "Guestpaper Wedding Edition",
  code: "wedding-edition",
  amount: 3900,
  currency: "usd",
  capacity: 200,
} as const;

export const editionPrice = "$" + weddingEdition.amount / 100;
export const editionBenefits = [
  `Up to ${weddingEdition.capacity} photos & notes from your guests`,
  "A live guest link and printable table cards",
  "A live projector and a newspaper you can share online",
  "A printable A4 newspaper without the rehearsal watermark",
] as const;

export type CheckoutState = "ready" | "pending" | "paid" | "unavailable";
