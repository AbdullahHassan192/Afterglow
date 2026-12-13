-- Print-only messages share the submission limit and review queue with photos.
alter table public.guest_stories alter column photo_path drop not null,
  add constraint guest_print_message_check check (
    photo_path is not null or (source_path is null and not featured and length(trim(caption)) > 0)
  );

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
      and revision = p_revision and status = 'approved' and photo_path is not null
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
  where room_id = p_room and id = p_story and revision = p_revision
    and (photo_path is not null or p_action not in ('pin', 'unpin')) and (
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
    'capacity', r.capacity, 'availability', case when not r.open then 'paused'
      when (select count(*) from public.guest_stories where room_id = r.id) >= r.capacity then 'full' else 'open' end,
    'join_token', r.join_token, 'sample', r.sample, 'screen_layout', r.screen_layout,
    'rotation_paused', r.rotation_paused, 'screen_interval', r.screen_interval, 'screen_scene', r.screen_scene,
    'screen_step', r.screen_step, 'guest_language', r.guest_language, 'expires_at', r.expires_at,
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
    ), '[]'::jsonb)
  )
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  where r.reader_token = p_token and not r.archived and (r.expires_at is null or r.expires_at > now());
$$;

create or replace function public.retire_wedding_data(p_owner uuid, p_wedding uuid, p_action text, p_story uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  wedding public.weddings;
  room public.guest_rooms;
  retired_path text;
begin
  select * into wedding from public.weddings where owner_id = p_owner and id = p_wedding for update;
  if not found then raise exception 'Wedding unavailable'; end if;
  select * into room from public.guest_rooms where wedding_id = p_wedding and not archived for update;
  if p_action = 'story' then
    with archived as (
      delete from public.guest_stories
      where id = p_story and room_id = room.id and status in ('declined','removed')
      returning photo_path
    )
    select photo_path into retired_path from archived;
    if not found then raise exception 'Archive this submission first'; end if;
    if retired_path is not null then
      insert into public.retired_photos(bucket,path) values ('guest-photos',retired_path);
    end if;
    return;
  end if;
  insert into public.retired_photos(bucket,path)
    select 'guest-photos',photo_path from public.guest_stories where photo_path is not null and room_id in (select id from public.guest_rooms where wedding_id=p_wedding);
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
