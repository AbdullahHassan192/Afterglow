import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.skip(!process.env.TEST_LIVE || !process.env.TEST_URL, "Start the app with Supabase and set TEST_LIVE and TEST_URL.");

// The /demo page and its two-device demo were removed. Port this to the rehearsal studio (first-run plan, section B).
test.fixme("a demo editor can preview and download an A4 keepsake page by page", async ({ page, request }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Try on two devices" }).click();
  await page.getByRole("button", { name: "Create sample QR code" }).click();
  const guest = page.getByLabel("Guest link", { exact: true });
  await expect(guest).toHaveValue(/^https?:.*\/join\//);
  const join = await guest.inputValue();
  const room = await page.evaluate(() => JSON.parse(sessionStorage.getItem("guestpaper:demo:lahore")!));
  const auth = { Authorization: "Bearer " + room.editorToken };
  const image = await readFile("public/weddings/dance.webp");
  for (const headline of ["An approved dance", "A pending story for review"]) {
    const result = await request.post(join.replace("/join/", "/api/join/"), { multipart: {
      requestId: crypto.randomUUID(), headline, caption: "Everyone joined in.", byline: "Zara", crop: "30",
      photo: { name: "dance.webp", mimeType: "image/webp", buffer: image },
    } });
    expect(result.status()).toBe(200);
  }
  const inbox = await request.get("/api/demo", { headers: auth });
  const item = (await inbox.json()).stories.find((story: { headline: string }) => story.headline === "An approved dance");
  const approved = await request.patch("/api/demo", { headers: auth, data: { ...item, action: "approve" } });
  expect(approved.status()).toBe(204);
  const guestPrint = await request.post("/api/edition", {
    headers: { Authorization: "Bearer " + room.readerToken }, data: { demo: true },
  });
  expect(guestPrint.status()).toBe(404);

  await page.getByRole("button", { name: "Preview PDF" }).click();
  const preview = page.getByRole("dialog", { name: "Print preview" });
  await expect(preview.getByText("Page 1 of 2")).toBeVisible({ timeout: 25000 });
  const canvas = preview.locator("canvas:not(.sr-only)");
  await expect(canvas).toHaveAttribute("aria-label", "Print preview of page 1");
  const aspect = await canvas.evaluate((page: HTMLCanvasElement) => page.height / page.width);
  expect(aspect).toBeCloseTo(Math.sqrt(2), 2);
  await preview.getByRole("button", { name: "Next" }).click();
  await expect(preview.getByText("Page 2 of 2")).toBeVisible();
  await expect(canvas).toHaveAttribute("aria-label", "Print preview of page 2");
  const downloadPromise = page.waitForEvent("download");
  await preview.getByRole("link", { name: "Download the edition" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("The-Wedding-Times.pdf");
  const pdf = await readFile((await download.path())!);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await preview.getByRole("button",{name:/Garden/}).click();
  await expect(preview.getByText("Page 1 of 2")).toBeVisible({timeout:20000});
  await preview.getByLabel("Black & white photos").check();
  await expect(preview.getByText("Page 1 of 2")).toBeVisible({timeout:20000});
  await preview.getByLabel("One story per page").check();
  await expect(preview.getByText("Page 1 of 2")).toBeVisible({timeout:20000});
  const removed = await request.patch("/api/demo", { headers: auth, data: { ...item, revision: item.revision + 1, action: "remove" } });
  expect(removed.status()).toBe(204);
  await preview.getByRole("button", { name: "Refresh preview" }).click();
  await expect(preview.getByText("Page 1 of 1")).toBeVisible({ timeout: 25000 });
  await preview.getByText("Who’s more likely to…?").click();
  await preview.getByRole("button", { name: "Add a question" }).click();
  await preview.getByLabel("Question 1", { exact: true }).fill("Remember the first dance song?");
  await preview.getByRole("combobox", { name: "Answer 1", exact: true }).click();
  await page.getByRole("option", { name: "Ali", exact: true }).click();
  await preview.getByRole("button", { name: "Update game" }).click();
  await expect(preview.getByText("Page 1 of 2")).toBeVisible({ timeout: 20000 });
  await preview.getByRole("button", { name: "Close print preview" }).click();
  await expect(page.getByRole("region", { name: "Review submissions" })).toBeVisible();
});
