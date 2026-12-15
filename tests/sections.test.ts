import { expect, test } from "vitest";
import { expiryLine, studioViews, viewFromHash } from "../app/studio/sections";

test("studio links open the right view, including links saved before the reorganization", () => {
  expect(viewFromHash("#card")).toBe("card");
  expect(viewFromHash("newspaper")).toBe("newspaper");
  expect(viewFromHash("#share")).toBe("newspaper");
  expect(viewFromHash("#album")).toBe("reception");
  expect(viewFromHash("#invite")).toBe("card");
  expect(viewFromHash("#inbox")).toBe("reception");
  expect(viewFromHash("#screen")).toBe("projector");
  expect(viewFromHash("#print")).toBe("newspaper");
  expect(viewFromHash("#nothing")).toBeUndefined();
  expect(viewFromHash("")).toBeUndefined();
});

test("the studio is one row of seven views in the order of the wedding", () => {
  expect(studioViews.map(([view]) => view)).toEqual(["details", "card", "guest", "game", "reception", "projector", "newspaper"]);
});

test("the rehearsal expiry reads as today, tomorrow or a date", () => {
  const now = new Date(2026, 11, 15, 22, 0);
  expect(expiryLine(new Date(2026, 11, 15, 23, 30).toISOString(), now, "en-US")).toBe("expires today at 11:30 PM");
  expect(expiryLine(new Date(2026, 11, 16, 1, 35).toISOString(), now, "en-US")).toBe("expires tomorrow at 1:35 AM");
  expect(expiryLine(new Date(2026, 11, 18, 9, 5).toISOString(), now, "en-US")).toBe("expires on Dec 18 at 9:05 AM");
  expect(expiryLine(new Date(2026, 11, 15, 21, 0).toISOString(), now, "en-US")).toBe("expired");
});
