# Percho — Development Log

> The product was renamed from **Vicinity** to **Percho** on **2026-07-11**.
> Historical entries below preserve the original name in-place — the DEVLOG is
> a record of what was worked on under the product's name at the time.

## Archive

Older entries are split out so this file stays readable in one sitting.
Through November 2026 the split is by month; from 2026-11-30 it is by ISO
week (Monday–Sunday UTC, `docs/devlog/YYYY-Www.md`), because a month had
grown to 2 MB. This file holds the current week only. Same
reverse-chronological format, same content.

The 2026-09 entries were condensed once, in phase184, when this file had
reached 861 KB. New entries are written at normal length; compress at
rotation, not on the way in.

- [`docs/devlog/2026-W52.md`](docs/devlog/2026-W52.md) — 375 entries (Dec 21 – Dec 27)
- [`docs/devlog/2026-W51.md`](docs/devlog/2026-W51.md) — 140 entries (Dec 14 – Dec 20)
- [`docs/devlog/2026-W50.md`](docs/devlog/2026-W50.md) — 411 entries (Dec 7 – Dec 13)
- [`docs/devlog/2026-W49.md`](docs/devlog/2026-W49.md) — 336 entries (Nov 30 – Dec 6)
- [`docs/devlog/2026-11.md`](docs/devlog/2026-11.md) — 262 entries
- [`docs/devlog/2026-10.md`](docs/devlog/2026-10.md) — 10 entries
- [`docs/devlog/2026-09.md`](docs/devlog/2026-09.md) — 217 entries
- [`docs/devlog/2026-08.md`](docs/devlog/2026-08.md) — 208 entries
- [`docs/devlog/2026-07.md`](docs/devlog/2026-07.md) — 168 entries
- [`docs/devlog/2026-06.md`](docs/devlog/2026-06.md) — 54 entries

---

## 2026-12-28 00:09 UTC — phase1371: his objection to the photo-reading trial — it measured refusing bad photographs, not picking good ones; the second reading stopped; a page for him to pick from (`/demos/photo-picks-v1`); the log's week turned

**Owner**, of phase1369's result, as the build of its "final version" had begun: 「稍等 我的取舍主要是删除坏照片 这一步大部分是人工 你需要全方位的比对 尤其是选到好照片的能力」. He is right, and the page of phase1369 says more than it measured.

**What phase1369 measured and what it did not.** Its 513 labels (`photo-taste-labels.json`) are his keep-or-leave marks on photographs older rules had refused: all of it is the REFUSING of bad photographs, which he mostly does by hand on a board anyway. On that the wordings were told apart (85% against 81%). On picking the good ones it looked only at how `appeal` spreads (2/3/4/5 = 20/98/37/2 of 157) and never at whether a 4 is a better photograph than a 3 — said on the page as "not tried", under a conclusion that read as settled. Nor were the descriptions compared, which are all a told film's writer ever knows of a picture.

**Stopped at once**: the one-shot job `com.percho.photo-more` (the second reading of the 31,172 film candidates, begun minutes before on his 「开始做吧」) — booted out and its plist removed after 91 readings ($0.05). What it wrote (`ai_tags.more` on 91 photographs) is additive and read by nothing. Not to be started again until the wording is settled by the fuller comparison: a changed wording would mean reading all of them twice.

**Parked, not merged**: `origin/phase1370/second-reading` (`9d9474e8c`) — `lib/poi/photo-more.ts` (the short prompt, its reader, the read and the backlog script `pnpm photo:more`), the `tag` step reading a film's candidates a second time, the first reading's prompt less `applicable_buckets` and `mood`, tracks `tag` (a `same` wording) and `tag.more` v1. Typecheck, lint and its tests pass. Main asks as before.

**Why his own eye is needed.** What the library holds of a person's choices is refusals: 591 photographs refused by hand, 887 board marks (55 of them "same scene twice"), against 33 approved by hand. There is no record anywhere of "this is the best photograph of this place". So the measure has to be made: `/demos/photo-picks-v1` — forty places of the films on show (16 a community's own, 8 outdoors, 6 to eat, 5 schools, 5 things to do; drawn by seed), eight candidate photographs each as a film's plan would be offered them (not refused, scored 0.85 or better; 297 in all, thumbnails in `demo-assets/photo-picks-v1/`). He taps the two or three he would show, a second tap on a community's own marks the one he would open on, a third marks one he would not use; one pasted line comes back.

**What will be held to his picks** (the all-round comparison; nothing of it run yet):
- *by a number*: each wording's `score` and `appeal` as a ranking inside a place — do his picks stand in its top three more often than chance;
- *by the description*: a text writer given only each wording's descriptions of the eight, as a told film's plan is today — which does it choose;
- *by the eye*: a photo model shown the eight together, the small one and a stronger one — the choice he asked the price of;
- *the opening*: his pick against `part` (sign, gate, overview) and against the opener the curator names;
- with what is already measured: refusing (the 513), film candidates kept (200), another place found (16 + 48), two reads of one prompt, the price of each.

**Seen while building the page**: its first place, "Williams Park Community", is eight photographs of Smyrna Market Village — the town's centre filed as the community's own, again; Campbell High's eight hold two photographs twice.

**The log**: the week turned at this entry. Week 52's 375 entries (Dec 21 – Dec 27) are in `docs/devlog/2026-W52.md`; this file holds the new week.

**Next steps**: his line from the page; meanwhile the machine's side of the comparison is read on the same 297 photographs, so that his line settles it at once. The plan of 2026-12-27 (groups by kind, the opening, re-filing, lines written again over reviewed photographs) waits on the reading's wording only where it reads `appeal` or `part`; the rest of it is not begun.

