import { readdirSync, readFileSync } from "node:fs";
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
  // Supply the Supabase-owned roles and tables. Run Afterglow's real SQL unchanged.
  await pg.exec(`
    create role authenticated;
    create role anon;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'), ('${bob}');
    create function auth.uid() returns uuid language sql stable as
      $$ select case when current_setting('role') = 'authenticated' then current_setting('request.uid')::uuid end $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to authenticated, anon;
    grant all on storage.objects to authenticated, anon;
    create schema realtime;
    create table realtime.messages (payload jsonb, event text, topic text, extension text, private boolean);
    alter table realtime.messages enable row level security;
    grant usage on schema realtime to anon, authenticated;
    grant select on realtime.messages to anon, authenticated;
    create function realtime.topic() returns text language sql stable as
      $$ select current_setting('request.topic', true) $$;
    create function realtime.send(jsonb, text, text, boolean) returns void language sql as
      $$ insert into realtime.messages values ($1, $2, $3, 'broadcast', $4) $$;
  `);
  for (const migration of readdirSync("supabase/migrations").sort()) {
    if (migration.endsWith(".sql")) await pg.exec(readFileSync("supabase/migrations/" + migration, "utf8"));
  }
  await asUser(alice);
  await pg.exec(insert);
  await pg.exec("insert into storage.objects values ('wedding-covers', '" + path + "')");
}, 30000);
afterAll(async () => { await pg.close(); });

test("a message is moderated once, stays out of the public edition, and can be deleted without storage cleanup", async () => {
  await asUser(alice);
  const wedding = crypto.randomUUID();
  await pg.query("insert into weddings(id,partner_one,partner_two,wedding_date) values ($1,'Ava','Kai','2027-07-11')", [wedding]);
  const { rows: [{ room }] } = await pg.query<{ room: { id: string; join_token: string; reader_token: string } }>(
    "select manage_rehearsal($1,'create') as room", [wedding],
  );
  const request = crypto.randomUUID();
  await pg.exec("set role service_role");
  const send = () => pg.query("select record_guest_story($1,$2,null,'Guest message','Lots of love to you both!','Jo',50) as result", [room.join_token, request]);
  expect((await send()).rows).toEqual([{ result: "saved" }]);
  expect((await send()).rows).toEqual([{ result: "duplicate" }]);
  const { rows: [message] } = await pg.query<{ id: string; status: string; photo_path: null; revision: number }>(
    "select id,status,photo_path,revision from guest_stories where room_id=$1", [room.id],
  );
  expect(message).toMatchObject({ status: "pending", photo_path: null, revision: 1 });
  const moderate = (action: string, revision: number) => pg.query(
    "select moderate_guest_story($1,$2,$3,$4,'Guest message','Lots of love to you both!','Jo') as result",
    [room.id, message.id, revision, action],
  );
  await asUser(bob);
  await expect(moderate("approve", 1)).rejects.toThrow(/unavailable/);
  await asUser(alice);
  expect((await moderate("approve", 1)).rows).toEqual([{ result: true }]);
  expect((await moderate("pin", 2)).rows).toEqual([{ result: false }]);
  expect((await pg.query("select caption from guest_stories where room_id=$1 and status='approved'", [room.id])).rows)
    .toEqual([{ caption: "Lots of love to you both!" }]);
  await pg.exec("set role service_role");
  const edition = await pg.query<{ stories: unknown[] }>("select read_guest_edition($1)->'stories' as stories", [room.reader_token]);
  expect(edition.rows).toEqual([{ stories: [] }]);
  await expect(pg.query("select retire_wedding_data($1,$2,'story',$3)", [alice, wedding, message.id])).rejects.toThrow(/Archive/);
  await asUser(alice);
  expect((await moderate("remove", 2)).rows).toEqual([{ result: true }]);
  await pg.exec("set role service_role");
  await pg.query("select retire_wedding_data($1,$2,'story',$3)", [alice, wedding, message.id]);
  expect((await pg.query("select id from guest_stories where id=$1", [message.id])).rows).toEqual([]);
  await pg.query("select retire_wedding_data($1,$2,'delete')", [alice, wedding]);
});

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
  expect(dateLine(null)).toBe("");
});

test("only a wedding owner can manage and read its rehearsal stories", async () => {
  await asUser(alice);
  const room = await pg.query<{ room: { id: string; join_token: string } }>(
    "select manage_rehearsal($1, 'create') as room", [id],
  );
  const { id: roomId, join_token: token } = room.rows[0].room;
  await asUser(bob);
  await expect(pg.query("select manage_rehearsal($1, 'replace')", [id])).rejects.toThrow(/Wedding unavailable/);
  expect((await pg.query("select * from guest_rooms")).rows).toEqual([]);
  await expect(pg.exec("select start_guest_demo('lahore')")).rejects.toThrow(/permission denied/);

  const requestId = crypto.randomUUID();
  async function submit(join = token, request = requestId) {
    const photo = roomId + "/" + crypto.randomUUID() + ".jpg";
    const { rows } = await pg.query<{ result: string }>(
      "select record_guest_story($1, $2, $3, 'Cake on the dance floor', '', '', 50) as result", [join, request, photo],
    );
    return rows[0].result;
  }

  await expect(submit()).rejects.toThrow(/permission denied/);
  await pg.exec("set role anon");
  await expect(pg.exec("select * from guest_stories")).rejects.toThrow(/permission denied/);
  await pg.exec("set role service_role");
  expect(await submit()).toBe("saved");
  expect(await submit()).toBe("duplicate");
  await asUser(bob);
  expect((await pg.query("select * from guest_stories")).rows).toEqual([]);
  await asUser(alice);
  expect((await pg.query("select status from guest_stories")).rows).toEqual([{ status: "pending" }]);
  await pg.query("select manage_rehearsal($1, 'pause')", [id]);
  await pg.exec("set role service_role");
  expect(await submit(token, crypto.randomUUID())).toBe("paused");
  await asUser(alice);
  await pg.query("select manage_rehearsal($1, 'resume')", [id]);
  const replaced = await pg.query<{ room: { join_token: string } }>("select manage_rehearsal($1, 'replace') as room", [id]);
  const next = replaced.rows[0].room.join_token;
  await pg.exec("set role service_role");
  expect(await submit(token, crypto.randomUUID())).toBe("missing");
  for (let i = 1; i < 5; i++) expect(await submit(next, crypto.randomUUID())).toBe("saved");
  expect(await submit(next, crypto.randomUUID())).toBe("full");
  expect(await submit(next)).toBe("duplicate");
});

test("demo links are distinct and expire without exposing the other demo's stories", async () => {
  await pg.exec("set role service_role");
  type Room = { id: string; join_token: string; editor_token: string; screen_layout: string };
  const { rows } = await pg.query<{ room: Room }>("select start_guest_demo('lahore') as room from generate_series(1,2)");
  const [first, second] = rows.map(row => row.room);
  expect(first.screen_layout).toBe("gallery");
  expect(second.screen_layout).toBe("gallery");
  expect(first.join_token).not.toBe(second.join_token);
  expect(first.editor_token).not.toBe(first.join_token);
  const photo = first.id + "/" + crypto.randomUUID() + ".jpg";
  const request = crypto.randomUUID();
  const submit = "select record_guest_story($1, $2, $3, 'The first dance', '', '', 12) as result";
  expect((await pg.query(submit, [first.join_token, request, photo])).rows).toEqual([{ result: "saved" }]);
  expect((await pg.query("select status from guest_stories where room_id = $1", [second.id])).rows).toEqual([]);
  await pg.exec("reset role");
  await pg.query("update guest_rooms set expires_at = now() - interval '1 second' where id = $1", [first.id]);
  await pg.exec("set role service_role");
  expect((await pg.query(submit, [first.join_token, request, photo])).rows).toEqual([{ result: "missing" }]);
  await pg.query("select discard_expired_guest_demos($1)", [[first.id, second.id]]);
  expect((await pg.query("select id from guest_rooms where sample = 'lahore'")).rows).toEqual([{ id: second.id }]);
});

test("only the owner can moderate a rehearsal, and its reader sees approved stories in publication order", async () => {
  await asUser(alice);
  const weddingId = crypto.randomUUID();
  await pg.query("insert into weddings (id, partner_one, partner_two, wedding_date) values ($1, 'Lea', 'Ben', '2027-06-01')", [weddingId]);
  const { rows: [{ room }] } = await pg.query<{ room: { id: string; reader_token: string; join_token: string } }>(
    "select manage_rehearsal($1, 'create') as room", [weddingId],
  );
  await pg.exec("set role service_role");
  for (const headline of ["The rehearsal dinner", "Flowers on every table", "Guests take their seats"]) {
    await pg.query("select record_guest_story($1,$2,$3,$4,'','',50)", [room.join_token, crypto.randomUUID(),
      room.id + "/" + crypto.randomUUID() + ".jpg", headline]);
  }
  const { rows: [first, second, third] } = await pg.query<{ id: string; headline: string }>(
    "select id, headline from guest_stories where room_id = $1 order by created_at limit 3", [room.id],
  );
  const action = "select moderate_guest_story($1,$2,$3,$4,$5,'The caption','The byline',$6) as changed";
  function moderate(story: typeof first, revision: number, operation: string, key: string | null = null) {
    return pg.query(action, [room.id, story.id, revision, operation, "Edited " + story.headline, key]);
  }
  async function published() {
    await pg.exec("set role service_role");
    const { rows: [{ edition }] } = await pg.query<{ edition: { stories: { id: string; headline: string }[] } }>(
      "select read_guest_edition($1) as edition", [room.reader_token],
    );
    return edition.stories.map(story => [story.id, story.headline]);
  }

  expect(await published()).toEqual([]);
  await expect(moderate(first, 1, "approve", room.reader_token)).rejects.toThrow(/Inbox unavailable/);
  await asUser(bob);
  await expect(moderate(first, 1, "approve")).rejects.toThrow(/Inbox unavailable/);
  await expect(pg.query("select set_guest_screen($1,'single')", [room.id])).rejects.toThrow(/Screen unavailable/);
  await asUser(alice);
  await expect(pg.query("select read_guest_edition($1)", [room.reader_token])).rejects.toThrow(/permission denied/);
  expect((await moderate(third, 1, "decline")).rows).toEqual([{ changed: true }]);
  expect((await moderate(first, 1, "save")).rows).toEqual([{ changed: true }]);
  expect((await moderate(first, 1, "approve")).rows).toEqual([{ changed: false }]);
  await pg.exec("reset role");
  const topic = "edition:" + room.reader_token;
  expect((await pg.query("select payload from realtime.messages where topic = $1", [topic])).rows).toEqual([]);
  await asUser(alice);
  expect((await moderate(second, 1, "approve")).rows).toEqual([{ changed: true }]);
  expect((await moderate(first, 2, "approve")).rows).toEqual([{ changed: true }]);
  expect(await published()).toEqual([[first.id, "Edited " + first.headline], [second.id, "Edited " + second.headline]]);
  await asUser(alice);
  await pg.query("select set_guest_screen($1,'single');", [room.id]);
  await pg.query("select set_guest_screen($1,p_paused => true);", [room.id]);
  await pg.query("select manage_rehearsal($1,'replace')", [weddingId]);
  const { rows: [saved] } = await pg.query("select reader_token, screen_layout, rotation_paused from guest_rooms where id = $1", [room.id]);
  expect(saved).toEqual({ reader_token: room.reader_token, screen_layout: "single", rotation_paused: true });
  expect((await moderate(first, 3, "remove")).rows).toEqual([{ changed: true }]);
  expect(await published()).toEqual([[second.id, "Edited " + second.headline]]);

  await pg.exec("set role anon");
  await expect(pg.query("select read_guest_edition($1)", [room.reader_token])).rejects.toThrow(/permission denied/);
  await pg.query("select set_config('request.topic', $1, false)", [topic]);
  const messages = (await pg.query<{ payload: object; private: boolean; topic: string }>(
    "select payload, private, topic from realtime.messages",
  )).rows;
  expect(messages).toHaveLength(6);
  expect(messages.every(message => message.private && message.topic === topic && JSON.stringify(message.payload) === "{}")).toBe(true);
});

test("a demo editor key can publish only in its own demo and expires with the edition", async () => {
  await pg.exec("set role service_role");
  type Room = { id: string; join_token: string; editor_token: string; reader_token: string };
  const { rows } = await pg.query<{ room: Room }>("select start_guest_demo('brooklyn') as room from generate_series(1,2)");
  const [first, second] = rows.map(row => row.room);
  expect(new Set([first.join_token, first.editor_token, first.reader_token]).size).toBe(3);
  const file = first.id + "/" + crypto.randomUUID() + ".jpg";
  await pg.query("select record_guest_story($1,$2,$3,'Confetti','','',15)", [first.join_token, crypto.randomUUID(), file]);
  const { rows: [story] } = await pg.query<{ id: string }>("select id from guest_stories where room_id = $1", [first.id]);
  const approve = "select moderate_guest_story($1,$2,1,'approve','Confetti','','',$3) as changed";
  await expect(pg.query(approve, [first.id, story.id, second.editor_token])).rejects.toThrow(/Inbox unavailable/);
  expect((await pg.query(approve, [second.id, story.id, second.editor_token])).rows).toEqual([{ changed: false }]);
  expect((await pg.query(approve, [first.id, story.id, first.editor_token])).rows).toEqual([{ changed: true }]);
  for (const key of [first.join_token, first.editor_token]) {
    expect((await pg.query("select read_guest_edition($1) as edition", [key])).rows).toEqual([{ edition: null }]);
  }
  expect((await pg.query("select read_guest_edition($1)->'stories' as stories", [second.reader_token])).rows).toEqual([{ stories: [] }]);
  await pg.exec("reset role");
  await pg.query("update guest_rooms set expires_at = now() where id = $1", [first.id]);
  await pg.exec("set role service_role");
  expect((await pg.query("select read_guest_edition($1) as edition", [first.reader_token])).rows).toEqual([{ edition: null }]);
  await expect(pg.query(approve, [first.id, story.id, first.editor_token])).rejects.toThrow(/Inbox unavailable/);
});

test("helpers only moderate, revocation takes effect and a reset retires private photos", async () => {
  await asUser(alice);
  const wedding = crypto.randomUUID();
  await pg.query("insert into weddings (id, partner_one, partner_two, wedding_date) values ($1,'Ali','Mia','2028-01-01')",[wedding]);
  await pg.query("select manage_rehearsal($1,'create')",[wedding]);
  type Room = { id:string; helper_token:string; reader_token:string; join_token:string };
  const { rows: [{room}] } = await pg.query<{room: Room}>("select manage_rehearsal($1,'helper') as room",[wedding]);
  await pg.exec("set role service_role");
  const photo = room.id + "/" + crypto.randomUUID() + ".jpg";
  await pg.query("select record_guest_story($1,$2,$3,'First dance','','',50)",[room.join_token,crypto.randomUUID(),photo]);
  const {rows:[{id}]} = await pg.query<{id:string}>("select id from guest_stories where room_id=$1",[room.id]);
  const moderate = (revision:number, action:string) => pg.query("select moderate_guest_story($1,$2,$3,$4,'Dance','','',$5) as ok",[room.id,id,revision,action,room.helper_token]);
  const lookup = () => pg.query("select edition_photo($1,$2) as path",[room.reader_token,id]);
  expect((await lookup()).rows).toEqual([{path:null}]);
  for (const [i,action] of ["decline","restore","approve","pin"].entries()) {
    expect((await moderate(i+1,action)).rows).toEqual([{ok:true}]);
  }
  expect((await lookup()).rows).toEqual([{path:photo}]);
  await expect(pg.query("select set_guest_screen($1,'single',true,$2)",[room.id,room.helper_token])).rejects.toThrow(/unavailable/);
  await asUser(alice);
  await pg.query("select manage_rehearsal($1,'revoke')",[wedding]);
  await expect(pg.query("select retire_wedding_data($1,$2,'reset')",[alice,wedding])).rejects.toThrow(/permission denied/);
  await pg.exec("set role service_role");
  await expect(moderate(5,"remove")).rejects.toThrow(/unavailable/);
  await expect(pg.query("select retire_wedding_data($1,$2,'reset')",[bob,wedding])).rejects.toThrow(/unavailable/);
  await pg.query("select retire_wedding_data($1,$2,'reset')",[alice,wedding]);
  expect((await lookup()).rows).toEqual([{path:null}]);
  expect((await pg.query("select path from retired_photos where path=$1",[photo])).rows).toEqual([{path:photo}]);
  expect((await pg.query("select id from guest_rooms where wedding_id=$1 and id<>$2",[wedding,room.id])).rows).toHaveLength(1);
});

test("verified activation is isolated, idempotent and admits exactly 200 stories", async () => {
  await asUser(alice);
  const wedding=crypto.randomUUID();
  await pg.query("insert into weddings(id,partner_one,partner_two,wedding_date) values ($1,'Jo','Ana','2027-06-11')",[wedding]);
  type Room={id:string;join_token:string;reader_token:string};
  const {rows:[{room}]}=await pg.query<{room:Room}>("select manage_rehearsal($1,'create') as room",[wedding]);
  const activate=(owner:string,ref="verified-1")=>pg.query("select activate_wedding_edition($1,$2,$3) as id",[wedding,owner,ref]);
  const reserve = (owner: string, expiredSession: string | null = null) =>
    pg.query<{ checkout: { id: string; session_id: string | null } | null }>(
      "select reserve_wedding_checkout($1,$2,'https://example.com',$3) as checkout",
      [wedding, owner, expiredSession],
    ).then(({ rows }) => rows[0].checkout);
  await expect(activate(alice)).rejects.toThrow(/permission denied/);
  await expect(reserve(alice)).rejects.toThrow(/permission denied/);
  await expect(pg.query("select * from wedding_checkout")).rejects.toThrow(/permission denied/);
  await pg.exec("set role service_role");
  await expect(activate(bob)).rejects.toThrow(/unavailable/);
  expect(await reserve(bob)).toBeNull();
  const reservation = await reserve(alice);
  expect(reservation?.session_id).toBeNull();
  expect(await reserve(alice)).toEqual(reservation);
  const expiredSession = "cs_test_expired";
  await pg.query("update wedding_checkout set session_id=$1 where id=$2", [expiredSession, reservation?.id]);
  expect(await reserve(alice, "cs_test_other")).toEqual({ ...reservation, session_id: expiredSession });
  const replacement = await reserve(alice, expiredSession);
  expect(replacement?.id).not.toBe(reservation?.id);
  expect(await reserve(alice, expiredSession)).toEqual(replacement);
  const add=(r:Room,n=1)=>pg.query<{result:string}>("select record_guest_story($1,gen_random_uuid(),$2||gen_random_uuid()::text||'.jpg','Dance','','',50) as result from generate_series(1,$3::integer)",[r.join_token,r.id+"/",n]);
  await add(room);
  const result=await activate(alice);
  expect((await activate(alice)).rows).toEqual(result.rows);
  expect(await reserve(alice)).toBeNull();
  await expect(activate(alice,"different")).rejects.toThrow(/Already activated/);
  expect((await add(room)).rows).toEqual([{result:"missing"}]);
  expect((await pg.query("select read_guest_edition($1) as edition",[room.reader_token])).rows).toEqual([{edition:null}]);
  await asUser(alice);
  expect((await pg.query("select revision,access_level from weddings where id=$1", [wedding])).rows)
    .toEqual([{ revision: 1, access_level: "paid" }]);
  const rows=(await pg.query<Room>("select * from guest_rooms where wedding_id=$1",[wedding])).rows;
  expect(rows).toHaveLength(1);
  const live=rows[0];
  expect(live.id).not.toBe(room.id);
  expect((await pg.query("select id from guest_stories where room_id=$1",[room.id])).rows).toEqual([]);
  await pg.exec("set role service_role");
  expect((await add(live,200)).rows.every(row=>row.result==="saved")).toBe(true);
  expect((await add(live)).rows).toEqual([{result:"full"}]);
  await expect(pg.query("select retire_wedding_data($1,$2,'reset')",[alice,wedding])).rejects.toThrow(/Invalid action/);
  await pg.query("select retire_wedding_data($1,$2,'delete')",[alice,wedding]);
  expect((await pg.query("select id from guest_rooms where wedding_id=$1",[wedding])).rows).toEqual([]);
  expect((await pg.query("select id from wedding_checkout where wedding_id=$1", [wedding])).rows).toEqual([]);
});

test("measured story retries and repeated fulfillment queue one event per committed outcome", async () => {
  await asUser(alice);
  const wedding = crypto.randomUUID();
  const browser = crypto.randomUUID();
  const checkoutBrowser = crypto.randomUUID();
  const visit = crypto.randomUUID();
  const attempt = crypto.randomUUID();
  const request = crypto.randomUUID();
  await pg.query("insert into weddings(id,partner_one,partner_two,wedding_date) values ($1,'Private first name','Private second name','2027-07-11')", [wedding]);
  const { rows: [{ room }] } = await pg.query<{ room: { id: string; join_token: string } }>("select manage_rehearsal($1,'create') as room", [wedding]);
  await expect(pg.query("select claim_afterglow_analytics('preview')")).rejects.toThrow(/permission denied/);
  await pg.exec("set role service_role");
  const measured = () => pg.query("select record_guest_story_measured($1,$2,$3,'Private headline','Private caption','Private byline',50,null,'preview',$4,$5,$6) as result",
    [room.join_token, request, `${room.id}/${crypto.randomUUID()}.jpg`, browser, visit, attempt]);
  expect((await measured()).rows).toEqual([{ result: "saved" }]);
  expect((await measured()).rows).toEqual([{ result: "duplicate" }]);
  await pg.query("select reserve_wedding_checkout($1,$2,'https://example.com',null)", [wedding, alice]);
  const update = "update wedding_checkout set session_id='cs_test_measured', analytics_browser_id=$2, analytics_visit_id=$3, analytics_environment='preview' where wedding_id=$1";
  await pg.query(update, [wedding, checkoutBrowser, visit]);
  await pg.query(update, [wedding, checkoutBrowser, visit]);
  for (let i = 0; i < 2; i++) await pg.query("select activate_wedding_edition($1,$2,'cs_test_measured')", [wedding, alice]);

  expect((await pg.query("select * from claim_afterglow_analytics('production')")).rows).toEqual([]);
  const claim = () => pg.query<{ uuid: string; event: string; distinct_id: string; timestamp: string; properties: object; attempts: number }>(
    "select * from claim_afterglow_analytics('preview') order by event",
  );
  const { rows: events } = await claim();
  expect(events.map(event => event.event)).toEqual(["checkout_started", "guest_story_submitted", "wedding_edition_unlocked"]);
  const [checkout, story, paid] = events;
  expect(story.distinct_id).toBe(browser);
  expect(story.properties).toMatchObject({ room_id: room.id, wedding_id: wedding, visit_id: visit, attempt_id: attempt, mode: "rehearsal" });
  expect(checkout.distinct_id).toBe(checkoutBrowser);
  expect(paid.properties).toMatchObject({ wedding_id: wedding, payment_mode: "test", amount_minor: 3900 });
  expect(JSON.stringify(events)).not.toMatch(/private|cs_test|\.jpg/i);
  expect((await claim()).rows).toEqual([]);
  await pg.exec("reset role");
  await pg.query("update afterglow_analytics_outbox set next_attempt_at=now() where uuid=$1", [story.uuid]);
  await pg.exec("set role service_role");
  expect((await claim()).rows).toEqual([{ ...story, attempts: 2 }]);
});

test("host settings control automatic publication, photo count and private game totals",async()=>{
 await asUser(alice);
 const wedding=crypto.randomUUID(), question=crypto.randomUUID(), voter=crypto.randomUUID();
 await pg.query("insert into weddings(id,partner_one,partner_two,wedding_date) values ($1,'Ava','Kai','2027-07-11')",[wedding]);
 const {rows:[{room}]}=await pg.query<{room:{id:string;join_token:string;reader_token:string}}>("select manage_rehearsal($1,'create') as room",[wedding]);
 const settings="select configure_reception($1,6,true,$2)";
 const params=[room.id,JSON.stringify([{id:question,prompt:"Sing first?",answer:"first"}])];
 await asUser(bob);
 await expect(pg.query(settings,params)).rejects.toThrow();
 await asUser(alice);
 await pg.query("select manage_rehearsal($1,'helper')",[wedding]);
 const helper=(await pg.query<{helper_token:string}>("select helper_token from guest_rooms where id=$1",[room.id])).rows[0].helper_token;
 await pg.exec("set role service_role");
 await pg.query("select configure_reception(p_room=>$1,p_editor=>$2,p_layout=>'gallery',p_count=>4)",[room.id,helper]);
 await expect(pg.query("select configure_reception(p_room=>$1,p_editor=>$2,p_questions=>'[]')",[room.id,helper])).rejects.toThrow();
 await asUser(alice);
 await pg.query(settings,params);
 await expect(pg.query("select configure_reception($1,13)",[room.id])).rejects.toThrow();
 await pg.exec("set role service_role");
 const ballot=(choice:string)=>pg.query("select vote_guest_game($1,$2,$3,$4) as voted",[room.join_token,question,voter,choice]);
 expect((await ballot("first")).rows).toEqual([{voted:true}]);
 await ballot("second");await ballot("second");
 await pg.query("select record_guest_story($1,$2,$3,'First dance','The band played','',50)",[room.join_token,crypto.randomUUID(),room.id+"/"+crypto.randomUUID()+".jpg"]);
 await pg.query("select record_guest_story($1,$2,null,'Note','Cheers','',50)",[room.join_token,crypto.randomUUID()]);
 const result=await pg.query<{edition:{stories:unknown[]}}>("select read_guest_edition($1) as edition",[room.reader_token]);
 const edition=result.rows[0].edition;
 expect(edition).toMatchObject({screen_count:6});
 expect(edition.stories).toHaveLength(1);
 expect(edition).not.toHaveProperty("questions");
 expect(edition).not.toHaveProperty("tallies");
 await asUser(alice);
 expect((await pg.query("select tallies from guest_rooms where id=$1",[room.id])).rows).toEqual([{tallies:{[question]:[0,1]}}]);
 expect((await pg.query("select status from guest_stories where room_id=$1 and photo_path is null",[room.id])).rows).toEqual([{status:"pending"}]);
});

test("an open rehearsal caps photos and notes separately and invalidates the editor key on claim", async () => {
  const id = crypto.randomUUID(), editor = crypto.randomUUID();
  const details = {partner_one:"Ava",partner_two:"Kai",wedding_date:"2027-05-25",publication:"The Lakeside Times",
    venue:"",opening_story:"",editor_note:"",crop:50};
  await pg.exec("set role service_role");
  const start = () => pg.query<{room:{id:string;join_token:string;reader_token:string;note_capacity:number}}>(
    "select start_open_rehearsal($1,$2,$3,null) as room", [id,editor,JSON.stringify(details)],
  );
  const {room}=(await start()).rows[0];
  expect(room.note_capacity).toBe(3);
  expect((await start()).rows[0].room.id).toBe(room.id);
  const submit = async (photo:boolean) => (await pg.query<{result:string}>(
    "select record_guest_story($1,$2,$3,'A first dance','A note','',50) as result",
    [room.join_token,crypto.randomUUID(),photo?room.id+"/"+crypto.randomUUID()+".jpg":null],
  )).rows[0].result;
  for(let i=0;i<5;i++) expect(await submit(true)).toBe("saved");
  expect(await submit(true)).toBe("full");
  expect((await pg.query<{edition:{availability:string}}>("select read_guest_edition($1) as edition",[room.reader_token])).rows[0].edition.availability).toBe("open");
  for(let i=0;i<3;i++) expect(await submit(false)).toBe("saved");
  expect(await submit(false)).toBe("full");
  await asUser(alice);
  expect((await pg.query("select id from weddings where id=$1",[id])).rows).toEqual([]);
  await pg.exec("set role service_role");
  const claim = async (key:string,user:string) =>
    (await pg.query<{claimed:boolean}>("select claim_open_rehearsal($1,$2,$3) as claimed",[id,key,user])).rows[0].claimed;
  expect(await claim(crypto.randomUUID(),alice)).toBe(false);
  expect(await claim(editor,alice)).toBe(true);
  expect(await claim(editor,alice)).toBe(true);
  expect(await claim(editor,bob)).toBe(false);
  await asUser(alice);
  expect((await pg.query("select editor_token,expires_at from guest_rooms where id=$1",[room.id])).rows)
    .toEqual([{editor_token:null,expires_at:null}]);
  expect((await pg.query("select id from weddings where id=$1",[id])).rows).toEqual([{id}]);
});

test("a rehearsal editor can change the guest page and projector without exposing guest settings in the edition",async()=>{
  await pg.exec("set role service_role");
  const id=crypto.randomUUID(), editor=crypto.randomUUID();
  const details={partner_one:"Zoya",partner_two:"Tariq",wedding_date:"2027-05-25",venue:"",opening_story:"",editor_note:"",crop:50};
  const {room}=(await pg.query<{room:{id:string;reader_token:string}}>(
    "select start_open_rehearsal($1,$2,$3,null) as room",[id,editor,JSON.stringify(details)]
  )).rows[0];
  const setting=(kind:string,value:object,key=editor)=>pg.query(
    "select save_presentation($1,$2,$3,$4)",[room.id,kind,JSON.stringify(value),key]);
  const guest={theme:"garden",accent:"#304b3f",showCover:true,showDate:false,photoTitle:"Reception photos",thanks:"Thanks for joining us."};
  const projector={custom:true,count:8,columns:4,gap:8,background:"#121212",ink:"#ffffff",fit:"contain",
    text:"below",textSize:110,captions:true,bylines:false,masthead:true,qr:"left"};
  await expect(setting("guest",guest,crypto.randomUUID())).rejects.toThrow(/Room unavailable/);
  await setting("guest",guest);
  await setting("projector",projector);
  await expect(setting("projector",{...projector,count:99})).rejects.toThrow(/Invalid projector settings/);
  const {edition}=(await pg.query<{edition:Record<string,unknown>}>(
    "select read_guest_edition($1) as edition",[room.reader_token]
  )).rows[0];
  expect(edition.projector_style).toEqual(projector);
  expect(edition).not.toHaveProperty("guest_style");
});

test("a new rehearsal is seeded with hidden sample content that never counts toward its limits", async () => {
  await pg.exec("set role service_role");
  const id = crypto.randomUUID(), editor = crypto.randomUUID();
  const details = { partner_one: "Emma", partner_two: "James", wedding_date: "2027-06-12", venue: "", opening_story: "",
    editor_note: "", crop: 50 };
  type Room = { id: string; join_token: string; reader_token: string; questions: { id: string; prompt: string }[];
    sample_tallies: Record<string, [number, number]>; show_samples: boolean };
  const { room } = (await pg.query<{ room: Room }>("select start_open_rehearsal($1,$2,$3,null) as room",
    [id, editor, JSON.stringify(details)])).rows[0];
  // Seeded but hidden until the couple starts the tour or turns sample content on.
  expect(room.show_samples).toBe(false);
  expect(room.questions.map(q => q.prompt)).toEqual(["cry during the vows?", "be first on the dance floor?"]);
  expect(room.sample_tallies).toEqual({ [room.questions[0].id]: [18, 7], [room.questions[1].id]: [9, 16] });
  const { rows } = await pg.query<{ kind: string; status: string; count: number }>(
    "select case when photo_path is null then 'note' else 'photo' end as kind, status, count(*)::int as count from guest_stories where room_id=$1 and sample group by 1,2 order by 1,2",
    [room.id]);
  expect(rows).toEqual([
    { kind: "note", status: "approved", count: 2 }, { kind: "note", status: "pending", count: 2 },
    { kind: "photo", status: "approved", count: 5 }, { kind: "photo", status: "declined", count: 1 },
    { kind: "photo", status: "pending", count: 3 },
  ]);
  expect((await pg.query("select headline from guest_stories where room_id=$1 and photo_path='sample/exit-confetti.webp'", [room.id])).rows)
    .toEqual([{ headline: "Emma & James make it official" }]);
  // A second rehearsal shares the same static sample files.
  const other = (await pg.query<{ room: Room }>("select start_open_rehearsal($1,$2,$3,null) as room",
    [crypto.randomUUID(), crypto.randomUUID(), JSON.stringify(details)])).rows[0].room;
  expect((await pg.query("select count(*)::int as count from guest_stories where room_id=$1", [other.id])).rows).toEqual([{ count: 13 }]);
  await pg.exec("reset role");
  await expect(pg.query("insert into guest_stories(room_id,request_id,photo_path,headline,crop) values ($1,gen_random_uuid(),'sample/cake.webp','Fake',50)", [room.id]))
    .rejects.toThrow(/guest_stories_photo_path_check/);
  await pg.exec("set role service_role");

  const edition = async () => (await pg.query<{ edition: { availability: string; stories: { photo_path: string }[] } }>(
    "select read_guest_edition($1) as edition", [room.reader_token])).rows[0].edition;
  expect((await edition()).stories).toHaveLength(0);
  expect((await pg.query("select set_sample_content($1,true,$2) as ok", [room.id, editor])).rows).toEqual([{ ok: true }]);
  expect((await edition()).stories).toHaveLength(5);
  const submit = async (photo: boolean) => (await pg.query<{ result: string }>(
    "select record_guest_story($1,gen_random_uuid(),$2,'Our first dance','Congrats!','',50) as result",
    [room.join_token, photo ? room.id + "/" + crypto.randomUUID() + ".jpg" : null])).rows[0].result;
  for (let i = 0; i < 5; i++) expect(await submit(true)).toBe("saved");
  expect(await submit(true)).toBe("full");
  for (let i = 0; i < 3; i++) expect(await submit(false)).toBe("saved");
  expect(await submit(false)).toBe("full");
  expect((await edition()).availability).toBe("full");

  await pg.exec("reset role");
  await pg.query("update guest_rooms set expires_at=now()-interval '1 minute' where id=$1", [room.id]);
  await pg.exec("set role service_role");
  await pg.query("select discard_expired_guest_demos($1)", [[room.id]]);
  expect((await pg.query("select path from retired_photos where path like 'sample/%'")).rows).toEqual([]);
  expect((await pg.query("select count(*)::int as count from retired_photos where path like $1", [room.id + "/%"])).rows).toEqual([{ count: 5 }]);
});

test("going live hides sample content until the couple turns it on, and the first guest photo turns it off", async () => {
  await pg.exec("set role service_role");
  const id = crypto.randomUUID(), editor = crypto.randomUUID();
  const details = { partner_one: "Emma", partner_two: "James", wedding_date: "2099-06-12", venue: "", opening_story: "",
    editor_note: "", crop: 50 };
  await pg.query("select start_open_rehearsal($1,$2,$3,null)", [id, editor, JSON.stringify(details)]);
  expect((await pg.query<{ claimed: boolean }>("select claim_open_rehearsal($1,$2,$3) as claimed", [id, editor, alice])).rows[0].claimed).toBe(true);
  const rehearsalQuestions = (await pg.query<{ questions: unknown }>("select questions from guest_rooms where wedding_id=$1", [id])).rows[0].questions;
  const live = (await pg.query<{ id: string }>("select activate_wedding_edition($1,$2,'order-sample') as id", [id, alice])).rows[0].id;
  type Room = { reader_token: string; join_token: string; show_samples: boolean; questions: unknown; sample_tallies: object };
  const room = async () => (await pg.query<Room>("select * from guest_rooms where id=$1", [live])).rows[0];
  const before = await room();
  expect(before.show_samples).toBe(false);
  expect(before.questions).toEqual(rehearsalQuestions);
  expect(Object.keys(before.sample_tallies)).toHaveLength(2);
  expect((await pg.query("select count(*)::int as count from guest_stories where room_id=$1 and sample", [live])).rows).toEqual([{ count: 13 }]);
  const stories = async (preview: boolean) => (await pg.query<{ edition: { stories: unknown[]; sample_preview: boolean } }>(
    "select read_guest_edition($1,$2) as edition", [before.reader_token, preview])).rows[0].edition;
  expect((await stories(true)).stories).toHaveLength(0);

  await asUser(bob);
  await expect(pg.query("select set_sample_content($1,true)", [live])).rejects.toThrow(/unavailable/);
  await asUser(alice);
  expect((await pg.query("select set_sample_content($1,true) as ok", [live])).rows).toEqual([{ ok: true }]);
  await pg.exec("set role service_role");
  expect((await stories(false)).stories).toHaveLength(0);
  expect(await stories(true)).toMatchObject({ sample_preview: true, stories: expect.arrayContaining([expect.anything()]) });
  expect((await stories(true)).stories).toHaveLength(5);

  await pg.query("select record_guest_story($1,gen_random_uuid(),$2,'Hello','','',50)", [before.join_token, live + "/" + crypto.randomUUID() + ".jpg"]);
  expect((await room()).show_samples).toBe(false);
  await asUser(alice);
  expect((await pg.query("select set_sample_content($1,true) as ok", [live])).rows).toEqual([{ ok: false }]);
  await pg.exec("set role service_role");
});

test("a rehearsal editor can change the names, date, title and venue, and step the projector", async () => {
  await pg.exec("set role service_role");
  const id = crypto.randomUUID(), editor = crypto.randomUUID();
  const details = { partner_one: "Emma", partner_two: "James", wedding_date: "2027-06-12", venue: "", opening_story: "",
    editor_note: "", crop: 50 };
  const { room } = (await pg.query<{ room: { id: string } }>("select start_open_rehearsal($1,$2,$3,null) as room",
    [id, editor, JSON.stringify(details)])).rows[0];
  const edit = async (change: object | null, step: number | null = null, key = editor) =>
    (await pg.query<{ ok: boolean }>("select edit_open_rehearsal($1,$2,$3) as ok",
      [key, change && JSON.stringify(change), step])).rows[0].ok;
  const next = { partner_one: " Emily ", partner_two: "Jamie", wedding_date: "2027-09-04", publication: "", venue: "The Old Barn" };
  expect(await edit(next, null, crypto.randomUUID())).toBe(false);
  expect(await edit(next)).toBe(true);
  expect((await pg.query("select partner_one,partner_two,wedding_date::text as date,publication,venue from weddings where id=$1", [id])).rows)
    .toEqual([{ partner_one: "Emily", partner_two: "Jamie", date: "2027-09-04", publication: null, venue: "The Old Barn" }]);
  await expect(edit({ ...next, partner_two: " " })).rejects.toThrow();
  await expect(edit({ ...next, wedding_date: "2027-02-30" })).rejects.toThrow();
  expect(await edit({ ...next, publication: "The Barn Times" })).toBe(true);
  expect((await pg.query("select publication from weddings where id=$1", [id])).rows).toEqual([{ publication: "The Barn Times" }]);

  const screen = async () => (await pg.query<{ screen_step: number; rotation_paused: boolean }>(
    "select screen_step, rotation_paused from guest_rooms where id=$1", [room.id])).rows[0];
  const before = (await screen()).screen_step;
  expect(await edit(null, 1)).toBe(true);
  expect(await screen()).toEqual({ screen_step: before + 1, rotation_paused: true });
  await expect(edit(null, 3)).rejects.toThrow(/Invalid step/);
});

test("a rehearsal can start and stay without a wedding date", async () => {
  await pg.exec("set role service_role");
  const id = crypto.randomUUID(), editor = crypto.randomUUID();
  const details = { partner_one: "Olivia", partner_two: "Noah", wedding_date: null, venue: "", opening_story: "",
    editor_note: "", crop: 50 };
  await pg.query("select start_open_rehearsal($1,$2,$3,null)", [id, editor, JSON.stringify(details)]);
  const date = async () => (await pg.query("select wedding_date from weddings where id=$1", [id])).rows;
  expect(await date()).toEqual([{ wedding_date: null }]);
  const edit = (wedding_date: string | null) => pg.query("select edit_open_rehearsal($1,$2,null)",
    [editor, JSON.stringify({ partner_one: "Olivia", partner_two: "Noah", wedding_date, publication: "", venue: "" })]);
  await edit("2027-09-04");
  expect((await pg.query("select wedding_date::text as d from weddings where id=$1", [id])).rows).toEqual([{ d: "2027-09-04" }]);
  await edit(null);
  expect(await date()).toEqual([{ wedding_date: null }]);
  await expect(edit("1800-01-01")).rejects.toThrow();
});

test("the newspaper layout saves with the rehearsal key, then only for the owner after going live", async () => {
  const wedding = crypto.randomUUID(), editor = crypto.randomUUID();
  const details = {partner_one:"Emma",partner_two:"James",wedding_date:"2027-06-14",publication:null,
    venue:"",opening_story:"",editor_note:"",crop:50};
  const layout = JSON.stringify({ title: "The Emma & James Times", pages: [{ layout: "Lead story", section: "Front page", items: [] }] });
  await pg.exec("set role service_role");
  await pg.query("select start_open_rehearsal($1,$2,$3,null)", [wedding, editor, JSON.stringify(details)]);
  const saveWithKey = async (key: string) =>
    (await pg.query<{ saved: boolean }>("select save_open_rehearsal_layout($1,$2) as saved", [key, layout])).rows[0].saved;
  expect(await saveWithKey(crypto.randomUUID())).toBe(false);
  expect(await saveWithKey(editor)).toBe(true);
  expect(await saveWithKey(editor)).toBe(true);
  expect((await pg.query("select count(*)::int as n from newspaper_layouts where wedding_id=$1", [wedding])).rows).toEqual([{ n: 1 }]);
  await expect(pg.query("select save_open_rehearsal_layout($1,$2)", [editor, "[]"])).rejects.toThrow(/check constraint/);
  await pg.query("select claim_open_rehearsal($1,$2,$3)", [wedding, editor, alice]);
  expect(await saveWithKey(editor)).toBe(false);

  const saveAs = async (user: string) => {
    await asUser(user);
    return (await pg.query<{ saved: boolean }>("select save_newspaper_layout($1,$2) as saved", [wedding, layout])).rows[0].saved;
  };
  expect(await saveAs(bob)).toBe(false);
  expect((await pg.query("select layout from newspaper_layouts where wedding_id=$1", [wedding])).rows).toEqual([]);
  expect(await saveAs(alice)).toBe(true);
  const { rows: [{ revision }] } = await pg.query<{ revision: number }>("select revision from weddings where id=$1", [wedding]);
  expect(await saveAs(alice)).toBe(true);
  // Saving a layout leaves the wedding's editing revision alone.
  expect((await pg.query("select revision from weddings where id=$1", [wedding])).rows).toEqual([{ revision }]);
  expect((await pg.query<{ layout: { title: string } }>("select layout from newspaper_layouts where wedding_id=$1", [wedding])).rows[0].layout.title)
    .toBe("The Emma & James Times");
  await expect(pg.exec("insert into newspaper_layouts values ('" + wedding + "', '{}')")).rejects.toThrow(/permission denied/);
  await pg.exec("reset role");
});
