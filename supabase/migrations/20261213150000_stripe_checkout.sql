-- A private reservation makes concurrent requests reuse one Stripe Checkout Session.
create table public.wedding_checkout (
  wedding_id uuid primary key references public.weddings(id) on delete cascade,
  owner_id uuid not null,
  id uuid not null unique default gen_random_uuid(),
  return_origin text not null,
  expires_at bigint not null default (floor(extract(epoch from now()))::bigint + 7200),
  session_id text unique check (session_id ~ '^cs_test_[a-zA-Z0-9]+$')
);
alter table public.wedding_checkout enable row level security;
revoke all on public.wedding_checkout from public, anon, authenticated;
grant select, update (session_id) on public.wedding_checkout to service_role;

create function public.reserve_wedding_checkout(
  p_wedding uuid, p_owner uuid, p_origin text, p_expired_session text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  access text;
  checkout public.wedding_checkout;
begin
  select access_level into access from public.weddings
    where id=p_wedding and owner_id=p_owner for update;
  if access is distinct from 'rehearsal' then return null; end if;

  select * into checkout from public.wedding_checkout where wedding_id=p_wedding for update;
  if not found then
    insert into public.wedding_checkout(wedding_id, owner_id, return_origin)
      values(p_wedding, p_owner, p_origin) returning * into checkout;
  elsif checkout.session_id=p_expired_session
    or (checkout.session_id is null and checkout.expires_at <= extract(epoch from now())) then
    update public.wedding_checkout set id=gen_random_uuid(), session_id=null,
      return_origin=p_origin, expires_at=floor(extract(epoch from now()))::bigint + 7200
      where wedding_id=p_wedding returning * into checkout;
  end if;
  return to_jsonb(checkout);
end;
$$;
revoke all on function public.reserve_wedding_checkout(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.reserve_wedding_checkout(uuid,uuid,text,text) to service_role;

-- Billing updates leave the host's saved editing revision in place.
create or replace function public.revise_wedding() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.access_level is not distinct from old.access_level
    or (to_jsonb(new) - 'access_level') is distinct from (to_jsonb(old) - 'access_level') then
    new.revision := old.revision + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
