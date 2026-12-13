create table public.guestpaper_analytics_outbox (
  uuid uuid primary key default gen_random_uuid(),
  event text not null check (event in ('guest_story_submitted', 'checkout_started', 'wedding_edition_unlocked')),
  entity_id uuid not null,
  distinct_id uuid not null,
  environment text not null check (environment in ('development', 'preview', 'production')),
  occurred_at timestamptz not null default now(),
  properties jsonb not null,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  rejected boolean not null default false,
  unique (event, entity_id)
);
alter table public.guestpaper_analytics_outbox enable row level security;
revoke all on public.guestpaper_analytics_outbox from public, anon, authenticated;
grant select, delete, update (rejected) on public.guestpaper_analytics_outbox to service_role;
create index guestpaper_analytics_pending on public.guestpaper_analytics_outbox(environment, next_attempt_at) where not rejected;

create function public.claim_guestpaper_analytics(p_environment text)
returns table (uuid uuid, event text, distinct_id uuid, "timestamp" timestamptz, properties jsonb, attempts integer)
language sql security definer set search_path = '' as $$
  with pending as (
    select q.uuid from public.guestpaper_analytics_outbox q
    where q.environment=p_environment and not q.rejected and q.next_attempt_at<=now()
    order by q.next_attempt_at, q.uuid limit 20 for update skip locked
  )
  update public.guestpaper_analytics_outbox q set
    attempts=q.attempts+1,
    next_attempt_at=now()+make_interval(secs => least(3600, 30*(2^least(q.attempts, 7))::integer))
  from pending where q.uuid=pending.uuid
  returning q.uuid, q.event, q.distinct_id, q.occurred_at, q.properties, q.attempts;
$$;
revoke all on function public.claim_guestpaper_analytics(text) from public, anon, authenticated;
grant execute on function public.claim_guestpaper_analytics(text) to service_role;

-- Keep any telemetry failure outside the transaction that accepts the story.
-- The nested block rolls back only its own work and preserves the accepted story.
create function public.record_guest_story_measured(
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
      insert into public.guestpaper_analytics_outbox(event, entity_id, distinct_id, environment, occurred_at, properties)
      select 'guest_story_submitted', s.id, p_browser, p_environment, s.created_at,
        jsonb_strip_nulls(jsonb_build_object(
          'capture_source', 'db', 'actor_role', 'guest', 'surface', 'guest_compose',
          'mode', case when r.sample is not null then 'qr_demo' when r.capacity=200 then 'live' else 'rehearsal' end,
          'room_id', r.id, 'wedding_id', r.wedding_id, 'story_key', s.id,
          'guest_visit_id', p_visit, 'visit_id', p_visit, 'attempt_id', p_attempt
        ))
      from public.guest_stories s join public.guest_rooms r on r.id=s.room_id
      where r.join_token=p_token and s.request_id=p_request
      on conflict (event, entity_id) do nothing;
    exception when others then
      raise warning 'Guestpaper analytics could not queue story acceptance (%)', sqlstate;
    end;
  end if;
  return result;
end;
$$;
revoke all on function public.record_guest_story_measured(uuid,uuid,text,text,text,text,integer,text,text,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.record_guest_story_measured(uuid,uuid,text,text,text,text,integer,text,text,uuid,uuid,uuid) to service_role;

alter table public.wedding_checkout add column analytics_browser_id uuid,
  add column analytics_visit_id uuid,
  add column analytics_environment text check (analytics_environment in ('development', 'preview', 'production'));
grant update (analytics_browser_id, analytics_visit_id, analytics_environment) on public.wedding_checkout to service_role;

create function public.clear_checkout_measurement() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id then
    new.analytics_browser_id := null;
    new.analytics_visit_id := null;
    new.analytics_environment := null;
  end if;
  return new;
end;
$$;
create trigger clear_checkout_measurement before update of id on public.wedding_checkout
  for each row execute function public.clear_checkout_measurement();

create function public.record_checkout_measurement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  checkout public.wedding_checkout;
  event_name text;
  business_key uuid;
begin
  if tg_table_name='wedding_checkout' then
    checkout := new;
    if new.session_id is null or old.session_id is not distinct from new.session_id then return new; end if;
    event_name := 'checkout_started';
    business_key := checkout.id;
  else
    if new.access_level<>'paid' or old.access_level='paid' then return new; end if;
    select * into checkout from public.wedding_checkout where wedding_id=new.id;
    event_name := 'wedding_edition_unlocked';
    business_key := new.id;
  end if;
  if checkout.analytics_browser_id is not null and checkout.analytics_environment is not null then
    insert into public.guestpaper_analytics_outbox(event, entity_id, distinct_id, environment, properties)
    values(event_name, business_key, checkout.analytics_browser_id, checkout.analytics_environment,
      jsonb_strip_nulls(jsonb_build_object('capture_source', 'db', 'mode', 'live', 'surface', 'checkout', 'actor_role', 'host',
        'wedding_id', checkout.wedding_id, 'order_key', checkout.id, 'visit_id', checkout.analytics_visit_id,
        'payment_mode', 'test', 'offer_code', 'wedding-edition', 'amount_minor', 3900, 'currency', 'usd')))
    on conflict (event, entity_id) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'Guestpaper analytics could not queue checkout activity (%)', sqlstate;
  return new;
end;
$$;
revoke all on function public.record_checkout_measurement() from public, anon, authenticated;
create trigger record_checkout_session after update of session_id on public.wedding_checkout
  for each row execute function public.record_checkout_measurement();
create trigger record_edition_unlock after update of access_level on public.weddings
  for each row execute function public.record_checkout_measurement();
