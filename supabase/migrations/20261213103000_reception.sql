-- Existing rehearsals and their URLs remain valid. Helper access is opt-in.
alter table public.guest_rooms add column helper_token uuid unique;
alter table public.guest_stories add column featured boolean not null default false;
create unique index guest_lead on public.guest_stories(room_id) where featured;

create or replace function public.manage_rehearsal(p_wedding uuid, p_action text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  room public.guest_rooms;
begin
  if not exists (
    select 1 from public.weddings where id = p_wedding and owner_id = (select auth.uid())
  ) then
    raise exception 'Wedding unavailable' using errcode = '42501';
  end if;

  case p_action
    when 'create' then
      insert into public.guest_rooms (wedding_id) values (p_wedding) on conflict (wedding_id) do nothing;
      select * into room from public.guest_rooms where wedding_id = p_wedding;
    when 'pause' then
      update public.guest_rooms set open = false where wedding_id = p_wedding returning * into room;
    when 'resume' then
      update public.guest_rooms set open = true where wedding_id = p_wedding returning * into room;
    when 'helper' then
      update public.guest_rooms set helper_token = gen_random_uuid() where wedding_id = p_wedding returning * into room;
    when 'revoke' then
      update public.guest_rooms set helper_token = null where wedding_id = p_wedding returning * into room;
    when 'rotate' then
      update public.guest_rooms set reader_token = gen_random_uuid(), join_token = gen_random_uuid(), helper_token = null
        where wedding_id = p_wedding returning * into room;
    when 'replace' then
      update public.guest_rooms set join_token = gen_random_uuid() where wedding_id = p_wedding returning * into room;
    else
      raise exception 'Invalid rehearsal action' using errcode = '22023';
  end case;
  return to_jsonb(room);
end;
$$;

create or replace function public.moderate_guest_story(
  p_room uuid, p_story uuid, p_revision integer, p_action text,
  p_headline text, p_caption text, p_byline text, p_editor uuid default null
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.guest_rooms where id = p_room for update;
  if not public.can_edit_guest_room(p_room, p_editor) and not exists (
    select 1 from public.guest_rooms where id = p_room and helper_token = p_editor
  ) then
    raise exception 'Inbox unavailable' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('save', 'approve', 'decline', 'remove', 'restore', 'pin', 'unpin') then
    raise exception 'Invalid moderation action' using errcode = '22023';
  end if;

  if p_action = 'pin' and exists (
    select 1 from public.guest_stories where room_id = p_room and id = p_story
      and revision = p_revision and status = 'approved'
  ) then
    update public.guest_stories set featured = false, revision = revision + 1
      where room_id = p_room and featured and id <> p_story;
  end if;
  update public.guest_stories set
    featured = case when p_action = 'pin' then true when p_action in ('unpin','remove') then false else featured end,
    status = case p_action when 'approve' then 'approved' when 'decline' then 'declined'
      when 'restore' then 'pending' when 'remove' then 'removed' else status end,
    headline = case when p_action in ('save', 'approve') then trim(p_headline) else headline end,
    caption = case when p_action in ('save', 'approve') then trim(p_caption) else caption end,
    byline = case when p_action in ('save', 'approve') then trim(p_byline) else byline end,
    published_at = case when p_action = 'approve' then clock_timestamp() else published_at end,
    revision = revision + 1
  where room_id = p_room and id = p_story and revision = p_revision and (
    (status = 'pending' and p_action in ('save', 'approve', 'decline')) or
    (status = 'approved' and p_action in ('save', 'remove', 'pin', 'unpin')) or
    (status in ('declined','removed') and p_action = 'restore')
  );
  return found;
end;
$$;

create or replace function public.read_guest_edition(p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'availability', case when not r.open then 'paused'
      when (select count(*) from public.guest_stories where room_id = r.id) >= 5 then 'full' else 'open' end,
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
  where r.reader_token = p_token and (r.expires_at is null or r.expires_at > now());
$$;

create function public.edition_photo(p_token uuid, p_story uuid) returns text
language sql stable set search_path = '' as $$
  select case when p_story is null then w.cover_path else s.photo_path end
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  left join public.guest_stories s on s.room_id = r.id and s.id = p_story and s.status = 'approved'
  where r.reader_token = p_token and (r.expires_at is null or r.expires_at > now());
$$;
revoke all on function public.edition_photo(uuid,uuid) from public, anon, authenticated;
grant execute on function public.edition_photo(uuid,uuid) to service_role;

create trigger guest_availability_changed after update of open on public.guest_rooms
  for each row when (old.open is distinct from new.open) execute function public.notify_guest_edition();

-- Record paths atomically so a failed storage operation can be retried safely.
create table public.retired_photos (
  bucket text not null, path text primary key, retired_at timestamptz default now()
);
alter table public.retired_photos enable row level security;
revoke all on public.retired_photos from public, anon, authenticated;
grant select, delete on public.retired_photos to service_role;

create function public.retire_wedding_data(p_owner uuid, p_wedding uuid, p_action text, p_story uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  wedding public.weddings;
  room public.guest_rooms;
begin
  select * into wedding from public.weddings where owner_id = p_owner and id = p_wedding for update;
  if not found then raise exception 'Wedding unavailable'; end if;
  select * into room from public.guest_rooms where wedding_id = p_wedding for update;
  if p_action = 'story' then
    insert into public.retired_photos(bucket,path)
      select 'guest-photos',photo_path from public.guest_stories
      where id = p_story and room_id = room.id and status in ('declined','removed');
    if not found then raise exception 'Archive this story first'; end if;
    delete from public.guest_stories where id = p_story and room_id = room.id;
    return;
  end if;
  insert into public.retired_photos(bucket,path)
    select 'guest-photos',photo_path from public.guest_stories where room_id = room.id;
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
revoke all on function public.retire_wedding_data(uuid,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.retire_wedding_data(uuid,uuid,text,uuid) to service_role;
