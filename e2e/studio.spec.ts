import { expect, test } from "@playwright/test";

test("the demo starts from a short form that explains what is missing", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  let sent: FormData | undefined;
  let editor = "";
  await page.route("**/api/rehearsal", async (route) => {
    if (route.request().method() !== "POST") return route.abort();
    editor = route.request().headers().authorization;
    sent = await new Request("http://x", { method: "POST", headers: route.request().headers(),
      body: new Uint8Array(route.request().postDataBuffer()!) }).formData();
    return route.fulfill({ status: 201, json: { weddingId: sent.get("id"), expiresAt: new Date(Date.now() + 864e5).toISOString() } });
  });
  await page.route("**/studio/rehearsal", (route) => route.fulfill({ body: "<h1>Rehearsal opened</h1>", contentType: "text/html" }));
  await page.goto("/");
  await page.getByRole("link", { name: "Start a rehearsal" }).first().click();
  await expect(page.getByRole("heading", { name: "Whose wedding?" })).toBeVisible({ timeout: 30000 }); // The dev server compiles this page on first visit.
  await expect(page.getByLabel("First partner")).toHaveAttribute("placeholder", "Emma");
  await expect(page.getByLabel("Newspaper title")).toHaveAttribute("placeholder", "The Emma & James Times");
  await expect(page.getByLabel("Opening story")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save wedding" })).toHaveCount(0);
  await page.getByLabel("Second partner").fill("Sam");
  await page.getByRole("button", { name: "Start a rehearsal" }).click();
  await expect(page.getByText("Add both names to start.")).toBeVisible();
  await expect(page.getByLabel("First partner")).toBeFocused();
  expect(sent).toBeUndefined();
  await page.getByLabel("First partner").fill("Alex");
  await expect(page.getByText("Add both names to start.")).toHaveCount(0);
  await expect(page.getByLabel("Newspaper title")).toHaveAttribute("placeholder", "The Alex & Sam Times");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await page.getByRole("button", { name: "Start a rehearsal" }).click();
  await expect(page.getByRole("heading", { name: "Rehearsal opened" })).toBeVisible();
  expect(editor).toMatch(/^Bearer [a-f0-9-]{36}$/);
  expect(Object.fromEntries(sent!)).toMatchObject({ partner_one: "Alex", partner_two: "Sam", wedding_date: "", publication: "" });
});

test("names typed on the homepage are carried to the setup page, where the date and title can be chosen", async ({ page }) => {
  let sent: FormData | undefined;
  await page.route("**/api/rehearsal", async (route) => {
    sent = await new Request("http://x", { method: "POST", headers: route.request().headers(),
      body: new Uint8Array(route.request().postDataBuffer()!) }).formData();
    return route.fulfill({ status: 201, json: { weddingId: sent.get("id"), expiresAt: new Date(Date.now() + 864e5).toISOString() } });
  });
  await page.route("**/studio/rehearsal", (route) => route.fulfill({ body: "<h1>Rehearsal opened</h1>", contentType: "text/html" }));
  await page.goto("/");
  await page.getByLabel("First partner").fill("Claire");
  await page.getByLabel("Second partner").fill("Daniel");
  await page.getByRole("form").getByRole("link", { name: "Start a rehearsal" }).click();
  await expect(page.getByRole("heading", { name: "Whose wedding?" })).toBeVisible();
  await expect(page.getByLabel("First partner")).toHaveValue("Claire");
  await expect(page.getByLabel("Second partner")).toHaveValue("Daniel");
  expect(sent).toBeUndefined();
  await page.getByLabel("Newspaper title").fill("The Claire & Daniel Gazette");
  await page.getByRole("button", { name: "Start a rehearsal" }).click();
  await expect(page.getByRole("heading", { name: "Rehearsal opened" })).toBeVisible();
  expect(Object.fromEntries(sent!)).toMatchObject({ partner_one: "Claire", partner_two: "Daniel", publication: "The Claire & Daniel Gazette" });
});

test("one name from the homepage is filled in and waits for the other", async ({ page }) => {
  await page.goto("/studio/new?one=Claire");
  await expect(page.getByLabel("First partner")).toHaveValue("Claire");
  await expect(page.getByLabel("Second partner")).toHaveValue("");
  await expect(page).toHaveURL(/\/studio\/new$/);
  await expect(page.getByRole("button", { name: "Start a rehearsal" })).toBeEnabled();
});

test("sign in, preview the guest invitation, edit, reopen and sign out", async ({ page, context, browser }) => {
  const user = { id: crypto.randomUUID(), email: "host@example.com" };
  const rehearsalToken = crypto.randomUUID();
  const readerToken = crypto.randomUUID();
  let rehearsal = {
    id: crypto.randomUUID(), join_token: rehearsalToken, reader_token: readerToken,
    open: true, screen_layout: "broadsheet", rotation_paused: false,
  };
  let rehearsalCreated = false;
  let submitted = {
    id: crypto.randomUUID(), headline: "The first dance", caption: "Everyone joined in.", byline: "Sam",
    photo_path: "room/dance.jpg", created_at: "2027-01-30T20:00:00Z", status: "pending", revision: 1,
  };
  let saved: Record<string, unknown> | undefined;
  let failUpload = true;
  let invalid = true;
  let redirect = "";
  await context.route(/\/(auth|rest|storage)\/v1\//, async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (data: unknown, status = 200) => route.fulfill({ json: data, status });
    if (path.endsWith("/otp")) {
      redirect = new URL(req.url()).searchParams.get("redirect_to")!;
      return json({});
    }
    if (path.endsWith("/logout")) return json({});
    if (path.endsWith("/verify") || path.endsWith("/token")) {
      if (invalid && path.endsWith("/verify")) {
        invalid = false;
        return json({ message: "Expired", code: "otp_expired" }, 403);
      }
      return json({ access_token: "test-token", refresh_token: "test-refresh",
        expires_in: 3600, token_type: "bearer", user });
    }
    if (path.endsWith("/object/sign/guest-photos")) {
      return json([{ path: "room/dance.jpg", signedURL: "/object/sign/guest-photos/room/dance.jpg?token=photo" }]);
    }
    if (path.endsWith("/object/sign/wedding-covers")) {
      return json(req.postDataJSON().paths.map((photo:string)=>({path:photo,signedURL:"/object/sign/wedding-covers/"+photo+"?token=photo"})));
    }
    if (path.includes("/storage/")) {
      if (req.method() === "GET") return route.fulfill({ path: "public/weddings/tuscany.webp" });
      if (failUpload) {
        failUpload = false;
        return json({ error: "Failed", message: "Failed" }, 400);
      }
      return json({ Key: path });
    }
    if (path.endsWith("/weddings")) {
      if (req.method() !== "GET") saved = { ...saved, ...req.postDataJSON(), revision: saved ? 2 : 1 };
      const withRooms = new URL(req.url()).searchParams.get("select")?.includes("guest_rooms");
      return json(saved ? [withRooms && rehearsalCreated ? { ...saved, guest_rooms: [rehearsal] } : saved] : []);
    }
    if (path.endsWith("/guest_rooms")) return json(rehearsalCreated ? [rehearsal] : []);
    if (path.endsWith("/newspaper_layouts")) return json([]);
    if (path.endsWith("/rpc/save_newspaper_layout")) return json(true);
    if (path.endsWith("/guest_stories")) return json([submitted]);
    if (path.endsWith("/rpc/manage_rehearsal")) {
      rehearsalCreated = true;
      if (req.postDataJSON().p_action === "pause") rehearsal.open = false;
      return json(rehearsal);
    }
    if (path.endsWith("/rpc/moderate_guest_story")) {
      const edit = req.postDataJSON();
      if (edit.p_revision !== submitted.revision) return json(false);
      submitted = { ...submitted, headline: edit.p_headline, revision: submitted.revision + 1,
        status: edit.p_action === "approve" ? "approved" : "removed" };
      return json(true);
    }
    if (path.endsWith("/rpc/set_guest_screen")) {
      const change = req.postDataJSON();
      rehearsal = { ...rehearsal, screen_layout: change.p_layout ?? rehearsal.screen_layout,
        rotation_paused: change.p_paused ?? rehearsal.rotation_paused };
      return json(null);
    }
    return route.abort();
  });
  // New weddings start as rehearsals now, so this one was saved earlier and the host signs in from My weddings.
  const weddingId = crypto.randomUUID();
  failUpload = false;
  saved = {
    id: weddingId, owner_id: user.id, partner_one: "Dani", partner_two: "Chris", wedding_date: "2027-01-30",
    publication: "The Garden Post", venue: "", opening_story: "We met at a wedding.", editor_note: "",
    cover_path: user.id + "/" + weddingId + "/" + crypto.randomUUID() + ".jpg", crop: 50, revision: 1,
    access_level: "rehearsal", updated_at: "2027-01-01T00:00:00Z",
  };
  await page.goto("/studio");
  await page.getByLabel("Email address").fill(user.email);
  if (process.env.TEST_AUTH === "code") {
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Email code").fill("123456");
    await page.getByRole("button", { name: /Verify/ }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("code didn't work");
    await page.getByLabel("Email code").fill("654321");
    await page.getByRole("button", { name: /Verify/ }).click();
  } else {
    await page.getByText("Email me a sign-in link").click();
    await expect(page.getByText("Check your email")).toBeVisible();
    const callback = new URL(redirect);
    expect(callback.pathname).toBe("/studio");
    callback.searchParams.set("code", "test-code");
    await page.goto(callback.href);
  }
  await page.getByText("Open wedding").click();
  await expect(page).toHaveURL(new RegExp("/studio/" + weddingId));
  const nav = page.getByRole("navigation", { name: "Studio" });
  await nav.getByRole("button", { name: "Table card", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Try it with a friend" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make a rehearsal table card" })).toBeEnabled();
  // One Go live button, in the header.
  await expect(page.getByRole("button", { name: "Go live: $39" })).toHaveCount(1);
  await nav.getByRole("button", { name: "Details", exact: true }).click();
  await expect(page.getByLabel("Newspaper title")).toHaveValue("The Garden Post");
  expect(saved?.cover_path).toContain(user.id);
  await nav.getByRole("button", { name: "Table card", exact: true }).click();
  await page.getByRole("button", { name: "Make a rehearsal table card" }).click();
  await expect(page.locator(".card-stage").getByAltText("Guest QR code")).toBeVisible();
  const guestLink = new URL("/join/" + rehearsalToken, page.url());
  if (process.env.NEXT_PUBLIC_AFTERGLOW_ANALYTICS === "1") guestLink.searchParams.set("via", "copied_link");
  await expect(page.getByRole("link", { name: "Open guest page" })).toHaveAttribute("href", guestLink.href);
  await page.getByRole("button", { name: "Customize card" }).click();
  await expect(page.getByRole("dialog",{name:"Table card"}).getByAltText("Guest QR code")).toBeVisible();
  await page.setViewportSize({ width: 1536, height: 776 });
  if(process.env.TEST_SCREENSHOT){
    await page.screenshot({path:"../invites.jpg"});
    await page.pdf({format:"A4",path:"../card-test.pdf"});
  }
  await page.getByRole("dialog",{name:"Table card"}).getByRole("button",{name:"Close"}).click();
  await nav.getByRole("button",{name:"Reception"}).click();
  await page.getByRole("button", { name: "View story The first dance" }).click();
  const story = page.getByRole("dialog", { name: "The first dance" });
  await expect(story.getByAltText("Submitted wedding photo")).toBeVisible();
  if(process.env.TEST_SCREENSHOT)await page.screenshot({path:"../review.jpg"});
  await expect(story.getByLabel("Caption")).toHaveValue("Everyone joined in.");
  await story.getByLabel("Headline").fill("Everyone joined the first dance");
  await story.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByText("Approved. It's on the projector now.")).toBeVisible();
  await page.getByRole("button", { name: "Approved 1" }).click();
  await page.getByRole("button", { name: "View story Everyone joined the first dance" }).click();
  await page.getByRole("button", { name: "Take off screen" }).click();
  await page.getByRole("dialog", { name: "Take this photo off screen?" }).getByRole("button", { name: "Take off screen" }).click();
  await expect(page.getByText("Declined. It's off the projector now.")).toBeVisible();
  // The projector has its own view.
  await nav.getByRole("button",{name:"Projector"}).click();
  await expect(page.getByRole("link", { name: "Open projector" })).toHaveAttribute("href", "/screen/" + readerToken);
  await expect(page.locator('iframe[title="Projector preview"]')).toHaveAttribute("src", "/screen/" + readerToken);
  await context.route("**/api/checkout", (route) => route.fulfill({ json: { state: "ready" } }));
  await page.getByRole("button", { name: "Go live: $39" }).click();
  await expect(page).toHaveURL(new RegExp(`/checkout\\?wedding=${weddingId}`));
  await expect(page.getByRole("button", { name: /with Stripe/ })).toBeVisible();
  await page.getByRole("link", { name: "Return to rehearsal" }).click();
  await expect(page).toHaveURL(/#reception$/);
  await nav.getByRole("button",{name:"Projector"}).click();
  await page.locator(".layout-picker", { hasText: "Single story" }).click();
  await page.getByRole("button", { name: "Pause slideshow" }).click();
  await expect(page.getByRole("button", { name: "Resume slideshow" })).toBeVisible();
  await nav.getByRole("button",{name:"Reception"}).click();
  await page.getByRole("switch", { name: /Guests can send photos and notes/ }).click();
  await expect(page.getByText("Submissions paused.")).toBeVisible();
  await page.getByRole("navigation", { name: "Studio" }).getByRole("button",{name:"Details"}).click();
  await page.getByLabel("Venue").fill("Little Italy");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Details saved.", { exact: true })).toBeVisible();
  expect(saved?.venue).toBe("Little Italy");
  await page.getByRole("link", { name: "My weddings" }).click();
  await page.getByText("Open wedding").click();
  await expect(page.getByRole("navigation", { name: "Studio" }).getByRole("button", { name: "Reception" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("navigation", { name: "Studio" }).getByRole("button", { name: "Details" }).click();
  await expect(page.getByLabel("Venue")).toHaveValue("Little Italy");
  await expect(page.getByLabel("Crop position")).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog", { name: "Remove the cover photo?" }).getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByText("Cover photo removed.", { exact: true })).toBeVisible();
  expect(saved?.cover_path).toBeNull();
  await page.getByRole("link", { name: "My weddings" }).click();
  await page.getByText("Sign out").click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.getByRole("link", { name: "Start a rehearsal" }).first().click();
  await expect(page.getByLabel("First partner")).toHaveValue("");
});
