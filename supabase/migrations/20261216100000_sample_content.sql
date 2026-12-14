-- Sample content: example photos, notes and game votes that show a new rehearsal what a real night looks like.
-- Sample rows never count toward a limit, never reach a photo download and never mix with real votes.

alter table public.guest_stories add column sample boolean not null default false;

-- Every room's sample rows point at the same static files in public/weddings/sample.
alter table public.guest_stories drop constraint guest_stories_check,
  drop constraint guest_stories_photo_path_key,
  add constraint guest_stories_photo_path_check check (
    photo_path is null
    or (not sample and photo_path ~ ('^' || room_id::text || '/[a-f0-9-]{36}[.]jpg$'))
    or (sample and photo_path ~ '^sample/[a-z-]+[.]webp$')
  );
create unique index guest_stories_photo_path_key on public.guest_stories(photo_path) where not sample;

alter table public.guest_rooms
  add column show_samples boolean not null default true,
  add column sample_tallies jsonb not null default '{}';

-- A live wedding stops showing sample content on its wedding day.
create function public.samples_visible(r public.guest_rooms) returns boolean
language sql stable security definer set search_path='' as $$
  select r.show_samples and not exists (
    select 1 from public.weddings w where w.id = r.wedding_id and r.capacity = 200 and w.wedding_date <= current_date
  );
$$;
revoke all on function public.samples_visible(public.guest_rooms) from public, anon;
grant execute on function public.samples_visible(public.guest_rooms) to authenticated, service_role;

create function public.seed_sample_content(p_room uuid, p_questions boolean) returns void
language plpgsql security definer set search_path='' as $$
declare
  one text;
  two text;
  first_question uuid := gen_random_uuid();
  second_question uuid := gen_random_uuid();
begin
  select w.partner_one, w.partner_two into one, two
    from public.guest_rooms g join public.weddings w on w.id = g.wedding_id where g.id = p_room;
  if not found or exists (select 1 from public.guest_stories where room_id = p_room and sample) then return; end if;

  insert into public.guest_stories
    (room_id, request_id, sample, photo_path, headline, caption, byline, crop, status, created_at, published_at)
  select p_room, gen_random_uuid(), true, s.photo, left(s.headline, 72), left(s.caption, 155), s.byline, s.crop, s.status,
    now() - make_interval(mins => s.age),
    case when s.status = 'approved' then now() - make_interval(mins => s.age - 2) end
  from (values
    ('sample/exit-confetti.webp', one || ' & ' || two || ' make it official',
      'Petals everywhere and not a dry eye on the walk back down the aisle.', 'Lucy', 40, 'approved', 180),
    ('sample/grandpa-dance.webp', 'Grandpa Joe hits the dance floor',
      'He promised one song. He stayed for six and taught the bride his best move.', 'Ben', 35, 'approved', 120),
    ('sample/cake.webp', 'The cake survives (barely)',
      'Three tiers, one wobble, zero casualties. ' || two || ' was on frosting duty.', 'Sophie', 40, 'approved', 100),
    ('sample/speech.webp', 'The best man''s speech brings the house down',
      'Two stories we can''t print and one that made everyone cry.', 'Max', 45, 'approved', 90),
    ('sample/sparklers.webp', 'A sparkler send-off to remember',
      'The whole barn lined up outside to light the way.', 'Hannah', 45, 'approved', 30),
    ('sample/aunt-carol.webp', 'Aunt Carol didn''t make it past the vows',
      'She brought tissues for everyone and still ran out.', 'Tom', 30, 'pending', 20),
    ('sample/bridesmaids-selfie.webp', 'The bridesmaids, one last selfie',
      'Before the shoes came off and the dancing started.', 'Sophie', 25, 'pending', 12),
    ('sample/midnight-fries.webp', 'Midnight fries save the night',
      'Nobody knows who ordered them. Everybody is grateful.', 'Ben', 45, 'pending', 6),
    ('sample/blurry.webp', 'DANCE FLOOR!!!', '', 'Max', 50, 'declined', 60)
  ) as s(photo, headline, caption, byline, crop, status, age);

  insert into public.guest_stories
    (room_id, request_id, sample, photo_path, headline, caption, byline, crop, status, created_at, published_at)
  select p_room, gen_random_uuid(), true, null, 'Guest message', left(s.caption, 155), s.byline, 50, s.status,
    now() - make_interval(mins => s.age),
    case when s.status = 'approved' then now() - make_interval(mins => s.age - 2) end
  from (values
    ('Wishing you a lifetime of Sunday pancakes. Love you both!', 'Aunt Carol', 'approved', 150),
    ('Best wedding we''ve been to. Save us a seat at the anniversary party!', 'Hannah & Tom', 'approved', 70),
    ('Grandpa Joe wants a rematch on the dance floor next year.', 'Lucy', 'pending', 15),
    (one || ', you looked so happy tonight. ' || two || ', you''re stuck with us now!', 'Ben', 'pending', 8)
  ) as s(caption, byline, status, age);

  if p_questions then
    update public.guest_rooms set
      questions = jsonb_build_array(
        jsonb_build_object('id', first_question, 'prompt', 'cry during the vows?', 'answer', 'first'),
        jsonb_build_object('id', second_question, 'prompt', 'be first on the dance floor?', 'answer', 'second')),
      sample_tallies = jsonb_build_object(
        first_question::text, jsonb_build_array(18, 7), second_question::text, jsonb_build_array(9, 16))
    where id = p_room and questions = '[]'::jsonb;
  end if;
end;
$$;
revoke all on function public.seed_sample_content(uuid, boolean) from public, anon, authenticated;
grant execute on function public.seed_sample_content(uuid, boolean) to service_role;

-- Live weddings: the first real guest submission hides sample content for good.
create function public.hide_samples_for_guests() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.guest_rooms set show_samples = false where id = new.room_id and capacity = 200 and show_samples;
  return null;
end;
$$;
revoke all on function public.hide_samples_for_guests() from public, anon, authenticated;
create trigger hide_samples_for_guests after insert on public.guest_stories
  for each row when (not new.sample) execute function public.hide_samples_for_guests();

create function public.set_sample_content(p_room uuid, p_show boolean, p_editor uuid default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  select * into r from public.guest_rooms where id = p_room and not archived for update;
  if not found or not public.can_edit_guest_room(p_room, p_editor) then
    raise exception 'Room unavailable' using errcode = '42501';
  end if;
  if p_show and r.capacity = 200 and (
    exists (select 1 from public.guest_stories where room_id = p_room and not sample)
    or exists (select 1 from public.weddings where id = r.wedding_id and wedding_date <= current_date)
  ) then return false; end if;
  update public.guest_rooms set show_samples = p_show where id = p_room;
  perform public.seed_sample_content(p_room, false);
  return true;
end;
$$;
revoke all on function public.set_sample_content(uuid, boolean, uuid) from public, anon;
grant execute on function public.set_sample_content(uuid, boolean, uuid) to authenticated, service_role;

create trigger sample_content_changed after update of show_samples on public.guest_rooms
  for each row when (old.show_samples is distinct from new.show_samples) execute function public.notify_guest_edition();

-- Limits count real submissions only.
create or replace function public.record_guest_story(
  p_token uuid, p_request uuid, p_photo text, p_headline text, p_caption text, p_byline text, p_crop integer
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  room public.guest_rooms;
begin
  -- Use the same row lock for submissions, pausing and replacing the QR.
  select * into room from public.guest_rooms where join_token = p_token and not archived for update;
  if not found or room.expires_at <= now() then
    return 'missing';
  end if;
  if exists (select 1 from public.guest_stories where room_id = room.id and request_id = p_request) then
    return 'duplicate';
  end if;
  if not room.open then
    return 'paused';
  end if;
  if (select count(*) from public.guest_stories where room_id = room.id and not sample
      and (room.note_capacity is null or (photo_path is null) = (p_photo is null)))
      >= (case when p_photo is null then coalesce(room.note_capacity, room.capacity) else room.capacity end) then
    return 'full';
  end if;

  insert into public.guest_stories (room_id, request_id, photo_path, headline, caption, byline, crop)
    values (room.id, p_request, p_photo, p_headline, p_caption, p_byline, p_crop);
  return 'saved';
end;
$$;

create or replace function public.notify_capacity() returns trigger language plpgsql security definer set search_path='' as $$
declare
  room public.guest_rooms;
begin
  if coalesce(new.sample, old.sample) then return null; end if;
  select * into room from public.guest_rooms where id=coalesce(new.room_id,old.room_id);
  if found and (select count(*) from public.guest_stories where room_id=room.id and not sample)
      = room.capacity - (case when tg_op='DELETE' then 1 else 0 end) then
    perform realtime.send('{}'::jsonb,'changed','edition:' || room.reader_token,true);
  end if;
  return null;
end;
$$;

-- Readers and guests see sample content only in a rehearsal. A live projector shows it only in the
-- couple's own preview (p_samples), and then the screen says so.
drop function public.read_guest_edition(uuid);
create function public.read_guest_edition(p_token uuid, p_samples boolean default false)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'capacity', r.capacity, 'availability', case when not r.open then 'paused'
      when r.note_capacity is not null and (
        (select count(*) from public.guest_stories where room_id=r.id and not sample and photo_path is null)<r.note_capacity
        or (select count(*) from public.guest_stories where room_id=r.id and not sample and photo_path is not null)<r.capacity) then 'open'
      when (select count(*) from public.guest_stories where room_id = r.id and not sample) >= r.capacity then 'full' else 'open' end,
    'join_token', r.join_token, 'sample', r.sample, 'screen_layout', r.screen_layout,
    'rotation_paused', r.rotation_paused, 'screen_interval', r.screen_interval, 'screen_scene', r.screen_scene,
    'screen_step', r.screen_step, 'screen_count', r.screen_count, 'projector_style', r.projector_style,
    'guest_language', r.guest_language, 'expires_at', r.expires_at,
    'sample_preview', r.capacity = 200 and p_samples and public.samples_visible(r),
    'wedding', case when w.id is not null then jsonb_build_object(
      'partner_one', w.partner_one, 'partner_two', w.partner_two, 'publication', w.publication,
      'wedding_date', w.wedding_date, 'venue', w.venue, 'opening_story', w.opening_story,
      'editor_note', w.editor_note, 'cover_path', w.cover_path, 'crop', w.crop
    ) end,
    'stories', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'headline', s.headline, 'caption', s.caption,
        'byline', s.byline, 'crop', s.crop, 'photo_path', s.photo_path)
        order by s.featured desc, s.published_at desc, s.id desc)
      from public.guest_stories s where s.room_id = r.id and s.status = 'approved' and s.photo_path is not null
        and (not s.sample or (public.samples_visible(r) and (r.capacity <> 200 or p_samples)))
    ), '[]'::jsonb)
  )
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  where r.reader_token = p_token and not r.archived and (r.expires_at is null or r.expires_at > now());
$$;
revoke execute on function public.read_guest_edition(uuid, boolean) from public, anon, authenticated;
grant execute on function public.read_guest_edition(uuid, boolean) to service_role;

-- New rehearsals start with sample content.
create or replace function public.start_open_rehearsal(p_id uuid,p_editor uuid,p_details jsonb,p_cover text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  perform pg_advisory_xact_lock(2867421133);
  select * into r from public.guest_rooms
    where wedding_id=p_id and editor_token=p_editor and not archived and expires_at>now();
  if found then return to_jsonb(r); end if;
  if exists(select 1 from public.weddings where id=p_id) then return null; end if;
  if (select count(*) from public.guest_rooms where expires_at>now())>=250 then return null; end if;
  insert into public.weddings(id,owner_id,partner_one,partner_two,wedding_date,publication,venue,opening_story,editor_note,cover_path,crop)
    values(p_id,null,p_details->>'partner_one',p_details->>'partner_two',(p_details->>'wedding_date')::date,
      p_details->>'publication',p_details->>'venue',p_details->>'opening_story',p_details->>'editor_note',
      p_cover,(p_details->>'crop')::smallint);
  insert into public.guest_rooms(wedding_id,editor_token,expires_at,note_capacity)
    values(p_id,p_editor,now()+interval '24 hours',3) returning * into r;
  perform public.seed_sample_content(r.id, true);
  select * into r from public.guest_rooms where id=r.id;
  return to_jsonb(r);
end;
$$;

-- A rehearsal cover can be added or replaced from the studio.
create function public.set_rehearsal_cover(p_editor uuid, p_cover text, p_crop integer) returns text
language plpgsql security definer set search_path='' as $$
declare
  r public.guest_rooms;
  previous text;
begin
  select * into r from public.guest_rooms
    where editor_token=p_editor and wedding_id is not null and not archived and expires_at>now();
  if not found then return null; end if;
  select cover_path into previous from public.weddings where id=r.wedding_id for update;
  update public.weddings set cover_path=coalesce(p_cover,cover_path), crop=p_crop where id=r.wedding_id;
  return coalesce(p_cover, previous);
end;
$$;
revoke all on function public.set_rehearsal_cover(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.set_rehearsal_cover(uuid,text,integer) to service_role;

-- Going live moves the sample content into the new room, hidden until the couple turns it on.
create or replace function public.copy_rehearsal_preferences() returns trigger
language plpgsql security definer set search_path='' as $$
declare previous public.guest_rooms;
begin
  select * into previous from public.guest_rooms where wedding_id=new.wedding_id and archived and capacity=5 limit 1;
  if found then
    new.questions := previous.questions;
    new.sample_tallies := previous.sample_tallies;
    new.screen_layout := previous.screen_layout;
    new.screen_count := previous.screen_count;
    new.screen_interval := previous.screen_interval;
    new.guest_language := previous.guest_language;
    new.guest_style := previous.guest_style;
    new.projector_style := previous.projector_style;
  end if;
  return new;
end;
$$;

create or replace function public.activate_wedding_edition(p_wedding uuid,p_owner uuid,p_reference text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  wedding public.weddings;
  room uuid;
begin
  select * into wedding from public.weddings where id=p_wedding and owner_id=p_owner for update;
  if not found then raise exception 'Wedding unavailable'; end if;
  if wedding.access_level='paid' then
    if exists(select 1 from public.wedding_orders where reference=p_reference and wedding_id=p_wedding) then
      return (select id from public.guest_rooms where wedding_id=p_wedding and not archived);
    end if;
    raise exception 'Already activated';
  end if;
  insert into public.wedding_orders(reference,wedding_id) values(p_reference,p_wedding);
  update public.guest_rooms set archived=true, open=false, helper_token=null,
    join_token=gen_random_uuid(), reader_token=gen_random_uuid() where wedding_id=p_wedding and not archived;
  update public.weddings set access_level='paid' where id=p_wedding;
  insert into public.guest_rooms(wedding_id,capacity,show_samples) values(p_wedding,200,false) returning id into room;
  perform public.seed_sample_content(room, false);
  return room;
end;
$$;

-- Sample photos are static files, never storage objects to clean up.
create or replace function public.discard_expired_guest_demos(p_rooms uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  -- Claim and cleanup both acquire the wedding lock before the room lock.
  perform w.id from public.weddings w join public.guest_rooms g on g.wedding_id=w.id
    where w.owner_id is null and g.id=any(p_rooms) and g.expires_at<=now() order by w.id for update of w;
  for r in select * from public.guest_rooms where id=any(p_rooms) and expires_at<=now() for update loop
    insert into public.retired_photos(bucket,path)
      select 'guest-photos',s.photo_path from public.guest_stories s
      where s.room_id=r.id and s.photo_path is not null and not s.sample
      on conflict do nothing;
    if r.wedding_id is null then
      delete from public.guest_rooms where id=r.id;
    else
      insert into public.retired_photos(bucket,path) select 'wedding-covers',cover_path from public.weddings
        where id=r.wedding_id and owner_id is null and cover_path is not null on conflict do nothing;
      delete from public.weddings where id=r.wedding_id and owner_id is null;
    end if;
  end loop;
end;
$$;

create or replace function public.retire_wedding_data(p_owner uuid, p_wedding uuid, p_action text, p_story uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  wedding public.weddings;
  room public.guest_rooms;
  retired_path text;
  was_sample boolean;
  fresh uuid;
begin
  select * into wedding from public.weddings where owner_id = p_owner and id = p_wedding for update;
  if not found then raise exception 'Wedding unavailable'; end if;
  select * into room from public.guest_rooms where wedding_id = p_wedding and not archived for update;
  if p_action = 'story' then
    with archived as (
      delete from public.guest_stories
      where id = p_story and room_id = room.id and status in ('declined','removed')
      returning photo_path, sample
    )
    select photo_path, sample into retired_path, was_sample from archived;
    if not found then raise exception 'Archive this submission first'; end if;
    if retired_path is not null and not was_sample then
      insert into public.retired_photos(bucket,path) values ('guest-photos',retired_path);
    end if;
    return;
  end if;
  insert into public.retired_photos(bucket,path)
    select 'guest-photos',photo_path from public.guest_stories
    where photo_path is not null and not sample and room_id in (select id from public.guest_rooms where wedding_id=p_wedding);
  if p_action = 'reset' and wedding.access_level = 'rehearsal' and room.id is not null then
    delete from public.guest_rooms where id = room.id;
    insert into public.guest_rooms(wedding_id) values(p_wedding) returning id into fresh;
    perform public.seed_sample_content(fresh, true);
  elsif p_action = 'delete' then
    if wedding.cover_path is not null then
      insert into public.retired_photos(bucket,path) values ('wedding-covers',wedding.cover_path);
    end if;
    delete from public.weddings where id = p_wedding;
  else raise exception 'Invalid action';
  end if;
end;
$$;
