import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("phone draft survives refresh and saves the preview as a PNG", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("link", { name: /Create a wedding/ }).first().click();
  await page.getByLabel("First partner").fill("Alex");
  await page.getByLabel("Second partner").fill("Sam");
  await page.getByLabel("Wedding date").fill("2027-01-30");
  await expect(page.getByLabel("Newspaper title")).toHaveValue("The Alex & Sam Times");
  await page.getByLabel("Newspaper title").fill("The Sunday Post");
  await page.getByLabel("First partner").fill("Alexandra");
  await page.getByLabel("Opening story").fill("We met at a bus stop.");
  await page.getByLabel("Guest welcome").fill("Thanks for coming!");
  await page.getByLabel("Add a cover photo").setInputFiles("public/weddings/tuscany.webp");
  await page.getByLabel("Crop position").fill("72");
  await expect(page.getByRole("status")).toHaveText("Draft saved in this browser.");
  await page.reload();
  await expect(page.getByLabel("Newspaper title")).toHaveValue("The Sunday Post");
  await expect(page.getByLabel("Crop position")).toHaveValue("72");
  await expect(page.getByLabel("Opening story")).toHaveValue("We met at a bus stop.");
  await expect(page.getByLabel("Guest welcome")).toHaveValue("Thanks for coming!");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download cover PNG" }).click();
  const png = readFileSync(await (await download).path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
});

test("verify, retry an upload, preview a guest cover, edit, reopen and sign out", async ({ page, context, browser }) => {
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
  await page.goto("/studio/new");
  await page.getByLabel("First partner").fill("Dani");
  await page.getByLabel("Second partner").fill("Chris");
  await page.getByLabel("Wedding date").fill("2027-01-30");
  await page.getByLabel("Newspaper title").fill("The Garden Post");
  await page.getByLabel("Opening story").fill("We met at a wedding.");
  await page.getByLabel("Add a cover photo").setInputFiles("public/weddings/tuscany.webp");
  await page.getByRole("button", { name: "Save wedding", exact: true }).click();
  await page.getByLabel("Email address").fill(user.email);
  if (process.env.TEST_AUTH === "code") {
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Email code").fill("123456");
    await page.getByText("Verify and save").click();
    await expect(page.locator("main").getByRole("alert")).toContainText("code didn't work");
    await page.reload();
    await page.getByRole("button", { name: "Save wedding", exact: true }).click();
    await page.getByLabel("Email code").fill("654321");
    await page.getByText("Verify and save").click();
  } else {
    await page.getByText("Email me a sign-in link").click();
    await expect(page.getByText("Check your email")).toBeVisible();
    const callback = new URL(redirect);
    expect(callback.pathname).toBe("/studio/new");
    expect(callback.searchParams.get("save")).toMatch(/^[a-f0-9-]{36}$/);
    callback.searchParams.set("code", "test-code");

    const otherBrowser = await browser.newContext();
    try {
      const otherTab = await otherBrowser.newPage();
      await otherTab.goto(callback.href);
      await expect(otherTab.getByRole("heading", { name: "Open this link in your original tab" })).toBeVisible();
      await expect(otherTab.getByLabel("First partner")).toHaveCount(0);
    } finally {
      await otherBrowser.close();
    }

    // Opening the email in a new tab within the original profile should work.
    const emailTab = await context.newPage();
    await emailTab.goto(callback.href);
    await expect(emailTab.locator("main").getByRole("alert")).toContainText("upload");
    await expect(emailTab.getByLabel("Newspaper title")).toHaveValue("The Garden Post");
    await expect(emailTab.getByLabel("Opening story")).toHaveValue("We met at a wedding.");
    await expect(emailTab.getByLabel("Crop position")).toBeVisible();
    await expect(emailTab).toHaveURL(/\/studio\/new$/);
    await page.close();
    page = emailTab;
  }
  await expect(page.locator("main").getByRole("alert")).toContainText("upload");
  await page.getByRole("button", { name: "Save wedding", exact: true }).click();
  await expect(page).toHaveURL(/\/studio\/[^/]+#invite$/);
  await expect(page.getByRole("heading", { name: "Try a story with a friend" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create rehearsal link" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "Go live for $39" })).toHaveCount(0);
  await page.getByRole("button", { name: "Wedding details", exact: true }).click();
  await expect(page.getByText("Wedding saved to your account.", { exact: true })).toBeVisible();
  expect(saved?.publication).toBe("The Garden Post");
  expect(saved?.cover_path).toContain(user.id);
  await page.getByText("Try making a guest cover").click();
  await expect(page.getByRole("heading", { name: "Make a guest cover" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Save my front page/ })).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Invitations",exact:true}).click();
  await page.getByRole("button", { name: "Create rehearsal link" }).click();
  await expect(page.getByAltText("Rehearsal guest QR code")).toBeVisible();
  const guestLink = new URL("/join/" + rehearsalToken, page.url());
  if (await page.getByText("Usage analytics", { exact: true }).count()) guestLink.searchParams.set("via", "copied_link");
  await expect(page.getByLabel("Guest link", { exact: true })).toHaveValue(guestLink.href);
  await expect(page.getByRole("link", { name: "Go live for $39" })).toHaveCount(0);
  await page.getByText("Customize table card").click();
  await expect(page.locator(".print-card .printed-brand")).toHaveText("Guestpaper");
  await page.setViewportSize({ width: 1536, height: 776 });
  if(process.env.TEST_SCREENSHOT){
    await page.screenshot({path:"../invites.jpg"});
    await page.pdf({format:"A4",path:"../card-test.pdf"});
  }
  await page.getByRole("button",{name:"Review submissions"}).click();
  await expect(page.locator(".print-desk")).toBeHidden();
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page.getByRole("button", { name: "View story The first dance" }).click();
  const story = page.getByRole("dialog", { name: "The first dance" });
  await expect(story.getByAltText("Submitted wedding photo")).toBeVisible();
  if(process.env.TEST_SCREENSHOT)await page.screenshot({path:"../review.jpg"});
  await expect(story.getByLabel("Caption")).toHaveValue("Everyone joined in.");
  await story.getByLabel("Headline").fill("Everyone joined the first dance");
  await story.getByRole("button", { name: "Show on screen" }).click();
  await expect(page.getByText("Photo is on screen.")).toBeVisible();
  await page.getByRole("button", { name: "Published 1" }).click();
  await page.getByRole("button", { name: "View story Everyone joined the first dance" }).click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Take off screen" }).click();
  await expect(page.getByText("Photo taken off screen.")).toBeVisible();
  await page.getByRole("button",{name:"Venue screen"}).click();
  await expect(page.getByRole("link", { name: "Open venue screen" })).toHaveAttribute("href", "/screen/" + readerToken);
  await expect(page.locator('iframe[title="Rehearsal venue preview"]')).toHaveAttribute("src", "/screen/" + readerToken);
  const goLive = page.getByRole("link", { name: "Go live for $39" });
  const weddingId = new URL(page.url()).pathname.split("/").at(-1);
  await expect(goLive).toHaveAttribute("href", `/checkout?wedding=${weddingId}`);
  await context.route("**/api/checkout", (route) => route.fulfill({ json: { state: "ready" } }));
  await goLive.click();
  await expect(page.getByRole("button", { name: /Continue to Stripe/ })).toBeVisible();
  await page.getByRole("link", { name: "Return to rehearsal" }).click();
  await expect(page).toHaveURL(/#screen$/);
  await page.getByRole("radio", { name: "Single story" }).check();
  await page.getByRole("button", { name: "Pause rotation" }).click();
  await expect(page.getByRole("button", { name: "Resume rotation" })).toBeVisible();
  await page.getByRole("button", { name: "Pause submissions" }).click();
  await expect(page.getByText("Submissions are paused.")).toBeVisible();
  await page.getByRole("button",{name:"Wedding details"}).click();
  await page.getByLabel("Venue").fill("Little Italy");
  await page.getByText("Save changes").click();
  await expect(page.getByText("Wedding saved to your account.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "My weddings" }).click();
  await page.getByText("Open wedding").click();
  await expect(page.getByRole("button", { name: "Review submissions" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Wedding details" }).click();
  await expect(page.getByLabel("Venue")).toHaveValue("Little Italy");
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByText("Save changes").click();
  await expect(page.getByText("Wedding saved to your account.", { exact: true })).toBeVisible();
  expect(saved?.cover_path).toBeNull();
  await page.getByRole("link", { name: /Create a wedding/ }).click();
  await expect(page.getByLabel("First partner")).toHaveValue("");
  await page.getByLabel("First partner").fill("Private");
  await expect(page.getByRole("status")).toHaveText("Draft saved in this browser.");
  await page.getByRole("link", { name: "My weddings" }).click();
  await page.getByText("Sign out").click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.getByRole("link", { name: /Create a wedding/ }).click();
  await expect(page.getByLabel("First partner")).toHaveValue("");
});
