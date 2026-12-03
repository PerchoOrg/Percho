-- Reviews are live when they are written (phase603).
--
-- Owner 2026-12-03, on the admin's Reviews tab: "why do we need this? no need
-- to review the reviews, they should go live immediately". Until now a review
-- was written as `pending` and shown to nobody until an admin pressed Approve
-- (`20260904170000_community_reviews.sql`).
--
-- The rule moves into the table rather than the app: every installed build
-- writes `status = 'pending'`, and a store release is not what this should
-- wait for. A trigger sets the status of every write a signed-in person makes:
-- `approved`, unless the row was hidden by an admin (`rejected`), which an
-- edit does not undo. The service role — the admin's Hide / Show — carries no
-- uid and writes the status it means.
--
-- The two write policies drop `status = 'pending'` from their checks. A check
-- is evaluated after BEFORE ROW triggers, so it would now refuse every write;
-- and what it guarded (a client approving itself) is what the trigger decides.
-- Who may write is unchanged: a user, their own row.

create function public.community_reviews_go_live()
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
    new.status := 'approved';
  end if;
  return new;
end;
$$;

create trigger community_reviews_go_live
  before insert or update on public.community_reviews
  for each row execute function public.community_reviews_go_live();

drop policy "user submits review" on public.community_reviews;
create policy "user submits review" on public.community_reviews
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy "user edits own review" on public.community_reviews;
create policy "user edits own review" on public.community_reviews
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.community_reviews alter column status set default 'approved';

-- The reviews waiting in the queue this replaces.
update public.community_reviews
  set status = 'approved', reviewed_at = now()
  where status = 'pending';
