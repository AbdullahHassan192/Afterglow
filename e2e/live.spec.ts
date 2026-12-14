import { expect, test } from "@playwright/test";

test.skip(!process.env.TEST_LIVE || !process.env.TEST_URL, "Start the app with Supabase and set TEST_LIVE and TEST_URL.");

test("a phone submission reaches the reader and projector only after approval", async ({ browser, page, request }) => {
  test.setTimeout(90000);
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const projector = await browser.newContext({ viewport: { width: 1536, height: 864 } });
  try {
    await page.goto("/demo");
    await page.getByRole("button", { name: "Try on two devices" }).click();
    await page.getByRole("button", { name: "Create sample QR code" }).click();
    const guestLink = page.getByLabel("Guest link", { exact: true });
    await expect(guestLink).toHaveValue(/^https?:.*\/join\//);
    const join = await guestLink.inputValue();
    await page.getByRole("radio", { name: "Photo gallery" }).check();
    const screen = await projector.newPage();
    const broadcasts: string[] = [];
    screen.on("websocket", socket => socket.on("framereceived", frame => {
      if (String(frame.payload).includes("changed")) broadcasts.push(String(frame.payload));
    }));
    await screen.goto(new URL((await page.getByRole("link", { name: "Open venue screen" }).getAttribute("href"))!, page.url()).href);
    await expect(screen.getByRole("heading", { name: "Meher & Ali tie the knot" })).toBeVisible();
    await expect(screen.locator(".venue-gallery .projection")).toBeVisible();
    const qr = screen.getByAltText("Guest join QR code");
    await expect(qr).toBeVisible();
    const qrSource = await qr.getAttribute("src");
    const qrLink = (await qr.locator("..").getAttribute("href"))!;
    expect(new URL(qrLink, screen.url()).pathname).toBe(new URL(join).pathname);

    const guest = await phone.newPage();
    await guest.goto(join);
    await guest.getByRole("button", { name: "Grandma steals the dance floor" }).click();
    await guest.getByRole("textbox", { name: /Caption/ }).fill("The best man joins the dance");
    await guest.getByRole("button", { name: "Send for review" }).click();
    await expect(guest.getByRole("heading", { name: "Sent for review" })).toBeVisible();
    await guest.getByRole("link", { name: "Read the newspaper" }).click();
    await expect(guest.getByRole("heading", { name: "Meher & Ali tie the knot" })).toBeVisible();

    const inbox = page.getByRole("region", { name: "Review submissions" });
    const review = inbox.getByRole("button", { name: "View story The best man joins the dance" });
    await expect(review).toBeVisible({ timeout: 10000 });
    const readerToken = new URL(guest.url()).pathname.split("/").at(-1);
    const path = "/api/paper/" + readerToken;
    const { editorToken } = await page.evaluate(() => JSON.parse(sessionStorage.getItem("guestpaper:demo:lahore")!));
    const editor = await request.get("/api/demo", { headers: { Authorization: "Bearer " + editorToken } });
    const first = (await editor.json()).stories[0];
    const photo = path + "/photo/" + first.id;
    expect((await request.get(photo)).status()).toBe(404);
    expect((await (await request.get(path)).json()).stories).toEqual([]);
    expect((await request.get("/api/demo", { headers: { Authorization: "Bearer " + readerToken } })).status()).toBe(404);
    await expect(screen.getByRole("heading", { name: "The best man joins the dance" })).toHaveCount(0);

    await review.click();
    await page.getByRole("dialog", { name: "The best man joins the dance" }).getByLabel("Headline").fill("The best man learns a new step");
    await page.getByRole("button", { name: "Show on screen" }).click();
    await expect(inbox.getByText("Photo is on screen.")).toBeVisible();
    await expect(qr).toHaveAttribute("src", qrSource!);
    await expect(screen.getByRole("heading", { level: 2, name: "The best man learns a new step" })).toBeVisible();
    await expect(guest.getByRole("heading", { level: 2, name: "The best man learns a new step" })).toBeVisible();
    await guest.getByRole("button",{name:"Photo gallery",exact:true}).click();
    await expect(guest.getByRole("region",{name:"Photo gallery"}).getByAltText("The best man learns a new step")).toBeVisible();
    await guest.getByRole("button",{name:"Newspaper",exact:true}).click();
    await expect.poll(() => broadcasts.length).toBeGreaterThan(0);
    expect((await request.get(photo)).status()).toBe(200);
    const mobileFits = await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(mobileFits).toBe(true);
    if (process.env.TEST_SCREENSHOT) await screen.screenshot({ path: process.env.TEST_SCREENSHOT });

    const settings = page.getByRole("region", { name: "Screen" });
    await settings.getByRole("radio", { name: "Single story" }).check();
    await expect(screen.getByRole("heading", { name: "Meher & Ali tie the knot" })).toHaveCount(0);
    await settings.getByRole("button", { name: "Pause rotation" }).click();
    await expect(settings.getByRole("button", { name: "Resume rotation" })).toBeVisible();
    await expect(qr).toHaveAttribute("src", qrSource!);
    await settings.getByRole("button", { name: "Resume rotation" }).click();
    await expect(screen.getByRole("heading", { name: "Meher & Ali tie the knot" })).toBeVisible({ timeout: 17000 });

    await projector.setOffline(true);
    await expect(screen.getByText("Reconnecting…")).toBeVisible({ timeout: 20000 });
    await expect(screen.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(qr).toHaveAttribute("src", qrSource!);
    await page.getByRole("button", { name: "Published 1" }).click();
    await page.getByRole("button", { name: "View story The best man learns a new step" }).click();
    page.once("dialog", native => native.accept());
    await page.getByRole("button", { name: "Take off screen" }).click();
    await expect(inbox.getByText("Photo taken off screen.")).toBeVisible({ timeout:15000 });
    expect((await request.get(photo)).status()).toBe(404);
    await expect(guest.getByRole("heading", { name: "The best man learns a new step" })).toHaveCount(0);
    await settings.getByRole("radio", { name: "Multi-story broadsheet" }).check();
    await projector.setOffline(false);
    await expect(screen.getByText("Reconnecting…")).toHaveCount(0);
    await expect(screen.getByRole("heading", { name: "Meher & Ali tie the knot" })).toBeVisible();
    await expect(screen.getByRole("heading", { name: "The best man learns a new step" })).toHaveCount(0);
    await expect(qr).toHaveAttribute("src", qrSource!);
  } finally {
    await phone.close();
    await projector.close();
  }
});
