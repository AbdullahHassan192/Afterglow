import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("the homepage explains Afterglow and every main button starts a rehearsal, at phone widths", async ({ page, request }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  await expect(page.getByRole("heading",{level:1})).toContainText("Your wedding");
  await expect(page.getByRole("figure", { name: /Emma and James/ })).toContainText("Emma & James tie the knot");
  await expect(page.locator(".spread").getByText("Meher")).toHaveCount(0);
  const main = page.getByRole("main");
  await expect(main.locator("dialog")).toHaveCount(0);
  for (const link of await main.getByRole("link", { name: /Start a (free )?rehearsal/ }).all()) {
    await expect(link).toHaveAttribute("href", "/studio/new");
  }
  // Typed names show up in the newspaper and travel into the rehearsal.
  const hero = page.getByRole("form", { name: /Whose wedding/ });
  await hero.getByLabel("First partner").fill("Claire");
  await hero.getByLabel("Second partner").fill("Daniel");
  await expect(page.getByRole("figure", { name: /Claire and Daniel/ })).toContainText("The Claire & Daniel Times");
  await expect(page.getByRole("figure", { name: /Claire and Daniel/ })).toContainText("Claire & Daniel tie the knot");
  await expect(hero.getByRole("link", { name: "Start our rehearsal" })).toHaveAttribute("href", "/studio/new?one=Claire&two=Daniel");
  await expect(page.getByRole("region", { name: "Notes from guests at a sample wedding" })).toContainText("Grandpa Joe wants a rematch");
  await expect(page.getByRole("heading", { name: "One photo’s journey" })).toBeAttached();
  // Every photo near an Emma & James table card belongs to Emma & James.
  for (const src of await page.locator("#how img").evaluateAll((images) => images.map((image) => (image as HTMLImageElement).src)))
    expect(decodeURIComponent(src)).toContain("/weddings/sample/");
  const layouts = page.getByRole("group", { name: "Projector layout" });
  await expect(layouts.getByRole("button")).toHaveCount(5);
  await layouts.getByRole("button", { name: "Wedding album" }).click();
  await expect(layouts.getByRole("button", { name: "Wedding album" })).toHaveAttribute("aria-pressed", "true");
  // The sample newspapers live on /examples only.
  await expect(page.locator(".dispatches")).toHaveCount(0);
  const home = page.url();
  await page.goto("/examples");
  await expect(page.locator(".dispatches a").first()).toHaveAttribute("href", "/examples/brooklyn");
  await page.getByRole("button", { name: /Flip through Rae & James/ }).click();
  const book = page.getByRole("region", { name: /Rae & James/ });
  await expect(book).toContainText("Page 1 of 3");
  await book.getByRole("button", { name: "Next page" }).click();
  await expect(book).toContainText("Page 2 of 3");
  await expect(book).toContainText("One last song turns into five");
  await expect(book.getByRole("link", { name: "Read online" })).toHaveAttribute("href", "/examples/brooklyn");
  await book.getByRole("button", { name: "Back to all three" }).click();
  await expect(page.getByRole("button", { name: /Flip through Rae & James/ })).toBeFocused();
  await page.goto(home);
  await page.getByText("Do our guests need an app?").click();
  await expect(page.getByText(/without signing in/)).toBeVisible();
  await expect(page.getByText(/Rehearse free\. Go live for \$39 per wedding/)).toBeVisible();
  const homePlans = page.getByRole("region", { name: /Rehearse free/ });
  await expect(homePlans.getByText("Up to 200 photos and notes from your guests, in total")).toBeVisible();
  await expect(homePlans.getByText(/A rehearsal lasts 24 hours/)).toBeVisible();
  await expect(homePlans.getByRole("link", { name: "Start a rehearsal" }).last()).toHaveAttribute("href", "/studio/new");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  // On a phone the header is one row, with the links in a menu.
  const header = page.locator(".site-header");
  expect((await header.boundingBox())!.height).toBeLessThan(80);
  await header.locator(".site-menu summary").click();
  const menu = page.getByRole("navigation", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "Pricing" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "My weddings" })).toBeVisible();
  const demo = await request.get("/demo", { maxRedirects: 0 });
  expect(demo.status()).toBe(307);
  expect(demo.headers().location).toBe("/studio/new");
  await menu.getByRole("link", { name: "Examples" }).click();
  await expect(page).toHaveURL(/\/examples$/);
  // The same cards as the homepage: flip through in place, or read online.
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Read online" })).toHaveCount(3);
  await expect(page.getByRole("button", { name: /Flip through/ })).toHaveCount(3);
  await page.locator(".site-header .site-menu summary").click();
  await page.getByRole("navigation", { name: "Menu" }).getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByText("USD once per wedding")).toBeVisible();
  // The same plans as the homepage.
  await expect(page.getByText(/A rehearsal lasts 24 hours/)).toBeVisible();
  await expect(page.getByText("A download of every photo your guests send")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Start a rehearsal" }).first()).toBeVisible();
  await expect(page.locator('main a[href^="/checkout"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const footer = page.getByRole("navigation", { name: "Afterglow information" });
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
  await page.getByRole("button", { name: "Use photo" }).click();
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
