import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("the homepage explains Guestpaper and every main button starts the demo, at phone widths", async ({ page, request }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  for (const city of ["lahore", "tuscany", "brooklyn"]) {
    const response = await request.get("/api/sample/" + city);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  await expect(page.getByRole("heading",{level:1})).toContainText("Your wedding");
  await expect(page.getByRole("figure", { name: /Emma and James/ })).toContainText("Emma & James tie the knot");
  await expect(page.locator(".spread").getByText("Meher")).toHaveCount(0);
  const main = page.getByRole("main");
  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(main.locator("dialog")).toHaveCount(0);
  for (const link of await main.getByRole("link", { name: "Try the demo" }).all()) {
    await expect(link).toHaveAttribute("href", "/studio/new");
  }
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
  await expect(page.locator(".dispatches a").first()).toHaveAttribute("href", "/examples/brooklyn");
  await expect(page.getByText(/Rehearse free\. Go live for \$39 per wedding/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const nav = page.getByRole("navigation", { name: "Explore Guestpaper" });
  const pricingLink = await nav.getByRole("link", { name: "Pricing" }).boundingBox();
  const accountLink = await page.getByRole("link", { name: "My weddings" }).boundingBox();
  expect(accountLink!.x - (pricingLink!.x + pricingLink!.width)).toBeGreaterThanOrEqual(6);
  const demo = await request.get("/demo", { maxRedirects: 0 });
  expect(demo.status()).toBe(307);
  expect(demo.headers().location).toBe("/studio/new");
  await nav.getByRole("link", { name: "Examples" }).click();
  await expect(page).toHaveURL(/\/examples$/);
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Read online" })).toHaveCount(3);
  await nav.getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByText("USD once per wedding")).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a rehearsal" })).toBeVisible();
  await expect(page.locator('main a[href^="/checkout"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const footer = page.getByRole("navigation", { name: "Guestpaper information" });
  await footer.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Retention and removal" })).toBeVisible();
  await footer.getByRole("link", { name: "Help" }).click();
  await expect(page.getByRole("heading", { name: "For guests" })).toBeVisible();
  await page.goto("/checkout");
  await expect(page.getByText("US $39")).toBeVisible();
  await page.getByRole("link", { name: "Back to pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
});

test("a lost receipt retries once, preserves a receipt and stops soliciting stories at capacity", async ({
  page,
  request,
}) => {
  test.skip(!process.env.TEST_LIVE, "Requires Supabase");
  test.setTimeout(90000);
  const room = await (await request.post("/api/demo?sample=brooklyn")).json();
  const endpoint = "/api/join/" + room.joinToken;
  await page.setViewportSize({ width: 360, height: 740 });
  let drop = true;
  await page.route("**" + endpoint, async (route) => {
    if (drop && route.request().method() === "POST") {
      drop = false;
      const reply = await route.fetch();
      expect(reply.ok()).toBe(true);
      return route.abort();
    }
    await route.continue();
  });
  await page.goto("/join/" + room.joinToken);
  await page.getByText("One last song turns into five").click();
  await page.getByText("Send photo").click();
  await expect(page.getByRole("textbox", { name: /Caption/ })).toBeDisabled();
  await page.getByRole("button", { name: "Retry delivery" }).click();
  await expect(page.getByText("Photo sent")).toBeVisible();
  const auth = { Authorization: "Bearer " + room.editorToken };
  const inbox = await (await request.get("/api/demo", { headers: auth })).json();
  expect(inbox.stories).toHaveLength(1);
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("button",{name:/keepsake/i})).toHaveCount(0);
  await page.getByText("Share another photo").click();
  const buffer = await readFile("public/weddings/friends.webp");
  for (let i = 0; i < 4; i++) {
    const response = await request.post(endpoint, {
      multipart: {
        requestId: crypto.randomUUID(),
        headline: "Brooklyn at dusk",
        caption: "",
        byline: "",
        crop: "50",
        photo: { name: "friends.webp", mimeType: "image/webp", buffer },
      },
    });
    expect(response.status()).toBe(200);
  }
  await page.reload();
  await expect(page.getByText(/reached their submission limit/)).toBeVisible();
  await expect(page.locator(".guest-samples")).toHaveCount(0);
  await expect(page.getByText("Send photo")).toHaveCount(0);
});
