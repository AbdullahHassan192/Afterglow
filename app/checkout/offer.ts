export const weddingEdition = {
  name: "Guestpaper Wedding Edition",
  code: "wedding-edition",
  amount: 3900,
  currency: "usd",
} as const;

export const editionPrice = "$" + weddingEdition.amount / 100;

export type CheckoutState = "ready" | "pending" | "paid" | "unavailable";
