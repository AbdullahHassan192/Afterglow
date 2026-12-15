import { expect, test, type Page } from "@playwright/test";

// The rehearsal studio's onboarding checklist, against a mocked rehearsal API.
const weddingId = crypto.randomUUID();
const roomId = crypto.randomUUID();
const sample = (id: string, status: string, headline: string, photo: string) => ({
  id, status, headline, caption: "", byline: "Lucy", revision: 1, sample: true,
  created_at: "2027-01-01T10:00:00Z", photo: "/weddings/sample/" + photo + ".webp",
});

function rehearsal() {
  return {
    wedding: {
      id: weddingId, partner_one: "Emma", partner_two: "James", wedding_date: "2027-06-14", publication: null,
      venue: "", opening_story: "", editor_note: "", cover_path: null, crop: 50, revision: 1, access_level: "rehearsal",
    },
    room: {
      id: roomId, join_token: crypto.randomUUID(), reader_token: crypto.randomUUID(),
      expires_at: new Date(Date.now() + 864e5).toISOString(), open: true, guest_style: {}, projector_style: {},
      screen_interval: 12, screen_scene: "stories", capacity: 5, show_samples: true, tallies: {},
      questions: [{ id: crypto.randomUUID(), prompt: "cry during the vows?", answer: "first" }],
      sample_tallies: {},
    },
    inbox: {
      capacity: 5, noteCapacity: 3, readerToken: "reader",
      screen: { screen_layout: "single", rotation_paused: false, screen_count: 3, auto_approve: false },
      stories: [sample("s1", "pending", "The cake survives (barely)", "cake"), sample("s2", "approved", "Vows", "vows")],
    },
  };
}

async function openRehearsal(page: Page, hash = "") {
  let state = rehearsal();
  await page.addInitScript(() => { window.print = () => {}; });
  await page.route(/\/(auth|rest|storage|realtime)\/v1\//, (route) => route.abort());
  await page.route("**/screen/**", (route) => route.fulfill({ body: "<p>Venue screen</p>", contentType: "text/html" }));
  await page.route("**/api/rehearsal", async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: state });
    const body = request.postDataJSON();
    if (body.action === "welcome") state.wedding = { ...state.wedding, editor_note: body.note, opening_story: body.opening };
    if (body.action === "game") state.room = { ...state.room, questions: body.questions };
    if (body.action === "details") {
      const { action: _, ...details } = body;
      state.wedding = { ...state.wedding, ...details, publication: details.publication || null };
    }
    if (body.action === "timing") state.room = { ...state.room, screen_interval: body.seconds };
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/demo", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action === "approve")
      state.inbox.stories = state.inbox.stories.map((story) => (story.id === body.id ? { ...story, status: "approved" } : story));
    if (body.action === "layout") state.inbox.screen = { ...state.inbox.screen, screen_layout: body.layout };
    return route.fulfill({ json: {} });
  });
  await page.goto("/help");
  await page.evaluate(
    ([weddingId]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("keyval-store");
        open.onupgradeneeded = () => open.result.createObjectStore("keyval");
        open.onsuccess = () => {
          const write = open.result.transaction("keyval", "readwrite");
          write.objectStore("keyval").put(
            { weddingId, editor: "editor-key", expiresAt: new Date(Date.now() + 864e5).toISOString() },
            "guestpaper:open-rehearsal",
          );
          write.oncomplete = () => resolve();
          write.onerror = () => reject(write.error);
        };
      }),
    [weddingId],
  );
  await page.goto("/studio/rehearsal" + hash);
  return {
    // A guest sends a real photo from their phone.
    guestSends: () => {
      state.inbox.stories = [
        { ...sample("mine", "pending", "Hello from my phone", "rings"), sample: false, byline: "Emma" },
        ...state.inbox.stories,
      ];
    },
    reset: () => { state = rehearsal(); },
  };
}

test("the checklist walks a new couple through every studio section", async ({ page }) => {
  test.setTimeout(90000);
  const api = await openRehearsal(page);

  const welcome = page.getByRole("dialog", { name: "This is Emma & James’s rehearsal" });
  await expect(welcome).toBeVisible();
  await welcome.getByRole("button", { name: "Start tour" }).click();

  const checklist = page.getByRole("complementary", { name: "Rehearsal checklist" });
  await expect(checklist.getByText("0 of 9 done")).toBeVisible();
  const pointer = page.getByRole("dialog", { name: "Add your cover photo and opening story" });
  await expect(pointer).toBeVisible();
  await expect(pointer.getByText("Step 1 of 9")).toBeVisible();
  await expect(page.locator(".tour-spotlight")).toBeVisible();

  // Next moves the pointer without ticking anything off.
  await pointer.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Customize your table card" })).toBeVisible();
  await expect(checklist.getByText("0 of 9 done")).toBeVisible();

  // Before → Details: saving an opening story ticks step 1 from the data. Names can change too.
  await checklist.getByRole("button", { name: "Show me: Add your cover photo and opening story" }).click();
  await expect(page).toHaveURL(/#details$/);
  await page.getByRole("textbox", { name: "Second partner" }).fill("Jamie");
  await page.getByRole("textbox", { name: "Opening story" }).fill("We met at a friend's barbecue.");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(checklist.getByText("1 of 9 done")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Emma & Jamie" })).toBeVisible();

  // The table card is saved and printed in its own dialog.
  await checklist.getByRole("button", { name: "Show me: Customize your table card" }).click();
  await page.getByRole("button", { name: "Customize table card" }).click();
  const card = page.getByRole("dialog", { name: "Table card" });
  await card.getByRole("button", { name: "Save card" }).click();
  await card.getByRole("button", { name: "Print or save PDF" }).click();
  await card.getByRole("button", { name: "Close" }).click();
  await expect(checklist.getByText("3 of 9 done")).toBeVisible();

  // The pointer moved on to the guest page, where the welcome sits beside a phone preview.
  await expect(page.getByRole("dialog", { name: "Write what guests see" })).toBeVisible();
  await expect(page).toHaveURL(/#guest$/);
  await page.getByRole("textbox", { name: "Guest welcome" }).fill("Send us your best dance floor shot!");
  await expect(page.getByLabel("Guest page preview")).toContainText("Send us your best dance floor shot!");
  await page.getByRole("button", { name: "Save guest page" }).click();
  await expect(checklist.getByText("4 of 9 done")).toBeVisible();

  // The sample game doesn't count. Their own question does.
  await expect(page.getByRole("dialog", { name: "Add a game question" })).toBeVisible();
  await page.getByRole("textbox", { name: "Question 1" }).fill("forget the rings?");
  await page.getByRole("button", { name: "Save game" }).click();
  await expect(checklist.getByText("5 of 9 done")).toBeVisible();

  // Be a guest: the pointer waits on the QR code, then jumps to review when the photo arrives.
  await checklist.getByRole("button", { name: "Show me: Be a guest: send a photo" }).click();
  await expect(page.getByRole("dialog", { name: "Be a guest: send a photo" })).toBeVisible();
  api.guestSends();
  const approve = page.getByRole("dialog", { name: "Approve your photo" });
  await expect(approve).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("button", { name: "During the reception" })).toHaveAttribute("aria-current", "true");
  // Review on the left, projector on the right, on one screen.
  await expect(page.getByRole("heading", { name: "Projector", exact: true })).toBeVisible();
  const yours = page.locator('[data-tour="your-photo"]');
  await expect(yours).toContainText("Hello from my phone");
  await expect(page.locator(".invite-stories li").first()).toHaveAttribute("data-tour", "your-photo");

  await yours.getByRole("button").click();
  await page.getByRole("button", { name: "Show on screen" }).click();
  await expect(checklist.getByText("7 of 9 done")).toBeVisible();
  // The review moves on to the next pending item. The pointer waits until it's closed.
  await expect(page.getByRole("dialog", { name: "The cake survives (barely)" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "See it on the projector" })).toBeHidden();
  await page.keyboard.press("Escape");

  // The projector step needs the venue screen opened and a new layout.
  await expect(page.getByRole("dialog", { name: "See it on the projector" })).toBeVisible();
  const screen = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open projector" }).click();
  await (await screen).close();
  await expect(checklist.getByText("7 of 9 done")).toBeVisible();
  // Slide duration is an everyday control; photos per slide and the custom layout wait under More.
  await expect(page.getByRole("combobox", { name: "Slide duration" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Custom projector layout" })).toBeHidden();
  await page.getByText("More projector options").click();
  await expect(page.getByRole("heading", { name: "Custom projector layout" })).toBeVisible();
  await page.getByRole("radio", { name: /Cinema/ }).check();
  await expect(checklist.getByText("8 of 9 done")).toBeVisible();

  // After → Newspaper opens the editor in the page. One edit finishes the checklist.
  await expect(page.getByRole("dialog", { name: "Build your newspaper" })).toBeVisible();
  await expect(page).toHaveURL(/#newspaper$/);
  const editor = page.getByRole("region", { name: "Newspaper editor" });
  await editor.getByRole("button", { name: "Page 2" }).click();
  await editor.getByRole("textbox", { name: "Newspaper name" }).fill("The Barn Gazette");
  await expect(checklist.getByText("9 of 9 done")).toBeVisible();
  await expect(checklist.getByRole("button", { name: "Go live: $39" })).toBeVisible();

  // Printing gives only the newspaper's A4 pages, not the studio around it.
  await page.emulateMedia({ media: "print" });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  await page.emulateMedia({ media: "screen" });
  const pages = pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
  const sheets = await editor.locator(".print-run .sheet-holder").count();
  expect(pages).toBe(sheets);

  // Collapsing keeps a pill, and progress survives a reload without the welcome again.
  await checklist.getByRole("button", { name: "Hide" }).click();
  await expect(checklist.getByRole("button", { name: /9 of 9/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Rehearsal checklist" }).getByRole("button", { name: /9 of 9/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Newspaper editor" })).toBeVisible();
  await expect(welcome).toBeHidden();
});

test("I'll explore skips the tour and folds the checklist into the pill", async ({ page }) => {
  await openRehearsal(page);
  await page.getByRole("button", { name: "I’ll explore" }).click();
  await expect(page.locator(".tour-caption")).toHaveCount(0);
  const checklist = page.getByRole("complementary", { name: "Rehearsal checklist" });
  await expect(checklist.locator(".tour-panel")).toHaveCount(0);
  await checklist.getByRole("button", { name: /0 of 9/ }).click();
  await expect(checklist.getByText("0 of 9 done")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Go live: \$39/ }).first()).toBeVisible();
});

test("the studio follows the wedding day, and old links still open the right place", async ({ page }) => {
  await openRehearsal(page, "#inbox");
  await page.getByRole("button", { name: "I’ll explore" }).click();
  const nav = page.getByRole("navigation", { name: "Studio" });
  await expect(nav.getByRole("button", { name: "During the reception" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { name: "Review photos & notes" })).toBeVisible();

  await nav.getByRole("button", { name: "Before the wedding" }).click();
  await expect(page).toHaveURL(/#details$/);
  for (const view of ["Details", "Table card", "Guest page", "Game"])
    await expect(nav.getByRole("button", { name: view, exact: true })).toBeVisible();
  await nav.getByRole("button", { name: "After the wedding" }).click();
  for (const view of ["Newspaper", "Album", "Share"])
    await expect(nav.getByRole("button", { name: view, exact: true })).toBeVisible();
  await nav.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copy newspaper link" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Read online" })).toBeVisible();

  // The header: a rehearsal badge, a readable expiry and one Go live button.
  await expect(page.getByText("Rehearsal", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/expires (today|tomorrow) at/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Go live: $39" }).first()).toBeVisible();
});

test("Go live on the pricing page continues from this browser's rehearsal", async ({ page }) => {
  await openRehearsal(page);
  await page.getByRole("button", { name: "I’ll explore" }).click();
  await page.goto("/pricing");
  const goLive = page.getByRole("main").getByRole("link", { name: "Go live: $39" });
  await expect(goLive).toHaveAttribute("href", "/studio/rehearsal?go-live");
  await goLive.click();
  // Not signed in, so the studio asks to save the wedding to an account before checkout.
  await expect(page.getByRole("dialog", { name: "Save your wedding" })).toBeVisible();
  await expect(page).toHaveURL(/\/studio\/rehearsal$/);
});
