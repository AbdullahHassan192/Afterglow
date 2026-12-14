-- The newspaper editor saves its pages to the server, so a layout made in a rehearsal survives signing in,
-- another device or a cleared browser. Layouts live in their own table: saving one does not change the
-- wedding's editing revision or tell open readers that the wedding changed.
create table public.newspaper_layouts (
  wedding_id uuid primary key references public.weddings(id) on delete cascade,
  layout jsonb not null check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) <= 262144),
  updated_at timestamptz not null default now()
);

alter table public.newspaper_layouts enable row level security;
revoke all on public.newspaper_layouts from public, anon, authenticated;
grant select on public.newspaper_layouts to authenticated;
grant select on public.newspaper_layouts to service_role;

create policy "Hosts read their own newspaper layouts" on public.newspaper_layouts for select
  to authenticated using (
    exists (select 1 from public.weddings w where w.id = wedding_id and w.owner_id = (select auth.uid()))
  );

-- Signed-in hosts save the layout of a wedding they own.
create function public.save_newspaper_layout(p_wedding uuid, p_layout jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.weddings where id = p_wedding and owner_id = (select auth.uid())) then
    return false;
  end if;
  insert into public.newspaper_layouts (wedding_id, layout) values (p_wedding, p_layout)
    on conflict (wedding_id) do update set layout = excluded.layout, updated_at = now();
  return true;
end;
$$;
revoke all on function public.save_newspaper_layout(uuid, jsonb) from public, anon;
grant execute on function public.save_newspaper_layout(uuid, jsonb) to authenticated;

-- Rehearsals have no account, so the editor token authorizes the save, as it does for edit_open_rehearsal.
create function public.save_open_rehearsal_layout(p_editor uuid, p_layout jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  select wedding_id into w from public.guest_rooms
    where editor_token = p_editor and wedding_id is not null and not archived and expires_at > now();
  if w is null then return false; end if;
  insert into public.newspaper_layouts (wedding_id, layout) values (w, p_layout)
    on conflict (wedding_id) do update set layout = excluded.layout, updated_at = now();
  return true;
end;
$$;
revoke all on function public.save_open_rehearsal_layout(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_open_rehearsal_layout(uuid, jsonb) to service_role;
