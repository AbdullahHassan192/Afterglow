-- A live edition has an independent room, links, inbox and quota.
alter table public.guest_rooms
  add column archived boolean not null default false,
  add column capacity integer not null default 5 check (capacity in (5,200)),
  drop constraint guest_rooms_wedding_id_key;
create unique index current_wedding_room on public.guest_rooms(wedding_id) where not archived;

alter policy "Hosts read their rehearsal link" on public.guest_rooms using (
  not archived and exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = (select auth.uid()))
);

-- Kept private. The processor reference is the idempotency key, never a browser entitlement.
create table public.wedding_orders (
  reference text primary key check(length(trim(reference)) between 1 and 255),
  wedding_id uuid unique not null,
  created_at timestamptz default now() not null
);
alter table public.wedding_orders enable row level security;
revoke all on public.wedding_orders from public, anon, authenticated;

-- Only call from a verified paid-order handler. No public checkout calls this.
create function public.activate_wedding_edition(p_wedding uuid,p_owner uuid,p_reference text)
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
  insert into public.guest_rooms(wedding_id,capacity) values(p_wedding,200) returning id into room;
  return room;
end;
$$;
revoke all on function public.activate_wedding_edition(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.activate_wedding_edition(uuid,uuid,text) to service_role;

create or replace function public.manage_rehearsal(p_wedding uuid, p_action text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  room public.guest_rooms;
begin
  perform 1 from public.weddings where id = p_wedding and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Wedding unavailable' using errcode = '42501';
  end if;

  case p_action
    when 'create' then
      insert into public.guest_rooms (wedding_id) values (p_wedding) on conflict (wedding_id) where not archived do nothing;
      select * into room from public.guest_rooms where wedding_id = p_wedding and not archived;
    when 'pause' then
      update public.guest_rooms set open = false where wedding_id = p_wedding and not archived returning * into room;
    when 'resume' then
      update public.guest_rooms set open = true where wedding_id = p_wedding and not archived returning * into room;
    when 'helper' then
      update public.guest_rooms set helper_token = gen_random_uuid() where wedding_id = p_wedding and not archived returning * into room;
    when 'revoke' then
      update public.guest_rooms set helper_token = null where wedding_id = p_wedding and not archived returning * into room;
    when 'rotate' then
      update public.guest_rooms set reader_token = gen_random_uuid(), join_token = gen_random_uuid(), helper_token = null
        where wedding_id = p_wedding and not archived returning * into room;
    when 'replace' then
      update public.guest_rooms set join_token = gen_random_uuid() where wedding_id = p_wedding and not archived returning * into room;
    else
      raise exception 'Invalid rehearsal action' using errcode = '22023';
  end case;
  return to_jsonb(room);
end;
$$;

create or replace function public.can_edit_guest_room(p_room uuid, p_editor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
    where r.id = p_room and not r.archived and (
      w.owner_id = (select auth.uid()) or (r.editor_token = p_editor and r.expires_at > now())
    )
  );
$$;

create or replace function public.notify_guest_edition() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  token uuid;
begin
  case tg_table_name
    when 'guest_stories' then
      select reader_token into token from public.guest_rooms where id = new.room_id;
    when 'weddings' then
      select reader_token into token from public.guest_rooms where wedding_id = new.id and not archived;
    else token := new.reader_token;
  end case;
  if token is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'edition:' || token, true);
  end if;
  return null;
end;
$$;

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
  if (select count(*) from public.guest_stories where room_id = room.id) >= room.capacity then
    return 'full';
  end if;

  insert into public.guest_stories (room_id, request_id, photo_path, headline, caption, byline, crop)
    values (room.id, p_request, p_photo, p_headline, p_caption, p_byline, p_crop);
  return 'saved';
end;
$$;

create or replace function public.read_guest_edition(p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'capacity', r.capacity, 'availability', case when not r.open then 'paused'
      when (select count(*) from public.guest_stories where room_id = r.id) >= r.capacity then 'full' else 'open' end,
    'join_token', r.join_token, 'sample', r.sample, 'screen_layout', r.screen_layout,
    'rotation_paused', r.rotation_paused, 'expires_at', r.expires_at,
    'wedding', case when w.id is not null then jsonb_build_object(
      'partner_one', w.partner_one, 'partner_two', w.partner_two, 'publication', w.publication,
      'wedding_date', w.wedding_date, 'venue', w.venue, 'opening_story', w.opening_story,
      'editor_note', w.editor_note, 'cover_path', w.cover_path, 'crop', w.crop
    ) end,
    'stories', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'headline', s.headline, 'caption', s.caption,
        'byline', s.byline, 'crop', s.crop, 'photo_path', s.photo_path)
        order by s.featured desc, s.published_at desc, s.id desc)
      from public.guest_stories s where s.room_id = r.id and s.status = 'approved'
    ), '[]'::jsonb)
  )
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  where r.reader_token = p_token and not r.archived and (r.expires_at is null or r.expires_at > now());
$$;

create or replace function public.edition_photo(p_token uuid, p_story uuid) returns text
language sql stable set search_path = '' as $$
  select case when p_story is null then w.cover_path else s.photo_path end
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  left join public.guest_stories s on s.room_id = r.id and s.id = p_story and s.status = 'approved'
  where r.reader_token = p_token and not r.archived and (r.expires_at is null or r.expires_at > now());
$$;

create or replace function public.retire_wedding_data(p_owner uuid, p_wedding uuid, p_action text, p_story uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  wedding public.weddings;
  room public.guest_rooms;
begin
  select * into wedding from public.weddings where owner_id = p_owner and id = p_wedding for update;
  if not found then raise exception 'Wedding unavailable'; end if;
  select * into room from public.guest_rooms where wedding_id = p_wedding and not archived for update;
  if p_action = 'story' then
    insert into public.retired_photos(bucket,path)
      select 'guest-photos',photo_path from public.guest_stories
      where id = p_story and room_id = room.id and status in ('declined','removed');
    if not found then raise exception 'Archive this story first'; end if;
    delete from public.guest_stories where id = p_story and room_id = room.id;
    return;
  end if;
  insert into public.retired_photos(bucket,path)
    select 'guest-photos',photo_path from public.guest_stories where room_id in (select id from public.guest_rooms where wedding_id=p_wedding);
  if p_action = 'reset' and wedding.access_level = 'rehearsal' and room.id is not null then
    delete from public.guest_rooms where id = room.id;
    insert into public.guest_rooms(wedding_id) values(p_wedding);
  elsif p_action = 'delete' then
    if wedding.cover_path is not null then
      insert into public.retired_photos(bucket,path) values ('wedding-covers',wedding.cover_path);
    end if;
    delete from public.weddings where id = p_wedding;
  else raise exception 'Invalid action';
  end if;
end;
$$;

-- Only the final slot changes the public invitation. Send no private content.
create function public.notify_capacity() returns trigger language plpgsql security definer set search_path='' as $$
declare
  room public.guest_rooms;
begin
  select * into room from public.guest_rooms where id=coalesce(new.room_id,old.room_id);
  if found and (select count(*) from public.guest_stories where room_id=room.id)
      = room.capacity - (case when tg_op='DELETE' then 1 else 0 end) then
    perform realtime.send('{}'::jsonb,'changed','edition:' || room.reader_token,true);
  end if;
  return null;
end;
$$;
revoke all on function public.notify_capacity() from public,anon,authenticated;
create trigger guest_capacity_changed after insert or delete on public.guest_stories
  for each row execute function public.notify_capacity();
