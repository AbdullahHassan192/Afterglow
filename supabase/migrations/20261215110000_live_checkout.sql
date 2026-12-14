alter table public.wedding_checkout drop constraint wedding_checkout_session_id_check,
  add constraint wedding_checkout_session_id_check check (session_id ~ '^cs_(test|live)_[a-zA-Z0-9]+$');

create function public.copy_rehearsal_preferences() returns trigger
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
  end if;
  return new;
end;
$$;
create trigger carry_rehearsal_preferences before insert on public.guest_rooms
  for each row when (new.capacity=200) execute function public.copy_rehearsal_preferences();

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
    insert into public.guestpaper_analytics_outbox(event, entity_id, distinct_id, environment, properties)
    values(event_name, business_key, checkout.analytics_browser_id, checkout.analytics_environment,
      jsonb_strip_nulls(jsonb_build_object('capture_source', 'db', 'mode', 'live', 'surface', 'checkout', 'actor_role', 'host',
        'wedding_id', checkout.wedding_id, 'order_key', checkout.id, 'visit_id', checkout.analytics_visit_id,
        'payment_mode', case when checkout.session_id like 'cs_live_%' then 'live' else 'test' end, 'offer_code', 'wedding-edition', 'amount_minor', 3900, 'currency', 'usd')))
    on conflict (event, entity_id) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'Guestpaper analytics could not queue checkout activity (%)', sqlstate;
  return new;
end;
$$;
