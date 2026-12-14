export const weddingEdition = {
  name: "Guestpaper Wedding Edition",
  code: "wedding-edition",
  amount: 3900,
  currency: "usd",
  capacity: 200,
} as const;

export const editionPrice = "$" + weddingEdition.amount / 100;
export const editionBenefits = [
  `${weddingEdition.capacity} guest submissions across photos and messages`,
  "A live guest link and printable QR cards",
  "A live venue screen and a shareable online newspaper",
  "An unwatermarked A4 newspaper PDF",
] as const;

export type CheckoutState = "ready" | "pending" | "paid" | "unavailable";
