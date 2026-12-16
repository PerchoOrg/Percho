-- A board can wait for photos (phase1049).
--
-- Owner 2026-12-16, on Adagio sent back twice as 「太少了」: a send-back only
-- replaces the marked shots, so a thin board got thinner (3 → 2 → 1). A
-- reviewer now marks the whole board "Too few photos": the Mac looks for the
-- community's photos once more (research again → plan). More in the
-- community → a new board to review; none → the board waits here, off the
-- review queue, until someone brings photos from inside the community (an
-- agent's Spotlight, a shoot) and the film is planned again.

alter table public.film_boards
  drop constraint film_boards_state_check,
  add constraint film_boards_state_check
    check (state in ('review', 'fixing', 'rendering', 'watch', 'live', 'show', 'waiting', 'closed'));
