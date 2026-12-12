import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, test } from "vitest";
import { blankDraft, dateLine, fields, title } from "../app/studio/wedding";

const pg = new PGlite();
const alice = crypto.randomUUID();
const bob = crypto.randomUUID();
const id = crypto.randomUUID();
const path = [alice, id, crypto.randomUUID() + ".jpg"].join("/");
const values = "('" + id + "', 'Ava', 'Kai', '2027-03-01', '" + path + "')";
const insert = "insert into weddings (id,partner_one,partner_two,wedding_date,cover_path) values " + values;

async function asUser(user: string) {
  await pg.exec("set role authenticated; set request.uid = '" + user + "'");
}

beforeAll(async () => {
  // Supply the Supabase-owned roles and tables. Run Guestpaper's real SQL unchanged.
  await pg.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'), ('${bob}');
    create function auth.uid() returns uuid language sql stable as
      $$ select current_setting('request.uid')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to authenticated, anon;
    grant all on storage.objects to authenticated, anon;
  `);
  await pg.exec(readFileSync("supabase/migrations/20261212190712_wedding_drafts.sql", "utf8"));
  await asUser(alice);
  await pg.exec(insert);
  await pg.exec("insert into storage.objects values ('wedding-covers', '" + path + "')");
}, 30000);
afterAll(async () => { await pg.close(); });

test("the owner can edit once per revision and cannot change access", async () => {
  await asUser(alice);
  const update = "update weddings set venue = 'Lahore' where revision = 1 returning revision,access_level,submissions_open";
  expect((await pg.query(update)).rows).toEqual([{ revision: 2, access_level: "rehearsal", submissions_open: false }]);
  expect((await pg.query(update)).rows).toEqual([]);
  for (const patch of ["access_level='paid'", "submissions_open=true", "owner_id='" + bob + "'", "revision=9"]) {
    await expect(pg.exec("update weddings set " + patch)).rejects.toThrow(/permission denied/);
  }
  await expect(pg.exec("update weddings set crop=105")).rejects.toThrow(/check constraint/);
  await expect(pg.exec("update weddings set partner_one='  '")).rejects.toThrow(/check constraint/);
  expect((await pg.query("delete from storage.objects returning name")).rows).toEqual([]);
});

test("another host cannot read, change or attach the owner's cover", async () => {
  await asUser(bob);
  expect((await pg.query("select * from weddings")).rows).toEqual([]);
  expect((await pg.query("update weddings set venue='Berlin' returning id")).rows).toEqual([]);
  expect((await pg.query("select * from storage.objects")).rows).toEqual([]);
  expect((await pg.query("delete from storage.objects returning name")).rows).toEqual([]);
  await expect(pg.exec("insert into storage.objects values ('wedding-covers','" + path + "')")).rejects.toThrow(/row-level security/);
  await expect(pg.exec(insert.replaceAll(id, crypto.randomUUID()))).rejects.toThrow(/check constraint/);
});

test("unsigned visitors cannot access drafts or photos", async () => {
  await pg.exec("set role anon");
  await expect(pg.exec("select * from weddings")).rejects.toThrow(/permission denied/);
  await expect(pg.exec(insert)).rejects.toThrow(/permission denied/);
  expect((await pg.query("select * from storage.objects")).rows).toEqual([]);
});

test("a custom title survives name changes and the date is independent of time zone", () => {
  const w = { ...blankDraft(), partner_one: " Sana ", partner_two: "Jai" };
  expect(title(w)).toBe("The Sana & Jai Times");
  expect(title({ ...w, publication: "Our Paper" })).toBe("Our Paper");
  expect(fields({ ...w, publication: " " }, null).publication).toBe(null);
  expect(dateLine("2027-01-01")).toBe("1 January 2027");
});
