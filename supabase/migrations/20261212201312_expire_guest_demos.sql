create function public.discard_expired_guest_demos(p_rooms uuid[])
returns void
language sql security definer set search_path = '' as $$
  delete from public.guest_rooms
  where id = any(p_rooms) and expires_at <= now() and sample is not null;
$$;
revoke execute on function public.discard_expired_guest_demos(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.discard_expired_guest_demos(uuid[]) to service_role;
