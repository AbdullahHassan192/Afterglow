-- A live wedding now admits 300 photos and notes in total, up from 200. Rehearsals stay at 5.
-- "Live" used to be spelled capacity = 200, so those tests become capacity > 5 and the limit can change again
-- without touching them. Existing live rooms are raised to the new limit.
alter table public.guest_rooms drop constraint guest_rooms_capacity_check;
update public.guest_rooms set capacity = 300 where capacity = 200;
alter table public.guest_rooms add constraint guest_rooms_capacity_check check (capacity in (5,300));

drop trigger carry_rehearsal_preferences on public.guest_rooms;
create trigger carry_rehearsal_preferences before insert on public.guest_rooms
  for each row when (new.capacity>5) execute function public.copy_rehearsal_preferences();

create or replace function public.samples_visible(r public.guest_rooms) returns boolean
language sql stable security definer set search_path='' as $$
  select r.show_samples and not exists (
    select 1 from public.weddings w where w.id = r.wedding_id and r.capacity > 5 and w.wedding_date <= current_date
  );
$$;

create or replace function public.hide_samples_for_guests() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.guest_rooms set show_samples = false where id = new.room_id and capacity > 5 and show_samples;
  return null;
end;
$$;

create or replace function public.set_sample_content(p_room uuid, p_show boolean, p_editor uuid default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  select * into r from public.guest_rooms where id = p_room and not archived for update;
  if not found or not public.can_edit_guest_room(p_room, p_editor) then
    raise exception 'Room unavailable' using errcode = '42501';
  end if;
  if p_show and r.capacity > 5 and (
    exists (select 1 from public.guest_stories where room_id = p_room and not sample)
    or exists (select 1 from public.weddings where id = r.wedding_id and wedding_date <= current_date)
  ) then return false; end if;
  update public.guest_rooms set show_samples = p_show where id = p_room;
  perform public.seed_sample_content(p_room, false);
  return true;
end;
$$;

create or replace function public.read_guest_edition(p_token uuid, p_samples boolean default false)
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
    'sample_preview', r.capacity > 5 and p_samples and public.samples_visible(r),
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
        and (not s.sample or (public.samples_visible(r) and (r.capacity = 5 or p_samples)))
    ), '[]'::jsonb)
  )
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  where r.reader_token = p_token and not r.archived and (r.expires_at is null or r.expires_at > now());
$$;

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
  insert into public.guest_rooms(wedding_id,capacity,show_samples) values(p_wedding,300,false) returning id into room;
  perform public.seed_sample_content(room, false);
  return room;
end;
$$;

create or replace function public.record_guest_story_measured(
  p_token uuid, p_request uuid, p_photo text, p_headline text,
  p_caption text, p_byline text, p_crop integer, p_source text,
  p_environment text, p_browser uuid, p_visit uuid, p_attempt uuid
) returns text language plpgsql security definer set search_path = '' as $$
declare
  result text;
begin
  result := public.record_guest_story_with_source(p_token, p_request, p_photo, p_headline, p_caption, p_byline, p_crop, p_source);
  if result='saved' then
    begin
      insert into public.afterglow_analytics_outbox(event, entity_id, distinct_id, environment, occurred_at, properties)
      select 'guest_story_submitted', s.id, p_browser, p_environment, s.created_at,
        jsonb_strip_nulls(jsonb_build_object(
          'capture_source', 'db', 'actor_role', 'guest', 'surface', 'guest_compose',
          'mode', case when r.sample is not null then 'qr_demo' when r.capacity>5 then 'live' else 'rehearsal' end,
          'room_id', r.id, 'wedding_id', r.wedding_id, 'story_key', s.id,
          'guest_visit_id', p_visit, 'visit_id', p_visit, 'attempt_id', p_attempt
        ))
      from public.guest_stories s join public.guest_rooms r on r.id=s.room_id
      where r.join_token=p_token and s.request_id=p_request
      on conflict (event, entity_id) do nothing;
    exception when others then
      raise warning 'Afterglow analytics could not queue story acceptance (%)', sqlstate;
    end;
  end if;
  return result;
end;
$$;
