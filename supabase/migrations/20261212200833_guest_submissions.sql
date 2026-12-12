create table public.guest_rooms (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid unique references public.weddings(id) on delete cascade,
  sample text check (sample in ('lahore', 'brooklyn', 'tuscany')),
  join_token uuid not null unique default gen_random_uuid(),
  editor_token uuid unique,
  open boolean not null default true,
  expires_at timestamptz,
  check (
    (wedding_id is not null and sample is null and editor_token is null and expires_at is null)
    or
    (wedding_id is null and sample is not null and editor_token is not null and expires_at is not null)
  )
);

create table public.guest_stories (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.guest_rooms(id) on delete cascade,
  request_id uuid not null,
  photo_path text not null unique
    check (photo_path ~ ('^' || room_id::text || '/[a-f0-9-]{36}[.]jpg$')),
  headline text not null check (length(trim(headline)) between 1 and 72),
  caption text not null default '' check (length(caption) <= 155),
  byline text not null default '' check (length(byline) <= 36),
  crop smallint not null check (crop between 0 and 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'removed')),
  created_at timestamptz not null default now(),
  unique (room_id, request_id)
);
create index guest_stories_by_room on public.guest_stories (room_id, created_at desc);
create index guest_demo_expiry on public.guest_rooms (expires_at) where expires_at is not null;

alter table public.guest_rooms enable row level security;
alter table public.guest_stories enable row level security;
revoke all on public.guest_rooms, public.guest_stories from public, anon, authenticated;
grant select on public.guest_rooms, public.guest_stories to authenticated, service_role;
grant select on public.weddings to service_role;

create policy "Hosts read their rehearsal link" on public.guest_rooms
  for select to authenticated using (
    exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = (select auth.uid()))
  );

create policy "Hosts read their rehearsal stories" on public.guest_stories
  for select to authenticated using (
    exists (select 1 from public.guest_rooms r where r.id = room_id)
  );

create function public.manage_rehearsal(p_wedding uuid, p_action text)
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
    when 'replace' then
      update public.guest_rooms set join_token = gen_random_uuid() where wedding_id = p_wedding returning * into room;
    else
      raise exception 'Invalid rehearsal action' using errcode = '22023';
  end case;
  return to_jsonb(room);
end;
$$;
revoke execute on function public.manage_rehearsal(uuid, text) from public, anon, authenticated;
grant execute on function public.manage_rehearsal(uuid, text) to authenticated;

create function public.start_guest_demo(p_sample text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  room public.guest_rooms;
begin
  -- Bound the number of open demo rooms even if multiple requests arrive together.
  perform pg_advisory_xact_lock(2867421133);
  if (select count(*) from public.guest_rooms where expires_at > now()) >= 250 then
    return null;
  end if;

  insert into public.guest_rooms (sample, editor_token, expires_at)
    values (p_sample, gen_random_uuid(), now() + interval '24 hours')
    returning * into room;
  return to_jsonb(room);
end;
$$;
revoke execute on function public.start_guest_demo(text) from public, anon, authenticated, service_role;
grant execute on function public.start_guest_demo(text) to service_role;

create function public.record_guest_story(
  p_token uuid, p_request uuid, p_photo text, p_headline text, p_caption text, p_byline text, p_crop integer
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  room public.guest_rooms;
begin
  -- Use the same row lock for submissions, pausing and replacing the QR.
  select * into room from public.guest_rooms where join_token = p_token for update;
  if not found or room.expires_at <= now() then
    return 'missing';
  end if;
  if exists (select 1 from public.guest_stories where room_id = room.id and request_id = p_request) then
    return 'duplicate';
  end if;
  if not room.open then
    return 'paused';
  end if;
  if (select count(*) from public.guest_stories where room_id = room.id) >= 5 then
    return 'full';
  end if;

  insert into public.guest_stories (room_id, request_id, photo_path, headline, caption, byline, crop)
    values (room.id, p_request, p_photo, p_headline, p_caption, p_byline, p_crop);
  return 'saved';
end;
$$;
revoke execute on function public.record_guest_story(uuid, uuid, text, text, text, text, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.record_guest_story(uuid, uuid, text, text, text, text, integer)
  to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('guest-photos', 'guest-photos', false, 3145728, array['image/jpeg']);

create policy "Hosts read their rehearsal photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'guest-photos' and exists (
      select 1 from public.guest_stories s where s.photo_path = objects.name
    )
  );
