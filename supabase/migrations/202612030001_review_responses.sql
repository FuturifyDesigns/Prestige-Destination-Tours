begin;
alter table public.guest_reviews
  add column if not exists staff_response text
    check (staff_response is null or char_length(btrim(staff_response)) between 1 and 2000),
  add column if not exists responded_at timestamptz;

-- Existing staff-only RLS policies also protect responses. Visitors cannot insert
-- or update these columns; the server records the response timestamp.
grant update (staff_response) on public.guest_reviews to authenticated;
create or replace function prestige_private.timestamp_review_response()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.staff_response is distinct from old.staff_response then
    new.staff_response := nullif(btrim(new.staff_response), '');
    new.responded_at := case when new.staff_response is null then null else now() end;
  end if;
  return new;
end;
$$;
revoke all on function prestige_private.timestamp_review_response() from public, anon, authenticated;
drop trigger if exists guest_review_response_timestamp on public.guest_reviews;
create trigger guest_review_response_timestamp before update on public.guest_reviews
  for each row execute function prestige_private.timestamp_review_response();
commit;
