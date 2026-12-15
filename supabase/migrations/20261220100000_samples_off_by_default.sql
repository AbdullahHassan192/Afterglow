-- New rehearsals start empty. Sample photos, notes and votes are still seeded with every room, but they only
-- show once the couple asks for them: by starting the guided tour, or with the "Show sample content" switch.
-- Rooms that already exist keep their current setting.
alter table public.guest_rooms alter column show_samples set default false;
