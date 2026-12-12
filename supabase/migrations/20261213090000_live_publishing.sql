alter table public.guest_rooms
  add column reader_token uuid not null default gen_random_uuid() unique,
  add column screen_layout text not null default 'broadsheet' check (screen_layout in ('single', 'broadsheet')),
  add column rotation_paused boolean not null default false;

alter table public.guest_stories
  add column revision integer not null default 1,
  add column published_at timestamptz;

update public.guest_stories set published_at = created_at where status = 'approved';

create index guest_stories_published on public.guest_stories (room_id, published_at desc, id desc)
  where status = 'approved';

create function public.can_edit_guest_room(p_room uuid, p_editor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
    where r.id = p_room and (
      w.owner_id = (select auth.uid()) or (r.editor_token = p_editor and r.expires_at > now())
    )
  );
$$;
revoke execute on function public.can_edit_guest_room(uuid, uuid) from public, anon, authenticated, service_role;

create function public.moderate_guest_story(
  p_room uuid, p_story uuid, p_revision integer, p_action text,
  p_headline text, p_caption text, p_byline text, p_editor uuid default null
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_edit_guest_room(p_room, p_editor) then
    raise exception 'Inbox unavailable' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('save', 'approve', 'decline', 'remove') then
    raise exception 'Invalid moderation action' using errcode = '22023';
  end if;

  update public.guest_stories set
    status = case p_action when 'approve' then 'approved' when 'decline' then 'declined'
      when 'remove' then 'removed' else status end,
    headline = case when p_action in ('save', 'approve') then trim(p_headline) else headline end,
    caption = case when p_action in ('save', 'approve') then trim(p_caption) else caption end,
    byline = case when p_action in ('save', 'approve') then trim(p_byline) else byline end,
    published_at = case when p_action = 'approve' then clock_timestamp() else published_at end,
    revision = revision + 1
  where room_id = p_room and id = p_story and revision = p_revision and (
    (status = 'pending' and p_action in ('save', 'approve', 'decline')) or
    (status = 'approved' and p_action in ('save', 'remove'))
  );
  return found;
end;
$$;
revoke execute on function public.moderate_guest_story(uuid, uuid, integer, text, text, text, text, uuid) from public, anon;
grant execute on function public.moderate_guest_story(uuid, uuid, integer, text, text, text, text, uuid) to authenticated, service_role;

create function public.set_guest_screen(
  p_room uuid, p_layout text default null, p_paused boolean default null, p_editor uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_edit_guest_room(p_room, p_editor) then
    raise exception 'Screen unavailable' using errcode = '42501';
  end if;

  update public.guest_rooms set
    screen_layout = coalesce(p_layout, screen_layout),
    rotation_paused = coalesce(p_paused, rotation_paused)
  where id = p_room;
end;
$$;
revoke execute on function public.set_guest_screen(uuid, text, boolean, uuid) from public, anon;
grant execute on function public.set_guest_screen(uuid, text, boolean, uuid) to authenticated, service_role;

-- The edition API and its photo route read the same approved snapshot. Browser roles
-- cannot query this function or list reader tokens.
create function public.read_guest_edition(p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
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
        order by s.published_at desc, s.id desc)
      from public.guest_stories s where s.room_id = r.id and s.status = 'approved'
    ), '[]'::jsonb)
  )
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  where r.reader_token = p_token and (r.expires_at is null or r.expires_at > now());
$$;
revoke execute on function public.read_guest_edition(uuid) from public, anon, authenticated;
grant execute on function public.read_guest_edition(uuid) to service_role;

create function public.can_receive_guest_edition(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_topic ~ '^edition:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then exists (
    select 1 from public.guest_rooms r where r.reader_token = substr(p_topic, 9)::uuid
      and (r.expires_at is null or r.expires_at > now())
  ) else false end;
$$;
revoke execute on function public.can_receive_guest_edition(text) from public;
grant execute on function public.can_receive_guest_edition(text) to anon, authenticated;

create policy "Edition links can receive publication updates" on realtime.messages
  for select to anon, authenticated using (
    extension = 'broadcast' and topic = (select realtime.topic())
    and public.can_receive_guest_edition((select realtime.topic()))
  );

-- Broadcast only an invalidation. Pending edits and declines do not notify readers.
create function public.notify_guest_edition() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  token uuid;
begin
  case tg_table_name
    when 'guest_stories' then
      select reader_token into token from public.guest_rooms where id = new.room_id;
    when 'weddings' then
      select reader_token into token from public.guest_rooms where wedding_id = new.id;
    else token := new.reader_token;
  end case;
  if token is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'edition:' || token, true);
  end if;
  return null;
end;
$$;
revoke execute on function public.notify_guest_edition() from public, anon, authenticated;

create trigger guest_edition_story_changed after update on public.guest_stories
  for each row when (old.status = 'approved' or new.status = 'approved')
  execute function public.notify_guest_edition();

create trigger guest_edition_screen_changed after update of screen_layout, rotation_paused, join_token on public.guest_rooms
  for each row when (old is distinct from new) execute function public.notify_guest_edition();

create trigger guest_edition_wedding_changed after update on public.weddings
  for each row execute function public.notify_guest_edition();
