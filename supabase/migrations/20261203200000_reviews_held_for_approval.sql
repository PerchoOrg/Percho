-- Reviews wait for approval again (phase631).
--
-- Owner 2026-12-03, before 1.1.4 goes to App Review: 「给评论加审核」. For a
-- day (phase603, `20261203070000_reviews_go_live.sql`) a review was live the
-- moment it was written. App Store guideline 1.2 expects user content to be
-- filtered before others see it, or reported and its writer blocked; the app
-- has a Report link and no block, and 1.0–1.1.3 passed review on "a person
-- reads every review before it appears". That is the rule again.
--
-- Still decided in the table, not the app — every installed build writes
-- `status = 'pending'` and none can be trusted to. The trigger sets the
-- status of every write a signed-in person makes: `pending`, unless an admin
-- had hidden the row (`rejected`), which an edit does not undo. So an edit of
-- an approved review sends it back to be read, as before phase603. The
-- service role — the admin's Approve / Hide — carries no uid and writes the
-- status it means.
--
-- The write policies stay as phase603 left them (no status clause): a check
-- runs after BEFORE ROW triggers and the trigger already fixes the status.
-- Reviews approved or published until now stay as they are.

drop trigger community_reviews_go_live on public.community_reviews;
drop function public.community_reviews_go_live();

create function public.community_reviews_hold()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'rejected' then
    new.status := 'rejected';
  else
    new.status := 'pending';
  end if;
  return new;
end;
$$;

create trigger community_reviews_hold
  before insert or update on public.community_reviews
  for each row execute function public.community_reviews_hold();

alter table public.community_reviews alter column status set default 'pending';
