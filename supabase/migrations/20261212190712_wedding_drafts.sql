create table public.weddings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  partner_one text not null check (length(trim(partner_one)) between 1 and 36),
  partner_two text not null check (length(trim(partner_two)) between 1 and 36),
  wedding_date date not null check (wedding_date between date '1900-01-01' and date '2200-12-31'),
  -- A null title follows the names as they change.
  publication text check (length(trim(publication)) between 1 and 60),
  venue text not null default '' check (length(venue) <= 64),
  opening_story text not null default '' check (length(opening_story) <= 280),
  editor_note text not null default '' check (length(editor_note) <= 155),
  cover_path text check (cover_path ~ ('^' || owner_id::text || '/' || id::text || '/[a-f0-9-]{36}[.]jpg$')),
  crop smallint not null default 50 check (crop between 0 and 100),
  access_level text not null default 'rehearsal' check (access_level in ('rehearsal', 'paid')),
  submissions_open boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index weddings_by_owner on public.weddings (owner_id, updated_at desc);
alter table public.weddings enable row level security;
revoke all on public.weddings from public, anon, authenticated;
grant select on public.weddings to authenticated;
grant insert (id, partner_one, partner_two, wedding_date, publication, venue,
  opening_story, editor_note, cover_path, crop) on public.weddings to authenticated;
grant update (partner_one, partner_two, wedding_date, publication, venue,
  opening_story, editor_note, cover_path, crop) on public.weddings to authenticated;

create policy "Hosts see their own weddings" on public.weddings for select
  to authenticated using (owner_id = (select auth.uid()));
create policy "Hosts create their own weddings" on public.weddings for insert
  to authenticated with check (owner_id = (select auth.uid()));
create policy "Hosts edit their own weddings" on public.weddings for update
  to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create function public.revise_wedding() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.revise_wedding() from public, anon, authenticated;
create trigger revise_wedding before update on public.weddings
  for each row execute function public.revise_wedding();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('wedding-covers', 'wedding-covers', false, 3145728, array['image/jpeg']);

create policy "Hosts upload private covers" on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-covers'
    and name ~ ('^' || (select auth.uid())::text || '/[a-f0-9-]{36}/[a-f0-9-]{36}[.]jpg$'));
create policy "Hosts read private covers" on storage.objects for select to authenticated
  using (bucket_id = 'wedding-covers' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy "Hosts remove unused covers" on storage.objects for delete to authenticated
  using (bucket_id = 'wedding-covers' and split_part(name, '/', 1) = (select auth.uid())::text
    and not exists (select 1 from public.weddings w where w.cover_path = objects.name));
