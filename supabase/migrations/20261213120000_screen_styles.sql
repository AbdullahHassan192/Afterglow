alter table public.guest_rooms drop constraint guest_rooms_screen_layout_check,
  add constraint guest_rooms_screen_layout_check check (screen_layout in ('single','broadsheet','cinema','album','gallery'));
