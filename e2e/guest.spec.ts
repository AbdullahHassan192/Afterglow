import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("the homepage shows the wall, newspaper, and photo archive at phone widths", async ({ page, request }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  for (const city of ["lahore", "tuscany", "brooklyn"]) {
    const response = await request.get("/api/sample/" + city);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A newspaper to keep");
  await page.getByRole("link", { name: "See a sample newspaper" }).click();
  await expect(page).toHaveURL(/#samples$/);
  await expect(page.getByRole("heading", { name: "The full photo album too" })).toBeVisible();
  const cover = page.getByRole("article", { name: "Sample newspaper cover" });
  await expect(cover).toHaveClass(/classic/);
  await page.getByRole("button", { name: "Garden", exact: true }).click();
  await expect(cover).toHaveClass(/garden/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const nav = page.getByRole("navigation", { name: "Explore Guestpaper" });
  const pricingLink = await nav.getByRole("link", { name: "Pricing" }).boundingBox();
  const accountLink = await page.getByRole("link", { name: "My weddings" }).boundingBox();
  expect(accountLink!.x - (pricingLink!.x + pricingLink!.width)).toBeGreaterThanOrEqual(6);
  await nav.getByRole("link", { name: "Demo", exact: true }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole("button", { name: "Try the live demo" })).toBeVisible();
  await nav.getByRole("link", { name: "Sample editions" }).click();
  await expect(page).toHaveURL(/\/examples$/);
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Open the sample PDF" })).toHaveCount(3);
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
  await expect(page.getByText("Test checkout. You won’t be charged.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Back to pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
});

test("the live demo follows one photo from guest to venue screen to newspaper", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Venue screen preview" }).getByRole("img")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "See a sample newspaper" })).toHaveAttribute("href", "#samples");
  const launch = page.getByRole("button", { name: "Try the live demo" });
  await launch.click();
  const demo = page.getByRole("dialog");
  const caption = demo.getByRole("textbox", { name: /Caption/ });
  await expect(caption).toHaveValue("Grandma steals the dance floor");
  await demo.getByRole("radio", { name: "The courtyard lights up" }).check();
  await expect(caption).toHaveValue("The courtyard lights up");
  await caption.fill("The last dance under the lights");
  await demo.getByRole("button", { name: "Send for review" }).click();
  await expect(demo.getByRole("heading", { name: "Sent for review" })).toBeFocused();
  await expect(demo.getByRole("img", { name: /courtyard/ })).toBeVisible();
  await expect(demo.getByText("The last dance under the lights")).toBeVisible();
  await expect(demo.getByRole("region", { name: "Venue screen", exact: true })).toHaveCount(0);

  await demo.getByRole("button", { name: "Show on screen" }).click();
  const wall = demo.getByRole("region", { name: "Venue screen", exact: true });
  await expect(demo.getByRole("heading", { name: "Your photo is on screen" })).toBeFocused();
  await expect(wall.getByRole("img")).toHaveCount(3);
  const approvedPhoto = wall.getByRole("img", { name: /courtyard/ });
  await expect(approvedPhoto).toBeVisible();
  await expect.poll(() => approvedPhoto.evaluate((photo: HTMLImageElement) => photo.naturalWidth)).toBeGreaterThan(0);
  await expect(wall.getByText("The last dance under the lights")).toBeVisible();
  await demo.getByRole("button", { name: "See it in the newspaper" }).click();
  await expect(demo.getByRole("heading", { name: "Your photo in the newspaper" })).toBeFocused();
  const paper = demo.getByRole("article", { name: "Sample newspaper cover" });
  await expect(paper.getByRole("img", { name: "The courtyard lights up" })).toBeVisible();
  await expect(paper.getByText("The last dance under the lights")).toBeVisible();
  await demo.getByRole("button", { name: "Garden", exact: true }).click();
  await expect(paper).toHaveClass(/garden/);
  await expect(demo.getByRole("link", { name: "Open the sample PDF" })).toHaveAttribute("href", "/api/sample/lahore");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await demo.getByRole("button", { name: "Try another photo" }).click();
  await expect(demo.getByRole("heading", { name: "Share a photo" })).toBeFocused();
  await caption.clear();
  await demo.getByRole("button", { name: "Send for review" }).click();
  await demo.getByRole("button", { name: "Show on screen" }).click();
  await expect(wall.getByRole("img", { name: /dance floor/ })).toBeVisible();
  await expect(wall.getByText("Grandma steals the dance floor")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(launch).toBeFocused();
  await launch.click();
  await expect(caption).toHaveValue("Grandma steals the dance floor");
});

test("the homepage newspaper editor downloads a customized A4 sample without signing in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Make a sample newspaper" }).click();
  const proof = page.getByRole("dialog", { name: "Make a sample newspaper" });
  await expect(proof.getByText("Page 1 of 4")).toBeVisible({ timeout: 25000 });
  const coverResponse = page.waitForResponse(response => response.url().endsWith("/api/sample/preview") && response.ok());
  await proof.getByLabel("Change the cover photo").selectOption("dance");
  const coverRequest = (await coverResponse).request();
  expect(coverRequest.headers().authorization).toBeUndefined();
  expect(coverRequest.postDataJSON().order).toEqual(["dance"]);
  await proof.getByText("Newspaper name and messages").click();
  await proof.getByLabel("Newspaper name", { exact: true }).fill("The Courtyard Post");
  await proof.getByLabel("Add a sample message").fill("May there always be one more song.");
  await proof.getByRole("button", { name: "Update sample" }).click();
  await proof.getByText("Who’s more likely to…?").click();
  await proof.getByLabel("Question 1", { exact: true }).fill("Start the midnight dance?");
  await proof.getByLabel("Answer 1", { exact: true }).selectOption("second");
  await proof.getByRole("button", { name: "Update game" }).click();

  const download = page.waitForEvent("download");
  await proof.getByRole("link", { name: "Download the edition" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("The-Courtyard-Post.pdf");
  expect((await readFile((await file.path())!)).subarray(0, 5).toString()).toBe("%PDF-");
  const canvas = proof.getByRole("img", { name: "Print preview of page 1" });
  await expect(canvas).toHaveClass("");
  const ratio = await canvas.evaluate((element: HTMLCanvasElement) => element.height / element.width);
  expect(ratio).toBeCloseTo(Math.SQRT2, 2);
});

test("a lost receipt retries once, preserves a cover and stops soliciting stories at capacity", async ({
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
  await page.getByText("Send for review").click();
  await expect(page.getByRole("textbox", { name: /Caption/ })).toBeDisabled();
  await page.getByRole("button", { name: "Retry delivery" }).click();
  await expect(page.getByText("Sent for review")).toBeVisible();
  const auth = { Authorization: "Bearer " + room.editorToken };
  const inbox = await (await request.get("/api/demo", { headers: auth })).json();
  expect(inbox.stories).toHaveLength(1);
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Save a keepsake" }).click();
  const save = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download keepsake" }).click();
  const png = await readFile(await (await save).path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  await page.getByText("Share another photo").click();
  await page.getByText(/Photos on this device/).click();
  await page.getByRole("button", { name: "One last song turns into five" }).last().click();
  await expect(page.getByText("Back to current story")).toBeVisible();
  await page.getByText("Back to current story").click();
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
  await expect(page.getByText(/This newspaper is full/)).toBeVisible();
  await page.locator(".guest-samples button").first().click();
  await expect(page.getByText("Send for review")).toHaveCount(0);
  await page.getByRole("button", { name: "Save a keepsake" }).click();
  await expect(page.getByRole("button", { name: "Download keepsake" })).toBeEnabled();
});
