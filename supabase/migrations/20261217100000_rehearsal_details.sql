-- The reorganized studio edits a rehearsal's names, date, title and venue in Before → Details,
-- and steps the projector forward or back from During. Rehearsals have no account, so the editor
-- token authorizes the change, as it does for update_open_rehearsal.
create function public.edit_open_rehearsal(p_editor uuid, p_details jsonb default null, p_step integer default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.guest_rooms;
begin
  if p_step is not null and p_step not in (-1, 1) then
    raise exception 'Invalid step' using errcode='22023';
  end if;
  perform w.id from public.weddings w join public.guest_rooms g on g.wedding_id=w.id
    where g.editor_token=p_editor and g.expires_at>now() for update of w;
  select * into r from public.guest_rooms
    where editor_token=p_editor and wedding_id is not null and not archived and expires_at>now() for update;
  if not found then return false; end if;
  if p_details is not null then
    -- The weddings table's checks reject blank names, long fields and out-of-range dates.
    update public.weddings set
      partner_one=trim(p_details->>'partner_one'),
      partner_two=trim(p_details->>'partner_two'),
      wedding_date=(p_details->>'wedding_date')::date,
      publication=nullif(trim(coalesce(p_details->>'publication','')),''),
      venue=trim(coalesce(p_details->>'venue',''))
    where id=r.wedding_id;
  end if;
  if p_step is not null then
    update public.guest_rooms set screen_step=screen_step+p_step, rotation_paused=true, screen_scene='stories'
      where id=r.id;
  end if;
  return true;
end;
$$;
revoke all on function public.edit_open_rehearsal(uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function public.edit_open_rehearsal(uuid,jsonb,integer) to service_role;
