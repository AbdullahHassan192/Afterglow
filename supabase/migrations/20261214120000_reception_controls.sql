alter table public.guest_rooms
  add column screen_count integer not null default 3 check (screen_count between 1 and 12),
  add column auto_approve boolean not null default false,
  add column questions jsonb not null default '[]',
  add column tallies jsonb not null default '{}',
  add column last_draft timestamptz;

grant update(last_draft) on public.guest_rooms to service_role;

create function public.configure_reception(p_room uuid, p_count int default null, p_auto boolean default null,
  p_questions jsonb default null, p_editor uuid default null, p_layout text default null, p_paused boolean default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.can_edit_guest_room(p_room,p_editor) and not exists (
    select 1 from public.guest_rooms where id=p_room and not archived and helper_token=p_editor
      and p_questions is null and (expires_at is null or expires_at>now())
  ) then raise exception 'Room unavailable' using errcode='42501'; end if;
  if p_questions is not null and (jsonb_array_length(p_questions)>6 or exists(
    select 1 from jsonb_array_elements(p_questions) q where
    coalesce(length(trim(q->>'prompt')),0) not between 1 and 100 or
    coalesce(q->>'id','') !~ '^[a-f0-9-]{36}$' or coalesce(q->>'answer','') not in ('first','second')
  )) then raise exception 'Check your questions'; end if;
  update public.guest_rooms set screen_count=coalesce(p_count,screen_count),
    screen_layout=coalesce(p_layout,screen_layout), rotation_paused=coalesce(p_paused,rotation_paused),
    auto_approve=coalesce(p_auto,auto_approve),questions=coalesce(p_questions,questions)
    where id=p_room and not archived;
end;
$$;
revoke all on function public.configure_reception from public,anon;
grant execute on function public.configure_reception to authenticated,service_role;

create function public.approve_incoming_photo() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.photo_path is not null and new.status='pending' and exists(
    select 1 from public.guest_rooms where id=new.room_id and auto_approve and not archived
  ) then new.status='approved';new.published_at=clock_timestamp(); end if;
  return new;
end;
$$;
create trigger auto_publish before insert on public.guest_stories for each row execute function public.approve_incoming_photo();
create trigger broadcast_auto_publish after insert on public.guest_stories for each row
  when (new.status='approved') execute function public.notify_guest_edition();
create trigger count_changed after update of screen_count on public.guest_rooms for each row
  when (old.screen_count is distinct from new.screen_count) execute function public.notify_guest_edition();

create table public.guest_ballots (
  room uuid references public.guest_rooms(id) on delete cascade,
  question uuid, voter uuid, choice text not null check(choice in ('first','second')),
  primary key(room,question,voter)
);
alter table public.guest_ballots enable row level security;
revoke all on public.guest_ballots from public,anon,authenticated;
create function public.vote_guest_game(p_token uuid,p_question uuid,p_voter uuid,p_choice text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  select * into r from public.guest_rooms where join_token=p_token and open and not archived
    and (expires_at is null or expires_at>now()) for update;
  if not found or not exists(select 1 from jsonb_array_elements(r.questions) q where q->>'id'=p_question::text)
    then return false; end if;
  if not exists(select 1 from public.guest_ballots where room=r.id and question=p_question and voter=p_voter)
    and (select count(*) from public.guest_ballots where room=r.id and question=p_question)>=r.capacity*5 then return false; end if;
  insert into public.guest_ballots values(r.id,p_question,p_voter,p_choice)
    on conflict(room,question,voter) do update set choice=excluded.choice;
  update public.guest_rooms set tallies=jsonb_set(tallies,array[p_question::text],(
    select jsonb_build_array(count(*) filter(where choice='first'),count(*) filter(where choice='second'))
    from public.guest_ballots where room=r.id and question=p_question
  )) where id=r.id;
  return true;
end;
$$;
revoke all on function public.vote_guest_game from public,anon,authenticated;
grant execute on function public.vote_guest_game to service_role;

create or replace function public.read_guest_edition(p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'capacity', r.capacity, 'availability', case when not r.open then 'paused'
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
