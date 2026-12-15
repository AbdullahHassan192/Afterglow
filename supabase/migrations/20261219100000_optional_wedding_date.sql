-- A couple can start without a wedding date ("Not set yet? Leave it blank."). Store that as null
-- instead of inventing a date, so the studio, masthead and guest page show a placeholder until they pick one.
-- The range check still applies to dates that are set, and every comparison with current_date already
-- treats null as "not the wedding day yet".
alter table public.weddings alter column wedding_date drop not null;
