import { test, expect } from "@playwright/test";

test.skip(!process.env.TEST_LIVE, "Requires a temporary Supabase room");

test("venue text fits, paused stories hold and a full room points to the reader", async ({ page, request }) => {
  test.setTimeout(90000);
  const { readerToken } = await (await request.post("/api/demo?sample=lahore")).json();
  const url = "/api/paper/" + readerToken;
  const edition = await (await request.get(url)).json();
  const story = {
    ...edition.opening,
    headline: "Everyone at table seven joined the happy couple for one final dance.",
    caption: "By the second song, the whole table had joined in. ".repeat(3),
    byline: "A friend at the seventh table",
  };
  edition.masthead = "The Fernández & O’Connor Wedding Chronicle";
  edition.stories = Array.from({ length: 7 }, (_, i) => ({ ...story, id: String(i) }));
  await page.route("**" + url, (route) => route.fulfill({ json: edition }));
  await page.goto("/screen/" + readerToken);
  const refresh = async () => {
    const response = page.waitForResponse((res) => res.url().endsWith(url));
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await response;
  };
  await refresh();
  for (const layout of ["broadsheet", "gallery", "album", "cinema", "single"]) {
    edition.screen_layout = layout;
    await refresh();
    await expect(page.locator(".venue-" + layout + " #story-0")).toBeVisible();
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() =>
          page.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll<HTMLElement>(".edition-article,.screen-body"),
            ].every((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1),
          ),
        )
        .toBe(true);
    }
  }
  edition.rotation_paused = true;
  await refresh();
  edition.stories.unshift({ ...story, id: "latest" });
  edition.availability = "full";
  await refresh();
  await expect(page.getByAltText("Newspaper QR code")).toBeVisible();
  await expect(page.locator("#story-0")).toBeVisible();
  edition.stories.splice(1, 1);
  await refresh();
  await expect(page.locator("#story-latest")).toBeVisible();
});
