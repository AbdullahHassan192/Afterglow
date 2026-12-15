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
    await page.getByLabel("Month", { exact: true }).selectOption("May");
    await page.getByLabel("Year", { exact: true }).selectOption("2027");
    await page.getByRole("button", { name: "Tuesday, 25 May 2027" }).click();
    await page.getByLabel("Newspaper title").fill("The Lakeside Times");
    const created = page.waitForResponse(
      (response) => response.url().endsWith("/api/rehearsal") && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Start a rehearsal" }).click();
    expect((await created).status()).toBe(201);
    await expect(page).toHaveURL(/\/studio\/rehearsal$/);
    await page.getByRole("button", { name: "I’ll explore" }).click();
    const nav = page.getByRole("navigation", { name: "Studio" });
    const open = (view: string) => nav.getByRole("button", { name: view, exact: true }).click();
    // Details: the cover photo is added inside the studio, not on the start screen.
    await open("Details");
    await page.getByLabel("Add a cover photo").setInputFiles("public/weddings/tuscany.webp");
    await expect(page.getByAltText("Your cover photo")).toBeVisible();
    await page.getByLabel("Opening story").fill("We met by the lake in June.");
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Details saved.")).toBeVisible();
    await open("Table card");
    await expect(page.locator(".card-stage").getByAltText("Guest QR code")).toBeVisible();
    await page.getByRole("button", { name: "Customize card" }).click();
    const card = page.getByRole("dialog", { name: "Table card" });
    // The card's name and date come from Details.
    await expect(card.locator(".card-masthead")).toContainText("The Lakeside Times");
    await expect(card.locator(".card-masthead")).toContainText("25 May 2027");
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
    const guestUrl = (await page.getByRole("link", { name: "Open guest page" }).getAttribute("href"))!;
    await open("Guest page");
    await page.getByLabel("Guest welcome").fill("Leave a note for us by the lake.");
    await choose(page.getByRole("combobox", { name: "Theme", exact: true }), "garden");
    await page.getByLabel("Show cover photo").check();
    await page.getByLabel("Thank-you message").fill("Thanks for being part of our day.");
    await page.getByRole("button", { name: "Save guest page" }).click();
    await expect(page.getByText("Changes saved.")).toBeVisible();
    await open("Game");
    // Replace the two sample questions with the couple's own.
    await expect(page.getByRole("textbox", { name: "Question 1" })).toHaveValue("cry during the vows?");
    await page.getByRole("button", { name: "Remove question" }).first().click();
    await page.getByRole("button", { name: "Remove question" }).first().click();
    await page.getByRole("button", { name: "Add question" }).click();
    await page.getByRole("textbox", { name: "Question 1" }).fill("Start dancing before dinner?");
    await page.getByRole("group", { name: "Your answer to question 1" }).getByRole("button", { name: "Kai" }).click();
    await page.getByRole("button", { name: "Save game" }).click();
    await expect(page.getByText("Game saved. Guests can play on the guest page.")).toBeVisible();

    await guest.goto(guestUrl);
    await expect(guest.getByRole("heading", { name: "The Lakeside Times" })).toBeVisible();
    await expect(guest.getByText("Leave a note for us by the lake.")).toBeVisible();
    await expect(guest.locator(".guest-theme-garden .guest-banner")).toBeVisible();
    await guest.getByText("Read our story").click();
    await expect(guest.getByText("We met by the lake in June.")).toBeVisible();
    await guest.getByRole("button", { name: "Play a game" }).click();
    await guest.getByRole("button", { name: "Ava", exact: true }).click();
    await expect(guest.getByText("Vote sent. You can change your answer.")).toBeVisible();
    await guest.getByRole("button", { name: "Kai", exact: true }).click();
    await expect(guest.getByRole("button", { name: "Kai", exact: true })).toHaveAttribute("aria-pressed", "true");
    await guest.getByRole("button", { name: "Back" }).click();
    await guest.locator("input[type=file]").setInputFiles("public/weddings/dance.webp");
    await guest.getByRole("dialog", { name: "Frame your photo" }).getByRole("button", { name: "Use photo" }).click();
    await guest
      .getByRole("textbox", { name: /Caption/ })
      .fill("The guests gathered by the lake for Ava and Kai's first dance.");
    await guest.getByRole("textbox", { name: /Headline/ }).fill("The first dance by the lake");
    await guest.getByRole("button", { name: "Send photo" }).click();
    await expect(guest.getByRole("heading", { name: "Photo sent" })).toBeVisible();
    await expect(guest.getByText("Thanks for being part of our day.")).toBeVisible();
    await guest.getByRole("button", { name: "Leave a note" }).click();
    await guest.getByLabel("Your message").fill("Keep dancing together.");
    await guest.getByRole("button", { name: "Send note" }).click();
    await expect(guest.getByText("Thanks for leaving us a note.")).toBeVisible();

    await open("Projector");
    const screenUrl = await page.getByRole("link", { name: "Open projector" }).getAttribute("href");
    await page.getByText("More projector options").click();
    await page.getByRole("button", { name: "Design a layout" }).click();
    await page.getByLabel("Use custom layout").check();
    await page.getByLabel("Columns", { exact: true }).fill("3");
    await choose(page.getByRole("combobox", { name: "QR position", exact: true }), "left");
    await page.getByRole("button", { name: "Save projector layout" }).click();
    await expect(page.getByText("Projector layout saved.")).toBeVisible();
    await projector.goto(new URL(screenUrl!, page.url()).href);
    await expect(projector.locator(".venue-custom .qr-left")).toBeVisible();
    await expect(projector.getByRole("heading", { name: "The first dance by the lake" })).toHaveCount(0);
    await open("Reception");
    await page.getByRole("button", { name: "View story The first dance by the lake" }).click();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(projector.getByRole("heading", { name: "The first dance by the lake" })).toBeVisible({
      timeout: 20000,
    });
    // The review moves on to the next pending item. Close it and approve the guest's note from the list.
    const review = page.locator("dialog.pending-story-dialog[open]");
    await expect(review).toBeVisible();
    await review.getByRole("button", { name: "Close" }).click();
    await expect(review).toHaveCount(0);
    await page.getByRole("button", { name: "View message from guest" }).first().click();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByText("Note approved for your newspaper.")).toBeVisible();
    if (await review.count()) await review.getByRole("button", { name: "Close" }).click();
    await expect(review).toHaveCount(0);
    // Every photo and note sits under All, the album that used to be its own view.
    await page.getByRole("button", { name: /^All/ }).click();
    await expect(page.getByRole("button", { name: "View story The first dance by the lake" })).toBeVisible();

    const archive = page.waitForResponse((response) => response.url().endsWith("/api/photos"));
    await page.getByRole("button", { name: "Download photos (.zip)" }).click();
    expect(Object.keys(unzipSync(await (await archive).body()))).toEqual([
      "Cover.jpg",
      "Guest photos/Photo-001.jpg",
    ]);

    await open("Game");
    await expect(page.getByText("Kai: 1 vote", { exact: true })).toBeVisible();

    await open("Newspaper");
    const reader = await page.getByRole("link", { name: "Open online newspaper" }).getAttribute("href");
    await guest.goto(new URL(reader!, page.url()).href);
    await expect(guest.getByRole("heading", { name: "The first dance by the lake" })).toBeVisible();
    await expect(guest.getByText("Keep dancing together.")).toHaveCount(0);
    // Newspaper opens the editor in the page.
    const editor = page.getByRole("region", { name: "Newspaper editor" });
    await expect(editor.locator(".desk-preview .original-cover")).toContainText("The Lakeside Times");
    await editor.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(editor.locator(".desk-preview")).toContainText("The first dance by the lake");
    // The game results close the last page.
    await editor.getByRole("group", { name: "Pages" }).getByRole("button").nth(-2).click();
    await expect(editor.locator(".desk-preview .press-results")).toContainText(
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
