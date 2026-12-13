alter table public.guest_rooms
  add column screen_interval integer not null default 12 check (screen_interval between 5 and 60),
  add column screen_scene text not null default 'stories' check (screen_scene in ('stories','join','intermission')),
  add column screen_step integer not null default 0,
  add column guest_language text not null default 'en' check (guest_language in ('en','es','it','ur')),
  add column guest_slug text check(guest_slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  add column slug_join_token uuid;

create unique index guest_slug_unique on public.guest_rooms(guest_slug) where not archived and slug_join_token = join_token;

create function public.set_wedding_tools(
  p_room uuid, p_interval integer default null, p_scene text default null, p_step integer default null,
  p_language text default null, p_slug text default null
) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.can_edit_guest_room(p_room,null) then
    raise exception 'Wedding unavailable' using errcode='42501';
  end if;
  if p_step is not null and p_step not in (-1,1) then
    raise exception 'Invalid step';
  end if;
  update public.guest_rooms set
    screen_interval=coalesce(p_interval,screen_interval), screen_scene=coalesce(p_scene,screen_scene),
    screen_step=screen_step+coalesce(p_step,0), rotation_paused=case when p_step is not null then true else rotation_paused end,
    guest_language=coalesce(p_language,guest_language),
    guest_slug=case when p_slug is null then guest_slug else nullif(p_slug,'') end,
    slug_join_token=case when p_slug is null then slug_join_token when p_slug='' then null else join_token end
  where id=p_room and not archived;
end;
$$;
revoke all on function public.set_wedding_tools(uuid,integer,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.set_wedding_tools(uuid,integer,text,integer,text,text) to authenticated;

create function public.resolve_guest_slug(p_slug text) returns uuid
language sql stable set search_path='' as $$
  select join_token from public.guest_rooms where guest_slug=p_slug and slug_join_token=join_token and not archived
$$;
revoke all on function public.resolve_guest_slug(text) from public,anon,authenticated;
grant execute on function public.resolve_guest_slug(text) to service_role;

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
      from public.guest_stories s where s.room_id = r.id and s.status = 'approved'
    ), '[]'::jsonb)
  )
  from public.guest_rooms r left join public.weddings w on w.id = r.wedding_id
  where r.reader_token = p_token and not r.archived and (r.expires_at is null or r.expires_at > now());
$$;

create trigger venue_tools_changed after update of screen_interval, screen_scene, screen_step, guest_language
on public.guest_rooms for each row when (old is distinct from new) execute function public.notify_guest_edition();

create table public.headline_usage (
 room uuid references public.guest_rooms(id) on delete cascade,
 day date not null,
 requests integer not null,
 primary key(room,day)
);
alter table public.headline_usage enable row level security;
revoke all on public.headline_usage from public,anon,authenticated;
create function public.claim_headline_request(p_token uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  insert into public.headline_usage(room,day,requests)
    select id,current_date,1 from public.guest_rooms where join_token=p_token and open and not archived and wedding_id is not null
  on conflict(room,day) do update set requests=public.headline_usage.requests+1 where public.headline_usage.requests<220;
  return found;
end;
$$;
revoke all on function public.claim_headline_request(uuid) from public,anon,authenticated;
grant execute on function public.claim_headline_request(uuid) to service_role;
