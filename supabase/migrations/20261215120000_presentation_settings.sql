alter table public.guest_rooms
  add column guest_style jsonb not null default '{}',
  add column projector_style jsonb not null default '{}';

create function public.save_presentation(p_room uuid, p_kind text, p_settings jsonb, p_editor uuid default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.guest_rooms where id=p_room and not archived for update;
  if not public.can_edit_guest_room(p_room,p_editor) then
    raise exception 'Room unavailable' using errcode='42501';
  end if;
  if p_settings is null or jsonb_typeof(p_settings)<>'object' or length(p_settings::text)>1600
  then raise exception 'Invalid settings' using errcode='22023'; end if;

  if p_kind='guest' then
    if not coalesce(p_settings->>'theme' in ('paper','garden','evening') and
      p_settings->>'accent' ~ '^#[0-9a-fA-F]{6}$' and length(p_settings->>'thanks')<=155 and
      length(p_settings->>'photoTitle')<=60 and jsonb_typeof(p_settings->'showCover')='boolean' and
      jsonb_typeof(p_settings->'showDate')='boolean',false)
    then raise exception 'Invalid guest settings' using errcode='22023'; end if;
    update public.guest_rooms set guest_style=p_settings where id=p_room;
  elsif p_kind='projector' then
    if not coalesce(jsonb_typeof(p_settings->'custom')='boolean' and
      jsonb_typeof(p_settings->'captions')='boolean' and jsonb_typeof(p_settings->'bylines')='boolean' and
      jsonb_typeof(p_settings->'masthead')='boolean' and p_settings->>'fit' in ('cover','contain') and
      p_settings->>'text' in ('overlay','below','hidden') and p_settings->>'qr' in ('left','right','hidden') and
      p_settings->>'background' ~ '^#[0-9a-fA-F]{6}$' and p_settings->>'ink' ~ '^#[0-9a-fA-F]{6}$' and
      (p_settings->>'count')::integer between 1 and 12 and (p_settings->>'columns')::integer between 1 and 6 and
      (p_settings->>'textSize')::integer between 70 and 160 and (p_settings->>'gap')::integer between 0 and 36,false)
    then raise exception 'Invalid projector settings' using errcode='22023'; end if;
    update public.guest_rooms set projector_style=p_settings where id=p_room;
  else
    raise exception 'Invalid settings category' using errcode='22023';
  end if;
end;
$$;
revoke all on function public.save_presentation(uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.save_presentation(uuid,text,jsonb,uuid) to authenticated,service_role;

create trigger projector_style_changed after update of projector_style on public.guest_rooms
  for each row when (old.projector_style is distinct from new.projector_style) execute function public.notify_guest_edition();

create or replace function public.copy_rehearsal_preferences() returns trigger
language plpgsql security definer set search_path='' as $$
declare previous public.guest_rooms;
begin
  select * into previous from public.guest_rooms where wedding_id=new.wedding_id and archived and capacity=5 limit 1;
  if found then
    new.questions := previous.questions;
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

create or replace function public.read_guest_edition(p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'capacity', r.capacity, 'availability', case when not r.open then 'paused'
      when r.note_capacity is not null and ((select count(*) from public.guest_stories where room_id=r.id and photo_path is null)<r.note_capacity
        or (select count(*) from public.guest_stories where room_id=r.id and photo_path is not null)<r.capacity) then 'open'
      when (select count(*) from public.guest_stories where room_id = r.id) >= r.capacity then 'full' else 'open' end,
    'join_token', r.join_token, 'sample', r.sample, 'screen_layout', r.screen_layout,
    'rotation_paused', r.rotation_paused, 'screen_interval', r.screen_interval, 'screen_scene', r.screen_scene,
    'screen_step', r.screen_step, 'screen_count', r.screen_count, 'projector_style', r.projector_style, 'guest_language', r.guest_language, 'expires_at', r.expires_at,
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
