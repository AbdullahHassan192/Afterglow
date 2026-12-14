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

async function openRehearsal(page: Page) {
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
  await page.goto("/studio/rehearsal");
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

test("the checklist walks a new couple from their table card to the projector", async ({ page }) => {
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

  // Saving an opening story ticks step 1 from the data.
  await page.getByRole("textbox", { name: "Opening story" }).fill("We met at a friend's barbecue.");
  await page.getByRole("button", { name: "Save welcome and story" }).click();
  await expect(checklist.getByText("1 of 9 done")).toBeVisible();

  // The table card is saved and printed in its own dialog.
  await checklist.getByRole("button", { name: "Show me: Customize your table card" }).click();
  await page.getByRole("button", { name: "Customize table card" }).click();
  const card = page.getByRole("dialog", { name: "Table card" });
  await card.getByRole("button", { name: "Save card" }).click();
  await card.getByRole("button", { name: "Print or save PDF" }).click();
  await card.getByRole("button", { name: "Close" }).click();
  await expect(checklist.getByText("3 of 9 done")).toBeVisible();

  // The sample game doesn't count. Their own question does.
  await page.getByRole("textbox", { name: "Question 1" }).fill("forget the rings?");
  await page.getByRole("button", { name: "Save game" }).click();
  await expect(checklist.getByText("4 of 9 done")).toBeVisible();

  // Be a guest: the pointer waits on the QR code, then jumps to review when the photo arrives.
  await checklist.getByRole("button", { name: "Show me: Be a guest: send a photo" }).click();
  await expect(page.getByRole("dialog", { name: "Be a guest: send a photo" })).toBeVisible();
  api.guestSends();
  const approve = page.getByRole("dialog", { name: "Approve your photo" });
  await expect(approve).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("button", { name: "Review photos & notes" })).toHaveAttribute("aria-pressed", "true");
  const yours = page.locator('[data-tour="your-photo"]');
  await expect(yours).toContainText("Hello from my phone");
  await expect(page.locator(".invite-stories li").first()).toHaveAttribute("data-tour", "your-photo");

  await yours.getByRole("button").click();
  await page.getByRole("button", { name: "Show on screen" }).click();
  await expect(checklist.getByText("6 of 9 done")).toBeVisible();

  // The projector step needs the venue screen opened and a new layout.
  await expect(page.getByRole("dialog", { name: "See it on the projector" })).toBeVisible();
  const screen = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open venue screen" }).click();
  await (await screen).close();
  await expect(checklist.getByText("6 of 9 done")).toBeVisible();
  await page.getByRole("radio", { name: /Cinema/ }).check();
  await expect(checklist.getByText("7 of 9 done")).toBeVisible();

  // Collapsing keeps a pill, and progress survives a reload without the welcome again.
  await checklist.getByRole("button", { name: "Hide" }).click();
  await expect(checklist.getByRole("button", { name: /7 of 9/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Rehearsal checklist" }).getByRole("button", { name: /7 of 9/ })).toBeVisible();
  await expect(welcome).toBeHidden();
});

test("I'll explore skips the tour but keeps the checklist", async ({ page }) => {
  await openRehearsal(page);
  await page.getByRole("button", { name: "I’ll explore" }).click();
  await expect(page.locator(".tour-caption")).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "Rehearsal checklist" }).getByText("0 of 9 done")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Go live: \$39/ }).first()).toBeVisible();
});
