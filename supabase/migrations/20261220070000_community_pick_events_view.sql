-- A place's card come to rest on the buyer's screen (phase1071): `view` joins
-- the kinds of `community_pick_events`, so a card passed over can be told from
-- one never scrolled to. The browser an act came from rides in `detail`
-- (`browser`), which needs no change here.
alter table public.community_pick_events
  drop constraint community_pick_events_kind_check,
  add constraint community_pick_events_kind_check check (
    kind in ('open', 'play', 'watch', 'map', 'homes', 'home', 'view', 'verdict', 'note', 'send')
  );
