import { expect, test } from "@playwright/test";
import { choose } from "./choose";
import { unzipSync } from "fflate";

test("rehearse a wedding without an account", async ({ page, browser, request }) => {
  test.skip(!process.env.TEST_LIVE || !process.env.TEST_URL, "Requires a hosted Supabase test connection.");
  test.setTimeout(150000);
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const guest = await guestContext.newPage();
  const projector = await guestContext.newPage();
  try {
    await page.goto("/studio/new");
    await page.getByLabel("First partner").fill("Ava");
    await page.getByLabel("Second partner").fill("Kai");
    await page.getByRole("button", { name: /^Wedding date/ }).click();
    await page.getByLabel("Month").selectOption("May");
    await page.getByLabel("Year").selectOption("2027");
    await page.getByRole("button", { name: "Tuesday, 25 May 2027" }).click();
    await page.getByLabel("Newspaper title").fill("The Lakeside Times");
    const created = page.waitForResponse(
      (response) => response.url().endsWith("/api/rehearsal") && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Start my rehearsal" }).click();
    expect((await created).status()).toBe(201);
    await expect(page).toHaveURL(/\/studio\/rehearsal$/);
    await page.getByRole("button", { name: "I’ll explore" }).click();
    const nav = page.getByRole("navigation", { name: "Studio" });
    const open = (view: string) => nav.getByRole("button", { name: view, exact: true }).click();
    // Before → Details: the cover photo is added inside the studio, not on the start screen.
    await page.getByLabel("Add a cover photo").setInputFiles("public/weddings/tuscany.webp");
    await expect(page.getByAltText("Your cover photo")).toBeVisible();
    await page.getByLabel("Opening story").fill("We met by the lake in June.");
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Details saved.")).toBeVisible();
    await open("Table card");
    await expect(page.getByAltText("Rehearsal guest QR code")).toBeVisible();
    await page.getByRole("button", { name: "Customize table card" }).click();
    const card = page.getByRole("dialog", { name: "Table card" });
    await card.getByLabel("Newspaper name").fill("The Lakeside Table Edition");
    await card.getByLabel("Table name or number").fill("Table 4");
    await card.getByLabel("Add a card photo").setInputFiles("public/weddings/tuscany.webp");
    await expect(card.locator(".card-photo")).toBeVisible();
    await card.getByRole("button", { name: "Save card" }).click();
    await expect(card.getByText("Card saved.")).toBeVisible();
    await page.emulateMedia({ media: "print" });
    const printed = await page.pdf({ preferCSSPageSize: true });
    expect(printed.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    await page.emulateMedia({ media: "screen" });
    await card.getByRole("button", { name: "Close" }).click();
    const guestUrl = await page.getByLabel("Guest link").inputValue();
    await open("Guest page");
    await page.getByLabel("Guest welcome").fill("Leave a note for us by the lake.");
    await choose(page.getByRole("combobox", { name: "Theme", exact: true }), "garden");
    await page.getByLabel("Show cover photo").check();
    await page.getByLabel("Thank-you message").fill("Thanks for being part of our day.");
    await page.getByRole("button", { name: "Save guest page" }).click();
    await expect(page.getByText("Changes saved.")).toBeVisible();
    await open("Game");
    // Replace the two sample questions with the couple's own.
    await expect(page.getByLabel("Question 1")).toHaveValue("cry during the vows?");
    await page.getByRole("button", { name: "Remove", exact: true }).first().click();
    await page.getByRole("button", { name: "Remove", exact: true }).first().click();
    await page.getByRole("button", { name: "Add question" }).click();
    await page.getByLabel("Question 1").fill("Start dancing before dinner?");
    await page.getByRole("button", { name: "Kai · 0 votes" }).click();
    await page.getByRole("button", { name: "Save game" }).click();
    await expect(page.getByText("Guests can play on the invitation page.")).toBeVisible();

    await guest.goto(guestUrl);
    await expect(guest.getByRole("heading", { name: "The Lakeside Times" })).toBeVisible();
    await expect(guest.getByText("Leave a note for us by the lake.")).toBeVisible();
    await expect(guest.locator(".guest-theme-garden .guest-banner")).toBeVisible();
    await guest.getByText("Read our story").click();
    await expect(guest.getByText("We met by the lake in June.")).toBeVisible();
    await guest.getByText("Play a game").click();
    await guest.getByRole("button", { name: "Ava", exact: true }).click();
    await expect(guest.getByText("Vote sent. You can change your answer.")).toBeVisible();
    await guest.getByRole("button", { name: "Kai", exact: true }).click();
    await expect(guest.getByRole("button", { name: "Kai", exact: true })).toHaveAttribute("aria-pressed", "true");
    await guest.locator("input[type=file]:not([capture])").setInputFiles("public/weddings/dance.webp");
    await guest.getByRole("textbox", { name: /Headline/ }).fill("The first dance by the lake");
    await guest
      .getByRole("textbox", { name: /Caption/ })
      .fill("The guests gathered by the lake for Ava and Kai's first dance.");
    await guest.getByRole("button", { name: "Send photo" }).click();
    await expect(guest.getByRole("heading", { name: "Photo sent" })).toBeVisible();
    await expect(guest.getByText("Thanks for being part of our day.")).toBeVisible();
    await guest.getByText("Leave a note for the couple", { exact: true }).click();
    await guest.getByLabel("Your message").fill("Keep dancing together.");
    await guest.getByRole("button", { name: "Send note" }).click();
    await expect(guest.getByText("Thanks for leaving us a note.")).toBeVisible();

    await nav.getByRole("button", { name: "During the reception" }).click();
    const screenUrl = await page.getByRole("link", { name: "Open projector" }).getAttribute("href");
    await page.getByText("More projector options").click();
    await page.getByLabel("Use custom layout").check();
    await page.getByLabel("Columns", { exact: true }).fill("3");
    await choose(page.getByRole("combobox", { name: "QR position", exact: true }), "left");
    await page.getByRole("button", { name: "Save projector layout" }).click();
    await expect(page.getByText("Changes saved.")).toBeVisible();
    await projector.goto(new URL(screenUrl!, page.url()).href);
    await expect(projector.locator(".venue-custom .qr-left")).toBeVisible();
    await expect(projector.getByRole("heading", { name: "The first dance by the lake" })).toHaveCount(0);
    await page.getByRole("button", { name: "View story The first dance by the lake" }).click();
    await page.getByRole("button", { name: "Show on screen" }).click();
    await expect(projector.getByRole("heading", { name: "The first dance by the lake" })).toBeVisible({
      timeout: 20000,
    });
    await page.getByRole("button", { name: "Approve for print" }).click();

    await page.keyboard.press("Escape");
    await nav.getByRole("button", { name: "After the wedding" }).click();
    await open("Album");
    await expect(
      page.locator(".album").getByRole("img", { name: "The first dance by the lake" }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: /Games 1/ }).click();
    await expect(page.getByText("Ava got 0 votes. Kai got 1. You chose Kai.")).toBeVisible();

    const archive = page.waitForResponse((response) => response.url().endsWith("/api/photos"));
    await page.getByRole("button", { name: "Download photos (.zip)" }).click();
    expect(Object.keys(unzipSync(await (await archive).body()))).toEqual([
      "Cover.jpg",
      "Guest photos/Photo-001.jpg",
    ]);

    await open("Share");
    const reader = await page.getByRole("link", { name: "Read online" }).getAttribute("href");
    await guest.goto(new URL(reader!, page.url()).href);
    await expect(guest.getByRole("heading", { name: "The first dance by the lake" })).toBeVisible();
    await expect(guest.getByText("Keep dancing together.")).toHaveCount(0);
    // After → Newspaper opens the editor in the page.
    await open("Newspaper");
    const editor = page.getByRole("region", { name: "Newspaper editor" });
    await expect(editor.locator(".desk-preview .original-cover")).toContainText("The Lakeside Times");
    await editor.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(editor.locator(".desk-preview")).toContainText("The first dance by the lake");
    await expect(editor.locator(".desk-preview .press-results table")).toContainText(
      "Start dancing before dinner?",
    );
    await editor.getByRole("button", { name: "+ Page", exact: true }).click();
    await editor.getByRole("button", { name: "Page 2", exact: true }).click();
    await editor.locator(".story-handle").filter({hasText:"The first dance by the lake"}).dragTo(
      editor.getByRole("button", {name:"Page 3",exact:true})
    );
    await expect(editor.locator(".desk-preview")).toContainText("The first dance by the lake");
    await editor.getByRole("button", { name: "Cover", exact: true }).click();
    await expect(editor.locator(".desk-preview .original-cover")).toContainText("The Lakeside Times");
    const draft = page.waitForResponse((response) => response.url().endsWith("/api/draft"));
    await page.getByRole("button", { name: "Draft new pages with AI" }).click();
    const result = await draft;
    if (process.env.TEST_GROQ) {
      expect(result.ok()).toBe(true);
      await expect(
        page.getByText("Draft pages added. Check the names and details before printing."),
      ).toBeVisible();
    } else {
      expect([200, 503]).toContain(result.status());
    }
    // Refreshing the host page opens the same rehearsal, on the same view, without a Supabase session.
    await page.reload();
    await expect(page.getByRole("region", { name: "Newspaper editor" })).toBeVisible();
    await page.getByRole("button", { name: "Go live: $39" }).first().click();
    await expect(page.getByLabel("Email address")).toBeVisible();

    const unauthorized = await request.get("/api/rehearsal");
    expect(unauthorized.status()).toBe(404);
  } finally {
    await guestContext.close();
  }
});
