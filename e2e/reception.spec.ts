import { expect, test } from "@playwright/test";
import { choose } from "./choose";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { readFile } from "node:fs/promises";

// Explicit opt-in only. Creates a temporary confirmed account without sending mail.
test("a real host can invite a reviewer, withdraw access and reset a rehearsal", async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  test.skip(process.env.TEST_RECEPTION !== "1", "Requires a configured local Supabase integration run");
  test.setTimeout(120000);
  if (!baseURL || !["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname))
    throw new Error("Use the local app");
  process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const auth = { autoRefreshToken: false, persistSession: false };
  const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth });
  const owner = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth });
  const credentials = {
    email: "guestpaper-" + crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID() + "a8!",
  };
  const result = await admin.auth.admin.createUser({ ...credentials, email_confirm: true });
  if (!result.data.user) throw new Error("Unable to provision the temporary rehearsal host.");
  const user = result.data.user;
  const id = crypto.randomUUID();
  let access = "";
  try {
    const login = await owner.auth.signInWithPassword(credentials);
    if (!login.data.session) throw new Error("Unable to sign in as the temporary host.");
    access = login.data.session.access_token;
    const headers = { Authorization: "Bearer " + access };
    const saved = await owner
      .from("weddings")
      .insert({ id, partner_one: "Ivy", partner_two: "Noah", wedding_date: "2027-08-01" });
    expect(saved.error).toBeNull();
    await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
      key: "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token",
      value: JSON.stringify(login.data.session),
    });
    await page.goto("/studio/" + id + "#card");
    await page.getByText("Make a rehearsal table card").click();
    await expect(page.locator(".card-stage").getByAltText("Guest QR code")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "Customize card" }).click();
    await page.getByLabel("Invitation heading").fill("A story from our table");
    await page.getByRole("button",{name:"Save card"}).click();
    await expect(page.getByText("Card saved.")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Customize card" }).click();
    await expect(page.getByLabel("Invitation heading")).toHaveValue("A story from our table");
    await page.getByRole("dialog",{name:"Table card"}).getByRole("button",{name:"Close"}).click();
    const join = new URL((await page.getByRole("link", { name: "Open guest page" }).getAttribute("href"))!).pathname;
    const endpoint = "/api" + join;
    const posted = await request.post(endpoint, {
      multipart: {
        sourcePhoto: {
          name: "source.png",
          mimeType: "image/png",
          buffer: await sharp({ create: { width: 320, height: 240, channels: 3, background: "#ad225d" } })
            .png()
            .toBuffer(),
        },
        requestId: crypto.randomUUID(),
        headline: "Three generations on the dance floor",
        caption: "",
        byline: "Eve",
        crop: "50",
        photo: {
          name: "dance.webp",
          mimeType: "image/webp",
          buffer: await readFile("public/weddings/dance.webp"),
        },
      },
    });
    expect(posted.status()).toBe(200);
    const archive = await request.post("/api/photos", { headers, data: { weddingId: id } });
    expect(archive.status()).toBe(200);
    const files = unzipSync(await archive.body());
    expect(Object.keys(files)).toEqual(["Guest photos/Photo-001.jpg"]);
    const source = await sharp(files["Guest photos/Photo-001.jpg"]).metadata();
    expect([source.width, source.height]).toEqual([320, 240]);
    expect((await request.post("/api/photos", { data: { weddingId: id } })).status()).toBe(401);
    const slug = "test-" + id.slice(0, 12);
    await page.getByLabel("Custom guest link").fill(slug);
    await page.getByRole("button", { name: "Save custom link" }).click();
    await expect(page.getByText("Guest link saved.")).toBeVisible();
    await choose(page.getByRole("combobox", { name: "Guest and newspaper controls", exact: true }), "it");
    await expect(page.getByText("Guest language saved.")).toBeVisible();
    const shortLink = await request.get("/w/" + slug, { maxRedirects: 0 });
    expect(shortLink.headers().location).toBe(join);
    await expect.poll(async () => (await (await request.get(endpoint)).json()).language).toBe("it");
    await page.getByRole("navigation", { name: "Studio" }).getByRole("button", { name: "Reception" }).click();
    await page.getByText("Ask a friend to review").click();
    await page.getByText("Create private review link").click();
    await expect(page.getByText("Revoke access")).toBeVisible({ timeout: 15000 });
    const { data: room } = await owner
      .from("guest_rooms")
      .select("helper_token,reader_token")
      .eq("wedding_id", id)
      .single();
    if (!room?.helper_token) throw new Error("Missing review token");
    const helperHeaders = { Authorization: "Bearer " + room.helper_token };
    expect((await request.post("/api/edition", { headers: helperHeaders, data: { demo: true } })).status()).toBe(
      404,
    );
    expect(
      (
        await request.patch("/api/demo", { headers: helperHeaders, data: { action: "layout", layout: "single" } })
      ).status(),
    ).toBe(204);
    const helper = await browser.newPage({ viewport: { width: 360, height: 740 } });
    await helper.goto(baseURL + "/review#" + room.helper_token);
    await helper.getByRole("button", { name: /View story/ }).click();
    await helper.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(helper.getByText("Approved. It's on the projector now.")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "Revoke access" }).click();
    await page.getByRole("dialog", { name: "Stop sharing the review queue?" }).getByRole("button", { name: "Revoke access" }).click();
    await expect(helper.getByText(/link is no longer active/)).toBeVisible({ timeout: 15000 });
    await helper.close();
    // The projector sits beside the review queue.
    await choose(page.getByRole("combobox", { name: "Slide duration", exact: true }), "20");
    await expect(page.getByText("Slide duration saved.")).toBeVisible();
    await page.getByText("More projector options").click();
    await choose(page.getByRole("combobox", { name: "On screen now", exact: true }), "intermission");
    await expect(page.frameLocator("iframe").getByText("We’ll be right back")).toBeVisible({ timeout: 18000 });
    await page.getByRole("group", { name: "Move the slideshow" }).getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("Moved on. The slideshow is paused.")).toBeVisible();
    await page.goto("/studio");
    await expect(page.getByText("Open wedding")).toBeVisible({ timeout: 10000 });
    await page.getByText("Table card", { exact: true }).click();
    await page.getByText("Replace links or reset rehearsal").click();
    await page.getByRole("button", { name: "Reset rehearsal" }).click();
    await page.getByRole("dialog", { name: "Reset the rehearsal?" }).getByRole("button", { name: "Reset rehearsal" }).click();
    await expect(page.getByText("Your new rehearsal is ready.")).toBeVisible({ timeout: 15000 });
    expect((await request.get(endpoint)).status()).toBe(404);
    expect((await request.get("/w/" + slug)).status()).toBe(404);
    expect((await request.get("/api/paper/" + room.reader_token)).status()).toBe(404);
    const deleted = await request.post("/api/wedding", { headers, data: { weddingId: id, action: "delete" } });
    expect(deleted.status()).toBe(200);
    expect((await deleted.json()).pending).toBe(false);
  } finally {
    const wedding = await owner.from("weddings").select("id").eq("id", id).maybeSingle();
    if (wedding.data && access)
      await request.post("/api/wedding", {
        headers: { Authorization: "Bearer " + access },
        data: { weddingId: id, action: "delete" },
      });
    const removal = await admin.auth.admin.deleteUser(user.id);
    expect(removal.error).toBeNull();
  }
});
