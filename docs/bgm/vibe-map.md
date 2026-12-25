# Music for the films

**Last updated**: 2026-12-25 (phase1290)

Where it lives: the public Storage bucket `bgm` (`acoustic/`, `piano/`,
`electronic/`), with `_state/state.json` beside it — what is approved, pending,
rejected or retired, and each track's title, style and length. The files as they
were before levelling are in `_originals/`. The render workers copy the bucket
every 15 minutes (`scripts/render-worker/pull-bgm.sh`).

## What a track must be

Instrumental, steady from beginning to end, quiet enough to sit under a voice:
no vocals, no swells, no drops, no big finish. Heard on a phone speaker, so the
tune sits above a light bass. 100 s or longer — a community film runs to about
97 s, and a shorter track plays twice. Every track is at −16 LUFS.

## Which track a film gets

`chooseBgm` in `lib/poi/tour-steps/plan.ts`, with the rules in `lib/bgm/`:

1. Never one that is pending, rejected or retired, nor one shorter than the film.
2. One that no other film of its city has, films only planned counted too
   (`in-use.ts`).
3. Among those the styles take turns, and one that suits the place has three
   turns more (`stylesForPlace` in `styles.ts`): strings for a golf course, a
   harp for a lake, soft keys for a place on foot.
4. Then the one the library has used least.

A film that went out keeps its track unless a film of its city has it too and
another is heard less there. A home for sale follows its age and price instead,
and no other home of its community has the same track while there is a choice.

## Adding music

`scripts/admin/bgm-styles.ts`: `make` → `hear` → `upload` (pending) → the owner
listens → `approve`. A track is $0.10. Tracks of one style sound close to each
other, so more variety means another style, not more of one. For files from
elsewhere, `/admin/pipeline/bgm`, then `measure-bgm.ts --level`; the licence must
allow commercial use, and a Kevin MacLeod track (CC BY 4.0) must be named on
`/credits`.

## Changing the music of films on show

`scripts/admin/swap-film-music.ts`: the picture is taken from the cut on show and
only the sound is made again — 20–40 s a film, no model called. Each time costs
the picture one more pass of compression, so not over and over.
