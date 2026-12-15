-- The app is now called Afterglow. Rename the analytics outbox and its claim function to match.
-- Queued events stay in the table, so nothing is lost while the code and database switch over.
alter table public.guestpaper_analytics_outbox rename to afterglow_analytics_outbox;
alter index public.guestpaper_analytics_pending rename to afterglow_analytics_pending;

drop function public.claim_guestpaper_analytics(text);
create function public.claim_afterglow_analytics(p_environment text)
returns table (uuid uuid, event text, distinct_id uuid, "timestamp" timestamptz, properties jsonb, attempts integer)
language sql security definer set search_path = '' as $$
  with pending as (
    select q.uuid from public.afterglow_analytics_outbox q
    where q.environment=p_environment and not q.rejected and q.next_attempt_at<=now()
    order by q.next_attempt_at, q.uuid limit 20 for update skip locked
  )
  update public.afterglow_analytics_outbox q set
    attempts=q.attempts+1,
    next_attempt_at=now()+make_interval(secs => least(3600, 30*(2^least(q.attempts, 7))::integer))
  from pending where q.uuid=pending.uuid
  returning q.uuid, q.event, q.distinct_id, q.occurred_at, q.properties, q.attempts;
$$;
revoke all on function public.claim_afterglow_analytics(text) from public, anon, authenticated;
grant execute on function public.claim_afterglow_analytics(text) to service_role;

-- These functions name the table in their bodies, so they are redefined with the new name.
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
          'mode', case when r.sample is not null then 'qr_demo' when r.capacity=200 then 'live' else 'rehearsal' end,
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

create or replace function public.record_checkout_measurement() returns trigger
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
    insert into public.afterglow_analytics_outbox(event, entity_id, distinct_id, environment, properties)
    values(event_name, business_key, checkout.analytics_browser_id, checkout.analytics_environment,
      jsonb_strip_nulls(jsonb_build_object('capture_source', 'db', 'mode', 'live', 'surface', 'checkout', 'actor_role', 'host',
        'wedding_id', checkout.wedding_id, 'order_key', checkout.id, 'visit_id', checkout.analytics_visit_id,
        'payment_mode', case when checkout.session_id like 'cs_live_%' then 'live' else 'test' end, 'offer_code', 'wedding-edition', 'amount_minor', 3900, 'currency', 'usd')))
    on conflict (event, entity_id) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'Afterglow analytics could not queue checkout activity (%)', sqlstate;
  return new;
end;
$$;
