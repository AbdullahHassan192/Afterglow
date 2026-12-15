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
            "afterglow:open-rehearsal",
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

test("the tour follows one photo from the couple's phone into the newspaper", async ({ page }) => {
  test.setTimeout(90000);
  const api = await openRehearsal(page);

  // The rehearsal opens on the table card and its QR code, not on a form.
  await expect(page).not.toHaveURL(/#details$/);
  await expect(page.getByRole("button", { name: "Customize card" })).toBeVisible();
  // No welcome dialog: the checklist sits under the tabs, and Show me opens a step's pointer.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const checklist = page.getByRole("complementary", { name: "Rehearsal checklist" });
  await expect(checklist.getByText("0 of 5 done")).toBeVisible();
  await expect(checklist.getByRole("region", { name: "Make it yours (optional)" })).toBeVisible();
  await checklist.getByRole("button", { name: "Show me: Pick a table card design" }).click();
  const pointer = page.getByRole("dialog", { name: "Pick a table card design" });
  await expect(pointer).toBeVisible();
  await expect(pointer.getByText("Step 1 of 5")).toBeVisible();
  await expect(page.locator(".tour-spotlight")).toBeVisible();

  // Next moves the pointer without ticking anything off.
  await pointer.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Be your own first guest" })).toBeVisible();
  await expect(checklist.getByText("0 of 5 done")).toBeVisible();

  // Step 1: saving a design is enough. Printing is optional and doesn't count.
  await checklist.getByRole("button", { name: "Show me: Pick a table card design" }).click();
  await page.getByRole("button", { name: "Customize card" }).click();
  const card = page.getByRole("dialog", { name: "Table card" });
  await card.getByRole("button", { name: "Garden" }).click();
  await card.getByRole("button", { name: "Save card" }).click();
  await card.getByRole("button", { name: "Close" }).click();
  await expect(checklist.getByText("1 of 5 done")).toBeVisible();

  // Step 2 waits on the QR code, offers the guest welcome as a detour, then jumps to review when the photo arrives.
  const guest = page.getByRole("dialog", { name: "Be your own first guest" });
  await expect(guest).toBeVisible();
  await expect(guest).toContainText("Scan this QR code");
  await guest.getByRole("button", { name: "Write what guests see" }).click();
  await expect(page).toHaveURL(/#guest$/);
  await expect(page.getByRole("dialog", { name: "Write what guests see" })).toContainText("Optional");
  await page.getByRole("textbox", { name: "Guest welcome" }).fill("Send us your best dance floor shot!");
  await expect(page.getByLabel("Guest page preview")).toContainText("Send us your best dance floor shot!");
  await page.getByRole("button", { name: "Save guest page" }).click();
  // The optional step is ticked off, the core count isn't, and the tour goes back to the photo.
  await expect(checklist.getByRole("region", { name: "Make it yours (optional)" }).getByText("(done)")).toHaveCount(1);
  await expect(checklist.getByText("1 of 5 done")).toBeVisible();
  await expect(guest).toBeVisible();
  api.guestSends();
  const approve = page.getByRole("dialog", { name: "Approve your photo" });
  await expect(approve).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("navigation", { name: "Studio" }).getByRole("button", { name: "Reception" })).toHaveAttribute("aria-current", "page");
  await expect(checklist.getByText("2 of 5 done")).toBeVisible();
  // Reception is the review queue. The projector has its own view.
  await expect(page.getByRole("heading", { name: "Projector", exact: true })).toHaveCount(0);
  const yours = page.locator('[data-tour="your-photo"]');
  await expect(yours).toContainText("Hello from my phone");
  await expect(page.locator(".invite-stories li").first()).toHaveAttribute("data-tour", "your-photo");

  await yours.getByRole("button", { name: /^View story/ }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(checklist.getByText("3 of 5 done")).toBeVisible();
  // The review moves on to the next pending item. The pointer waits until it's closed.
  await expect(page.getByRole("dialog", { name: "The cake survives (barely)" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Watch it on the projector" })).toBeHidden();
  await page.keyboard.press("Escape");

  // The projector step needs the venue screen opened and a new layout.
  await expect(page.getByRole("dialog", { name: "Watch it on the projector" })).toBeVisible();
  const screen = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open projector" }).click();
  await (await screen).close();
  await expect(checklist.getByText("3 of 5 done")).toBeVisible();
  // Slide duration is an everyday control; photos per slide and the custom layout wait under More.
  await expect(page.getByRole("combobox", { name: "Slide duration" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Custom projector layout" })).toBeHidden();
  await page.getByText("More projector options").click();
  await expect(page.getByRole("heading", { name: "Custom projector layout" })).toBeVisible();
  await page.locator(".layout-picker", { hasText: "Cinema" }).click();
  await expect(checklist.getByText("4 of 5 done")).toBeVisible();

  // After → Newspaper: the cover reads like the homepage, with the approved photo teased inside.
  await expect(page.getByRole("dialog", { name: "Find it in your newspaper" })).toBeVisible();
  await expect(page).toHaveURL(/#newspaper$/);
  const editor = page.getByRole("region", { name: "Newspaper editor" });
  const front = editor.locator(".original-cover").first();
  await expect(front.getByRole("heading", { name: "Emma & James tie the knot" })).toBeVisible();
  await expect(front.getByRole("region", { name: "Inside this edition" })).toContainText("Hello from my phone");
  await editor.getByRole("button", { name: "Page 2" }).click();
  await editor.getByRole("textbox", { name: "Page heading" }).fill("On the dance floor");
  await expect(checklist.getByText("5 of 5 done")).toBeVisible();
  await expect(checklist.getByRole("button", { name: "Go live: $39" })).toBeVisible();

  // Printing gives only the newspaper's A4 pages, not the studio around it.
  await page.emulateMedia({ media: "print" });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  await page.emulateMedia({ media: "screen" });
  const pages = pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
  const sheets = await editor.locator(".print-run .sheet-holder").count();
  expect(pages).toBe(sheets);

  // Hiding the steps folds the checklist to one line, and progress survives a reload.
  await checklist.getByRole("button", { name: "Hide steps" }).click();
  await expect(checklist.getByText("5 of 5 done")).toBeVisible();
  await expect(checklist.getByRole("button", { name: "Show all steps" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Rehearsal checklist" }).getByText("5 of 5 done")).toBeVisible();
  await expect(page.getByRole("region", { name: "Newspaper editor" })).toBeVisible();
});

test("on a phone, the send-a-photo step points to the guest page instead of the QR code", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openRehearsal(page);
  // On a phone the checklist starts folded to one line, with the next step beside it.
  await page.getByRole("button", { name: "Show me: Pick a table card design" }).click();
  await page.getByRole("dialog", { name: "Pick a table card design" }).getByRole("button", { name: "Next" }).click();
  const guest = page.getByRole("dialog", { name: "Be your own first guest" });
  await expect(guest).toContainText("Open the guest page");
  await expect(guest).not.toContainText("Scan");
});

test("the folded checklist offers the next step and never covers the studio", async ({ page }) => {
  await openRehearsal(page);
  const checklist = page.getByRole("complementary", { name: "Rehearsal checklist" });
  await checklist.getByRole("button", { name: "Hide steps" }).click();
  await expect(page.locator(".tour-caption")).toHaveCount(0);
  await expect(checklist.locator(".tour-panel")).toHaveCount(0);
  await expect(checklist.getByText("0 of 5 done")).toBeVisible();
  // It sits in the page under the tabs, not over it.
  await expect(checklist).toHaveCSS("position", "static");
  await checklist.getByRole("button", { name: "Show me: Pick a table card design" }).click();
  await expect(page.getByRole("dialog", { name: "Pick a table card design" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Go live: \$39/ }).first()).toBeVisible();
});

test("the studio is one row of views, and old links still open the right place", async ({ page }) => {
  await openRehearsal(page, "#inbox");
  const nav = page.getByRole("navigation", { name: "Studio" });
  await expect(nav.getByRole("button", { name: "Reception" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Review photos & notes" })).toBeVisible();
  // The album is the review list's All filter now.
  await page.getByRole("button", { name: /^All/ }).click();
  await expect(page.getByRole("button", { name: "View story The cake survives (barely)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download photos (.zip)" })).toBeVisible();

  for (const view of ["Details", "Table card", "Guest page", "Game", "Reception", "Projector", "Newspaper"])
    await expect(nav.getByRole("button", { name: view, exact: true })).toBeVisible();
  await expect(nav.getByRole("button")).toHaveCount(7);
  // Sharing the newspaper lives in the Newspaper view, and old #share links land there.
  await page.goto("/studio/rehearsal#share");
  await expect(nav.getByRole("button", { name: "Newspaper" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Copy newspaper link" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open online newspaper" })).toBeVisible();
  // The newspaper's name comes from Details only.
  await expect(page.getByRole("region", { name: "Newspaper editor" }).getByRole("textbox", { name: "Newspaper name" })).toHaveCount(0);

  // The header: a rehearsal badge, a readable expiry and one Go live button.
  await expect(page.getByText("Rehearsal", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/expires (today|tomorrow) at/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Go live: $39" }).first()).toBeVisible();
});

test("the table card view shows the card itself, and confirmations use the app's own dialog", async ({ page }) => {
  await openRehearsal(page, "#card");
  const stage = page.locator(".card-stage");
  await expect(stage.getByAltText("Guest QR code")).toBeVisible();
  await expect(stage).toContainText("The Emma & James Times");
  await expect(stage).toContainText("14 June 2027");
  await expect(stage.getByRole("button", { name: "Print or save PDF" })).toBeVisible();
  // Printing from the view prints just the card on one page.
  await page.emulateMedia({ media: "print" });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  await page.emulateMedia({ media: "screen" });
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  // The table card view is about the card. The projector preview lives in the Projector view.
  await expect(page.locator('iframe[title="Projector preview"]')).toHaveCount(0);

  await page.goto("/studio/rehearsal#newspaper");
  const editor = page.getByRole("region", { name: "Newspaper editor" });
  await editor.getByRole("button", { name: "Re-arrange automatically" }).click();
  const confirm = page.getByRole("dialog", { name: "Lay out every page again?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
});

test("Go live on the pricing page continues from this browser's rehearsal", async ({ page }) => {
  await openRehearsal(page);
  await page.goto("/pricing");
  const goLive = page.getByRole("main").getByRole("link", { name: "Go live: $39" });
  await expect(goLive).toHaveAttribute("href", "/studio/rehearsal?go-live");
  await goLive.click();
  // Not signed in, so the studio asks to save the wedding to an account before checkout.
  await expect(page.getByRole("dialog", { name: "Save your wedding" })).toBeVisible();
  await expect(page).toHaveURL(/\/studio\/rehearsal$/);
});
