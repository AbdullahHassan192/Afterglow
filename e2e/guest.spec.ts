import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("sample PDFs, order summary and the guest editor work at phone widths", async ({ page, request }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  for (const city of ["lahore", "tuscany", "brooklyn"]) {
    const response = await request.get("/api/sample/" + city);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  await page.getByRole("button", { name: "Try a guest story", exact: true }).click();
  await expect(page.getByLabel("Byline")).toHaveValue("Zara");
  await expect(page.getByLabel("Headline")).toHaveValue("Grandma steals the dance floor");
  const save = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save my front page" }).click();
  const png = await readFile(await (await save).path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.keyboard.press("Escape");
  await expect(page.locator("#pricing")).not.toContainText(/test mode|test card|test checkout/i);
  await page.getByText("Preview checkout").click();
  await expect(page.getByText("US $39")).toBeVisible();
  await expect(page.getByText("Test checkout. You won’t be charged.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Back to pricing" }).click();
  await expect(page).toHaveURL(/#pricing$/);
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
  await page.getByText("Send to the editors").click();
  await expect(page.getByLabel("Headline")).toBeDisabled();
  await page.getByRole("button", { name: "Retry delivery" }).click();
  await expect(page.getByText("Story sent")).toBeVisible();
  const auth = { Authorization: "Bearer " + room.editorToken };
  const inbox = await (await request.get("/api/demo", { headers: auth })).json();
  expect(inbox.stories).toHaveLength(1);
  await page.getByText("Add another story").click();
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
  await expect(page.getByText("Send to the editors")).toHaveCount(0);
  await page.getByText("Preview and save my front page").click();
  await expect(page.getByRole("button", { name: "Save my front page" })).toBeEnabled();
});
