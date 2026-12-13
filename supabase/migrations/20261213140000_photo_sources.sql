alter table public.guest_stories add column source_path text unique
  check(source_path is null or source_path = left(photo_path,-4)||'-source.jpg');

create function public.record_guest_story_with_source(
  p_token uuid, p_request uuid, p_photo text, p_headline text, p_caption text, p_byline text, p_crop integer, p_source text
) returns text language plpgsql security definer set search_path='' as $$
declare result text;
begin
  result := public.record_guest_story(p_token,p_request,p_photo,p_headline,p_caption,p_byline,p_crop);
  if result='saved' and p_source is not null then
    update public.guest_stories set source_path=p_source where photo_path=p_photo;
  end if;
  return result;
end;
$$;
revoke all on function public.record_guest_story_with_source(uuid,uuid,text,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.record_guest_story_with_source(uuid,uuid,text,text,text,text,integer,text) to service_role;

create function public.retire_source_photo() returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- Expired demo cleanup removes both files before deleting the temporary room.
  if old.source_path is not null then
    insert into public.retired_photos(bucket,path) values ('guest-photos',old.source_path) on conflict do nothing;
  end if;
  return old;
end;
$$;
revoke all on function public.retire_source_photo() from public,anon,authenticated;
create trigger retire_source_photo after delete on public.guest_stories
  for each row execute function public.retire_source_photo();
