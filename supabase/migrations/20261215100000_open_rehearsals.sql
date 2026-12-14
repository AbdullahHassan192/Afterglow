alter table public.weddings alter column owner_id drop not null;
alter table public.weddings drop constraint weddings_check,
  add constraint weddings_cover_path_check check (
    cover_path is null or cover_path ~ ('^(' || coalesce(owner_id::text || '|', '') ||
      'rehearsal)/' || id::text || '/[a-f0-9-]{36}[.]jpg$')
  );

alter table public.guest_rooms drop constraint guest_rooms_check,
  add column note_capacity integer check (note_capacity between 1 and 5),
  add constraint guest_rooms_kind_check check (
    (wedding_id is not null and sample is null and editor_token is null and expires_at is null)
    or
    (editor_token is not null and expires_at is not null and capacity=5
      and ((wedding_id is null and sample is not null) or
           (wedding_id is not null and sample is null and note_capacity is not null)))
  );

create policy "Hosts read a claimed rehearsal cover" on storage.objects for select to authenticated
  using (bucket_id='wedding-covers' and split_part(name,'/',1)='rehearsal'
    and exists (select 1 from public.weddings w where w.cover_path=objects.name and w.owner_id=(select auth.uid())));

create function public.start_open_rehearsal(p_id uuid,p_editor uuid,p_details jsonb,p_cover text)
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
  return to_jsonb(r);
end;
$$;

create function public.claim_open_rehearsal(p_id uuid,p_editor uuid,p_owner uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare wedding public.weddings;
begin
  select * into wedding from public.weddings where id=p_id for update;
  if not found then return false; end if;
  if wedding.owner_id is not null then return wedding.owner_id=p_owner; end if;
  update public.guest_rooms set editor_token=null,expires_at=null
    where wedding_id=p_id and editor_token=p_editor and expires_at>now() and not archived;
  if not found then return false; end if;
  update public.weddings set owner_id=p_owner where id=p_id;
  return true;
end;
$$;

create function public.update_open_rehearsal(p_editor uuid,p_note text default null,p_opening text default null,
  p_open boolean default null,p_interval integer default null,p_scene text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  perform w.id from public.weddings w join public.guest_rooms g on g.wedding_id=w.id
    where g.editor_token=p_editor and g.expires_at>now() for update of w;
  select * into r from public.guest_rooms
    where editor_token=p_editor and wedding_id is not null and not archived and expires_at>now() for update;
  if not found then return false; end if;
  if p_note is not null or p_opening is not null then
    update public.weddings set editor_note=coalesce(p_note,editor_note),opening_story=coalesce(p_opening,opening_story)
      where id=r.wedding_id;
  end if;
  if p_open is not null or p_interval is not null or p_scene is not null then
    update public.guest_rooms set open=coalesce(p_open,open),screen_interval=coalesce(p_interval,screen_interval),
      screen_scene=coalesce(p_scene,screen_scene) where id=r.id;
  end if;
  return true;
end;
$$;

create function public.retire_rehearsal_cover() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.cover_path like 'rehearsal/%' and old.cover_path is distinct from new.cover_path then
    insert into public.retired_photos(bucket,path) values('wedding-covers',old.cover_path) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger replaced_rehearsal_cover after update of cover_path on public.weddings
  for each row execute function public.retire_rehearsal_cover();

create or replace function public.discard_expired_guest_demos(p_rooms uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  -- Claim and cleanup both acquire the wedding lock before the room lock.
  perform w.id from public.weddings w join public.guest_rooms g on g.wedding_id=w.id
    where w.owner_id is null and g.id=any(p_rooms) and g.expires_at<=now() order by w.id for update of w;
  for r in select * from public.guest_rooms where id=any(p_rooms) and expires_at<=now() for update loop
    insert into public.retired_photos(bucket,path)
      select 'guest-photos',s.photo_path from public.guest_stories s where s.room_id=r.id and s.photo_path is not null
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

revoke all on function public.start_open_rehearsal(uuid,uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.claim_open_rehearsal(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.update_open_rehearsal(uuid,text,text,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.start_open_rehearsal(uuid,uuid,jsonb,text) to service_role;
grant execute on function public.claim_open_rehearsal(uuid,uuid,uuid) to service_role;
grant execute on function public.update_open_rehearsal(uuid,text,text,boolean,integer,text) to service_role;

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
  if (select count(*) from public.guest_stories where room_id = room.id
      and (room.note_capacity is null or (photo_path is null) = (p_photo is null)))
      >= (case when p_photo is null then coalesce(room.note_capacity, room.capacity) else room.capacity end) then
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
      when r.note_capacity is not null and ((select count(*) from public.guest_stories where room_id=r.id and photo_path is null)<r.note_capacity
        or (select count(*) from public.guest_stories where room_id=r.id and photo_path is not null)<r.capacity) then 'open'
      when (select count(*) from public.guest_stories where room_id = r.id) >= r.capacity then 'full' else 'open' end,
    'join_token', r.join_token, 'sample', r.sample, 'screen_layout', r.screen_layout,
    'rotation_paused', r.rotation_paused, 'screen_interval', r.screen_interval, 'screen_scene', r.screen_scene,
    'screen_step', r.screen_step, 'screen_count', r.screen_count, 'guest_language', r.guest_language, 'expires_at', r.expires_at,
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
