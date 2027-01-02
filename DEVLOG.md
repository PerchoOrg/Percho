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

## 2027-01-02 01:32 UTC — phase1665.1: OTA of the grey disc for the archived conversations, to 1.1.2 through 1.3.0

**Objective**: the owner: 「ota」, to phase1665.
**Published**, phase1665's three files in the app, the same patch on the newest update of each runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/f655d5f7-e958-4f79-a5bd-9db29ff7ae2f`, on `8c486b7b`.
- 1.2.0 (36, `18e8bc6a`): `ota/7a1e5969-3da0-413a-a569-9d221cda11c2`, on `fb4d6dcb`.
- 1.1.4 (33, `8aeb975e`): `ota/3c462ba4-8b6a-48a7-99f9-d122b80913db`, on `ca15765b`.
- 1.1.3 (27, `d4a72525`): `ota/b981c9c0-2f8c-4eb8-a1fc-70a86ec94e7f`, on `12c9bc28`.
- 1.1.2 (25, `e762540b`): `ota/7ee84d55-9175-41ce-b7a4-1d4be2cb0e4e`, on `62f211ea`.

**Checks**: all five rehearsed: nothing but the patch differs, fingerprints, `tsc`, 1,970 / 1,963 / 1,963 / 1,962 / 1,962 tests, the last two with the known `question-frames` failure. In a muted simulator, removed since: the feed and a buyer's side on 1.3.0, an agent's on 1.2.0 and on 1.1.4. Afterwards the update server, asked as a phone of each version, handed out the new files, the same bytes as were built. Not looked at: a real phone; 1.1.3 and 1.1.2 in a simulator.
**Not in it**: phase1661 (the Search map), on main since before this was published and waiting for its own word.
**Next steps**: none. Kit: `~/.config/percho/session-notes/disc-ota-2027-01-01/`.

## 2027-01-02 01:23 UTC — phase1661: the Search map comes to the card it is swiped to, and its row has more than one

**Objective**: the owner, with a picture of Search: 「列表里只有一个 Greater Atlanta，有没有可能后面多放一点？…City 或者是 Community」, and 「滑底下的列表，它会在地图里地图上 highlight，但是没有居中 … 先不说放大，就先居中 … 地图和列表一个互相辉映的关系」.
**Actions** (`app/(tabs)/search.tsx`, `lib/search/map-row.ts` new, `regionCentredOn` in `map-places.ts`):
- A swipe to another card brings its place to the middle of what is clear of the map (between the box and the cards), as close in as it was.
- The row is kept as it was while it is swiped along (`KeptRow`). Since phase503 the map did not move, because the places that come into view would change the row under the finger. The buyer's own move of the map, other filters, or a tap on a mark with no card in it makes a new row.
- Zoomed out, the cities in view come after the metro area, 20 at most: with homes for sale first, most sold first, three of the north before the mixing (`citiesInTurn`, the feed's own order). With filters on, the communities they leave; until now that view had no cards at all. The one whose card is up is taken out of its count and has its own mark.
- Fewer than eight in view, at any zoom: the nearest past the edges come after them. A street with one film had one card.
- Zoomed in to a city whose card is up, its communities come after it.
- Closer in, the communities are in the order of the List. They were by the alphabet, against the ruling of 2026-12-31.

**Decisions**:
- A tap on a mark does not move the map: the second tap opens it (phase1587) and it must still be under the finger.
- While the row moves the map, what the map reports is not read: a flight cut short by the next swipe reports a place between the two. A touch of the map ends that.
- The spans stay as they are in a flight, so the counts are not grouped anew at each swipe.
- No zooming in, on his word.

**Checks**: `pnpm check` of the whole repo. A muted simulator of my own (iPhone 17, signed out), by touch: the metro view, two zooms of counts, the photographs, the street; four quick swipes in a row; a pan after a swipe; the centred mark tapped open; a card opened and back, the row still there; filters on; a typed search.
**Not checked**: a real phone; Android; the tap on a mark outside a kept row.
**Cost**: where communities are drawn as themselves, a swipe asks `/api/mobile/map` once more (and `/basic` closer in), as a pan does. Zoomed out it asks nothing.
**Next steps**: 「ota」. Send picks' map and the agent's map of homes use the same cards and still only ring the mark: his to say.

## 2027-01-02 01:21 UTC — phase1665: the way to the archived conversations is a grey disc on both pages

**Objective**: the owner's choice off `/demos/archived-v2`: 「灰色圆钮」. He named no icon, so the box stays.
**Actions**: `ArchivedButton.tsx` is one form, the grey disc as large as the ＋ that a buyer's Messages had since phase1660.1; its `disc` prop is gone. `(tabs)/agent.tsx`: the heading's line is as tall as the disc whether it is there or not, so archiving the first conversation does not move the list.
**Decisions**: the list on the Agent tab stands 5 pt further from the heading than before, for everybody, so that the disc does not touch it. Hit area 4 pt around the disc on both pages (46 pt), because the ＋ is 10 pt away on a buyer's page.
**Resolution**: types, lint, the unreachable scan, 1,982 mobile and 3,954 web tests pass. Walked in a simulator with made-up people: an agent with ten clients, and a buyer with two agents and then with none left in the list. Not looked at on a real phone.
**Next steps**: it reaches phones by an OTA, on his word; the bases are phase1660.2's tags.

## 2027-01-02 01:15 UTC — phase1663: a demo of other styles for "Archived"

**Objective**: the owner, on the box of phase1660.1: 「这个archived有别的样式吗 给我几个demo」.
**Actions**: `apps/web/public/demos/archived-v2/index.html`. The place stays (the heading's line, right), only the look changes. What is live now, then five: a grey pill that says "Archived", the bare word, a grey disc with the box on both pages, two words side by side that swap the list in place, three dots with a menu. Each for the agent's tab and a buyer's Messages, upper part of the phone only, and the page says so. Under them five other drawings for the icon (box bold, box filled, tray, folder, clock), from Phosphor, the set the app's icons come from.
**Decisions**: the pill is marked as my pick: it says what it is, it is the same grey as the two buttons above it, and it is one form on both pages. No count in any of them (owner 2026-12-23) and nothing shows until something is archived. No app code until he chooses.
**Next steps**: his number; then `ArchivedButton.tsx`, and an OTA on his word.

## 2027-01-02 01:13 UTC — phase1662: a demo of what stands at a conversation's lower left and upper right

**Objective**: the owner, over two screenshots of a client's conversation: the ＋'s names 「要和其他地方一致，比如说 Community Pics」, and of "Same person as… / Report / Block": 「从来没见过在和人对话的时候有这个。你再重新设计一下这个左下角和右上角应该放什么东西」. A page to choose from; no app code.
**Actions**: `/demos/chat-menus-v1`:
- 1, the ＋: "Community Picks", "Homes for sale", "Photos and videos", in that order. It was "Photos and videos", "Communities", "Homes". The Homes page's own title goes with it.
- 2, the upper right: the "…" goes on both sides. The name over the conversation opens the person's page (a small arrow after it), with Report and Block at its foot. A client's page has their Community Picks with the answers, and "Same person as…" as "Merge with another client"; an agent's has Call and Email.
- A (recommended): nothing at an agent's upper right; a buyer keeps the phone. B: the same, and "♥ 2" there, how many places the client liked.

**Found**: App Store guideline 1.2 asks an app with user content for a way to report and a way to block, and does not say where: they can move, not go. Apple's own Messages has Block behind the contact at the top of the conversation (support.apple.com/en-us/111104). WhatsApp's, Messenger's and Airbnb's help pages gave only their desktop steps, so the page does not quote them.
**Decisions**: between two agents the ＋ keeps "Communities": what goes there is a card for each community (phase1179), not a list of Community Picks. The Saved tab's filter says "Homes" for what was saved and is left as it is.
**Next steps**: his choice. All of a client's page is in what `GET /agent/clients/[key]` already answers (`picks`, `joins`, `joined`, `blocked`), so it is app code alone and can go by OTA.

## 2027-01-02 01:07 UTC — phase1660.2: OTA of the archived conversations' box, to 1.1.2 through 1.3.0

**Objective**: the owner: 「ota」, to phase1660.1.
**Published**, phase1660.1's seven files in the app, the same patch on the newest update of each runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/8c486b7b-0096-452a-803a-7bf3d3e978f3`, on `2fa92b0d`.
- 1.2.0 (36, `18e8bc6a`): `ota/fb4d6dcb-2f1a-4eed-85e8-20efbc332d9e`, on `7071b306`.
- 1.1.4 (33, `8aeb975e`): `ota/ca15765b-2d7d-40bd-b265-d03685c8d83d`, on `32ae7989`.
- 1.1.3 (27, `d4a72525`): `ota/12c9bc28-29bd-4c6f-a1a6-f624d94d1b79`, on `c362d2fa`.
- 1.1.2 (25, `e762540b`): `ota/62f211ea-252a-43c7-bb87-7d1f1eb1c5f1`, on `98ef72b4`.

**Checks**: all five rehearsed: nothing but the patch differs, fingerprints (two icon fonts changed and they did not move), `tsc`, 1,970 / 1,963 / 1,963 / 1,962 / 1,962 tests, the last two with the known `question-frames` failure. In a muted simulator, removed since: the feed and a buyer's side on 1.3.0, an agent's on 1.2.0 and on 1.1.4; a row archived, the box, the page behind it. Afterwards the update server, asked as a phone of each version, gave the new update; its file is the one built here, and its icon font is main's, with the box in it.
**Not checked**: a real phone; 1.1.3 and 1.1.2 in the simulator.
**Kit**: `~/.config/percho/session-notes/archived-ota-2027-01-01/`: `pub.sh <version>` (its patch is `--binary` now), `ask.py`.

## 2027-01-02 00:48 UTC — phase1660.1: the archived conversations are behind a box on the heading's line

**Objective**: the owner: 「A」, off `/demos/archived-v1`.
**Actions**:
- `components/messages/ArchivedButton.tsx`: a box, bare at the right of "Messages" on the Agent tab, centred under the ＋; a grey disc beside the ＋ on a buyer's Messages. There only when something is archived, with no count, and it opens the same page.
- "Archived ›" is gone from the foot of an agent's list and from under a buyer's. "Show more" has the foot to itself, centered, and the whole line is the button.
- `archive` in both icon fonts (Phosphor's own, by `scripts/icon-fonts/build-icon-font.py`). The script run unchanged gives the committed files byte for byte; with the one name added, no other glyph, width or metric differs.

**Decisions**: the box is taller than the word beside it and takes no height of its own, so the list does not move when the first conversation is archived. An agent who has archived everyone sees the empty tab's own line and the box; until now it was a card with "Archived ›" alone in it.
**Checks**: types, lint, tests and the unreachable scan of the whole repo. In a muted simulator of my own, signed in as made-up people: an agent with ten clients and one with one, a buyer with two; a row pulled left and archived, the box appears, the page behind it, everything archived.
**Not checked**: a real phone; Android.
**Next steps**: 「ota」. Bases: phase1657.5's five tags. The two `.ttf` go with it, so the patch is `git diff --binary`.

## 2027-01-02 00:31 UTC — phase1660: a demo of where "Archived" could stand

**Objective**: the owner: 「agent archived那个按钮有没有别的样式 或者别的位置 不太好看 你看看别人怎么做的」. A page to choose from; no app code.
**Actions**: `/demos/archived-v1`: today's, and three others, each for an agent with three conversations, an agent with more than seven, and a buyer.
- A (recommended): a box icon on the heading's line, in line with the ＋ on the Agent tab; on a buyer's Messages, where the heading has the ＋ beside it, a grey disc next to that. "Show more" is alone in the list's foot, centered.
- B: a row on top of the list, as WhatsApp has it.
- C: still last, but a whole row like a person's.

**Found**: five apps' own help pages: WhatsApp on top of the list, Telegram in the list and can be hidden, Messenger, Google Messages and Airbnb in a menu. Signal's page refuses to be read and is left out; WhatsApp's and Airbnb's steps are of the desktop, Google Messages is Android's, Telegram's page is of 2019.
**Decisions**: A, because the row is for what has been put away: B has it first every time the tab is opened, and C has it a scroll away with many clients. "No count" (2026-12-23) holds in all three, and so does that it is there only when something is archived.
**Next steps**: his choice. The app has no box icon yet: `PerchoIcons.ttf` needs the glyph, or it is drawn of bars as the ＋ is.

## 2027-01-02 00:22 UTC — phase1657.5: OTA of the notifications question and of messages at once, to 1.1.2 through 1.3.0

**Objective**: the owner: 「ota」, to the question whether phase1657.3 (notifications) and phase1659 (a message shows at once, a name asked after an agent's code) should go to phones together. The other session published nothing and left both to this one.
**Published**, the app's half of both, each on the newest update of its runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/2fa92b0d-5c87-46e9-ac27-2386d290bbc2`, on `4cc05721`.
- 1.2.0 (36, `18e8bc6a`): `ota/7071b306-d61b-4f76-b574-0a761300220f`, on `421e065d`.
- 1.1.4 (33, `8aeb975e`): `ota/32ae7989-b3b5-4b89-b88d-072d6af7e1c2`, on `3c5b25c0`.
- 1.1.3 (27, `d4a72525`): `ota/c362d2fa-277a-4125-8842-a58d22dccd61`, on `909c8b05`.
- 1.1.2 (25, `e762540b`): `ota/98ef72b4-b7b3-4e3a-8144-7dd99481c95f`, on `e9cc8aac`.

**Found**: 1.1.4, 1.1.3 and 1.1.2 have no push module, and their `lib/push/device.ts` is a stub. The notifications half does nothing there: no question and no line, as nothing could ring. An OTA cannot bring it; only a newer version from the store does. The owner had been told "five versions" for both, and is told otherwise with this.
**Decisions**: two patches of the same 14 files, which differ in `device.ts` alone. 1.3.0 and 1.2.0 have `askForPushOnce` on their own `native()` (main's is on Android's `pushable()`, not on phones); the three older ones have it as one more stub, so that main's screens go on running there as they are. `device.test.ts` stays on main: the live trees have none.
**Checks**: all five rehearsed: nothing but the patch differs, fingerprints, `tsc`, 1,970 / 1,963 / 1,963 / 1,962 / 1,962 tests, the last two with the known `question-frames` failure. The trees of 1.3.0, 1.2.0 and 1.1.4 run in a muted simulator, removed since, with made-up people and a server of the test's own that has a Realtime channel too:
- The feed opens.
- A buyer is asked at an agent's message, says yes, the phone is registered and the line is gone. An agent says no on 1.3.0: the line stands in the conversation and over the list. On 1.1.4 there is neither.
- A message saved while the conversation is open is asked for in the same hundredth of a second and is on the screen 1.2 s later, both sides.
- With no name, the question comes first and then the conversation.

Afterwards the update server, asked as a phone of each version, gave the new update, and its file is the one built here, byte for byte.
**Not checked**: a real phone; the native parts of 1.1.4 and older (their trees ran on 1.3.0's); 1.1.3 and 1.1.2 in the simulator, whose patch is 1.1.4's.
**Kit**: `~/.config/percho/session-notes/messages-ota-2027-01-01/`: `pub.sh <version>`, `ask.py`, and `rig/`, the test's own server and the walks (`go.sh <version> <agent|buyer> <script> [name]`).
**Learnings**: a made-up agent sent to the buyer's page first was asked there, so the walk's "Don't Allow" found nothing. Who is to be asked must meet the first message in the step being tested.

## 2027-01-01 23:56 UTC — phase1657.4: one client's two accounts are one

**Objective**: the owner: 「留google账号」, to phase1657.2's question. Production data only; no code.
**Found on the way**: the email account had a conversation with the same agent by then, begun at 23:32 UTC from their link. So there were two of one person, and a plain move of `buyer_id` would have met the unique rule on agent and buyer.
**Actions**, in one transaction, every row count held to what was read a minute before:
- The older conversation's four messages went into the one in use, and the emptied one was deleted, as the app itself joins two (`adoptWaiting`). It keeps the earlier start and the name the agent knew them by.
- Three saved communities (the account's id is in `device_id` too), two reviews waiting for approval, the agent's name, phone and link name, and their taste (`mergeTaste`, the app's own) are with the email account.
- The Apple sign-in's row in `auth.identities` points at the email account, so either way in opens the same one.
- The emptied account is out of use (`banned_until`), not deleted. Its events stay under it.

Untouched: password, email, `is_admin`, `is_reviewer`, the registered phone.
**Checks**: first on three made-up accounts of my own in the same database, removed since: joined, looked at through the live API as they would see it, undone, looked at again, the same as before. Then the real two, read back.
**Not checked**: a real "Continue with Apple" into the joined account. It was read in GoTrue's source that Apple's `sub` alone finds the account; only the person can try it.
**Kit**, for the next such person: `~/.config/percho/session-notes/one-account-merge-2027-01-01/`: `merge.mts <from> <to> <dir>` writes `before.json`, `apply.sql` and `undo.sql` and changes nothing itself; `rehearse.mjs`. It stops where both saved or reviewed one place. Their own `undo.sql` is kept there.
**Next steps**: 「ota」 for phase1657.3. Phase1659 waits for the same word; whichever is first tells the other, and the bases are phase1658.1's.

## 2027-01-01 23:54 UTC — phase1658.1: OTA of the whole phone icon, to 1.1.2 through 1.3.0

**Objective**: the owner: 「ota」, to phase1658 and the sign-in page together. The sign-in page had gone out at 23:43 UTC from another session (phase1657.3), so this is the icon alone.
**Published**, phase1658's two files alone, each on the newest update of its runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/4cc05721-1ecd-411e-8244-dfca953e8c2b`, on `d5635cf3`.
- 1.2.0 (36, `18e8bc6a`): `ota/421e065d-11f2-4836-a90e-618b528e5c8c`, on `b6535092`.
- 1.1.4 (33, `8aeb975e`): `ota/3c5b25c0-dd59-42a1-94b8-dfac526b320d`, on `0b055240`.
- 1.1.3 (27, `d4a72525`): `ota/909c8b05-6dc9-4b54-9303-0f6d43e55cf6`, on `7bdb9613`.
- 1.1.2 (25, `e762540b`): `ota/e9cc8aac-5bdc-4840-8981-328376596ee9`, on `c1c074ee`.
**Left out**: phase1657.3 (notifications) and phase1659 (messages at once). His word on either was not given here; both sessions have these five tags.
**Checks**: all five rehearsed: nothing but the patch differs, fingerprints, `tsc`, 1,969 / 1,962 / 1,962 / 1,961 / 1,961 tests, the last two with the known `question-frames` failure. The trees of 1.3.0 and 1.2.0 run in a muted simulator, removed since: the feed and a community's page. Afterwards the update server, asked as a phone of each version, gave the new update, and its file is the one built here, byte for byte.
**Not checked**: a real phone. The conversation's bar itself was looked at in phase1658, on main's code; the two files are the same here.
**Kit**: `~/.config/percho/session-notes/phone-icon-ota-2027-01-01/`: `pub.sh <version>`, `ask.py`, which now compares what a phone is handed with the file built.
**Next steps**: 「ota」 for phase1657.3 and phase1659, one after the other.

## 2027-01-01 23:49 UTC — phase1659: a message shows on the other phone the moment it is sent, and an agent's new client has a name

**Objective**: the owner, trying the QR code with a client: 「发送后 tia那边没有立刻显示 要退出到消息列表才看到」, 「我这边名字一直显示a buyer 不对」.
**Found**, in production's request times:
- The open conversation was read again every ten seconds and by nothing else. His message was saved at 23:32:50.9; the client's phone had asked 0.3 s before, and they left the page at 23:33:00.1, half a second before it would ask again.
- The client's account has no name. Signing up with an email asks for none (10 of 17 accounts have none), and the page behind an agent's code connected whoever was signed in without asking. `app/ask.tsx` and a Community Picks link do ask.
**Actions**:
- `tellOpen` (`lib/messages/notify.ts`): when a message, a list or a shortlist is saved, the server calls on the conversation's own Supabase Realtime channel. `hooks/use-thread-moves.ts` listens on both sides' pages and reads the conversation again. The call carries no words and no names. The ten-second asking stays for a phone the call does not reach.
- `messages/with/[slug]`: an account with no name is asked "What should Qiao call you?" before it is connected. Once: it is the account's name from then on.
**Decisions**:
- Not a shorter wait: three seconds would still be seen, and every ask is four reads and a write. Not the push either: a phone with notifications off gets none.
- Read only while the page is on the screen and the app in front, because reading marks it read.
- One listener for as long as the page is there, and not by focus: a channel left and joined again at once hears nothing.
- The agent is never shown the client's email in place of a name.
**Checks**: types, lint, 1,979 + 3,954 tests, the unreachable scan. The call reached two listeners in 0.05–0.16 s, five of five, and no other conversation's. In a muted simulator of my own, signed in as the demo client: the question, the name kept, the conversation opened, and messages of the demo agent on the screen. Then through production on `5a0d00330`, both ways between the two demo accounts: the phone had read each of six messages 0.3–0.5 s after it was saved, also after eight seconds away from the app. The test messages and the name are taken back.
**Not checked**: a real phone; Android.
**Risks**: two copies of one conversation open at once (a notification tapped while in it) share the channel; when the upper one closes, the lower one is back to the ten seconds. With Apple, the name comes just after the session, so the question may be drawn for a moment before the page goes on by itself.
**Next steps**: 「ota」 for the app's half; it applies cleanly on the five updates phase1658 went out with (44 `4cc05721`, 36 `421e065d`, 33 `3c5b25c0`, 27 `909c8b05`, 25 `e9cc8aac`), and phase1657.3 waits beside it. Connections made before this keep "A buyer" until that client gives a name.

## 2027-01-01 23:48 UTC — phase1657.3: the phone asks about notifications at the first message opened, and the list says when they are off; OTA of the sign-in page

**Objective**: the owner: 「ota / 做 / 留google账号」, to phase1657.2's three: send the sign-in page to phones, build `/demos/notices-on-v1`, and keep the client's email account when her two are joined. This entry is the first two.
**Published**, phase1657.2's six files alone, each on the newest update of its runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/d5635cf3-4463-471f-9cae-173c255e2976`, on `22834686`.
- 1.2.0 (36, `18e8bc6a`): `ota/b6535092-b850-4e70-b29b-49e2334113c2`, on `d9c18c62`.
- 1.1.4 (33, `8aeb975e`): `ota/0b055240-8103-4584-8ae5-1b1b88835b67`, on `3d74cbcf`.
- 1.1.3 (27, `d4a72525`): `ota/7bdb9613-34b6-4c4a-b574-4822ac2cd75e`, on `4920ffa7`.
- 1.1.2 (25, `e762540b`): `ota/c1c074ee-428e-4c16-8e05-b49ae7e415c7`, on `e002ad79`.

**Built**, on main, not on phones:
- A conversation with something of the other side's in it asks iOS's own question, on a phone that was never asked (`askForPushOnce`, `theyWrote`). Until now it was asked of who sent a question, opened picks or wanted to hear of new homes: who only ever received was never asked.
- "Notifications are off. … · Turn on" (`NoticesOff`) stands over the list too, on the Agent tab and on a buyer's Messages tab, while there is a conversation in it. One new line, in five languages; on the Agent tab it is English, as the tab is.
**Decisions**: over the list the line is there for a phone never asked too, not only for one that said no: who has read all their messages opens none. An Android phone that said no once could be asked again by the system; a message does not.
**Checks**: the five OTAs rehearsed (nothing but the patch differs, fingerprints, `tsc`, 1,968 / 1,961 / 1,961 / 1,960 / 1,960 tests, the last two with the known `question-frames` failure), the trees of 1.3.0 and 1.2.0 run in a muted simulator: the feed, and the sign-in page for a new phone and for Apple, Google and a password last. Afterwards the update server, asked as a phone of each version, gave the new update, and its file has the change. For the notifications: `pnpm check`; in the same simulator with made-up people and a server of the test's own, an agent asked at a client's message who says no (the line in the conversation and over the list; "Turn on" opens Settings) and a buyer who says yes (the phone is registered, the line is gone).
**Not checked**: a real phone; that "Turn on" lands on Percho's own page in Settings (the simulator opens Settings at its top).
**Kit**: `~/.config/percho/session-notes/sign-in-ota-2027-01-01/`: `pub.sh <version>`, `ask.py`. The patch is not main's to the letter: the live `auth.tsx` still tells iOS from Android for the keyboard.
**Learnings**: `git diff … -- $FILES` in zsh takes the whole list for one name, and finds no difference. It said the live files were main's; the patch did not apply.
**Next steps**: 「ota」 for the notifications; the two accounts.

## 2027-01-01 23:45 UTC — phase1658: the phone over a conversation is whole again

**Objective**: the owner, with a picture of a conversation: 「上面那个电话按钮 形状fix」.
**Found**: the drawing in the font is right. `RedlineIcon` draws a fill glyph at 1.18 times its slot, and the text, left to measure itself, was held to the slot: what hung over the bottom was cut off, and the glyph stood about 2 pt right of the middle. Every fill icon had it, the phone showed it most. phase400 met the same with the heart and drew the heart smaller (`matchOutline`).
**Actions**: the text in `RedlineIcon` is given the glyph's own em box as its width and height. A test in `icon-font.test.ts` holds it.
**Decisions**: mended in the shared icon and not at the phone, so the check on the feed's questions, the camera where an agent adds photos and a community page's reasons are whole too. Nothing changes size. The outline icons and those with `matchOutline` come out as they were.
**Checks**: in a simulator of my own, muted, removed since: every fill icon at 22 and 13 pt, old beside new, and the conversation's bar with the phone. `pnpm check`.
**Not checked**: Android.
**Next steps**: 「ota」 for the phones; it can go with phase1657.2's sign-in page.

## 2027-01-01 23:27 UTC — phase1657.2: the way in used last is on top of the sign-in form; its line is gone; a demo for turning notifications on

**Objective**: the owner: 「做吧」 to phase1657.1's three, and of the sign-in page: 「那个登陆小字有没有必要说 pick up on any device」.
**Actions**:
- The phone keeps the way in used last (`lastWay` in `state/auth.ts`, written by each sign-in of `lib/auth.ts`, forgotten with a deleted account). Apple's or Google's button is then above the form on "Sign in" (`wayOnTop`, `lib/auth-form.ts`). Everybody else has the order of 2026-11-14. A phone signed in since before this takes it from the account, where the account has one way in only.
- "Sign in" has no line under it. "Create account" says "Keep what you save.", in five languages. "Create an account to keep it on any device.", under "Save Seven Oaks", is as it was.
- Demo `/demos/notices-on-v1`: iOS asks at the first message opened; the line "Notifications are off" stands over the list too. Nothing of it is built.
**Decisions**: the order is read once as the page opens, or the buttons would change places while a sign-in takes the page away. What is kept is a way in and no name.
**Stopped before the merge of the client's two accounts**: the plan he agreed to keeps the Apple one and puts the email one out of use. The email account is the one with `is_admin` and `is_reviewer`; it also has the password and the phone now. That plan would take the console away from them, and giving those rights to the other account was not asked. Put to him the other way round: keep the email account, move the conversation, the saves and the reviews into it, and the Apple sign-in with them.
**Checks**: `pnpm check`. In a simulator of my own, muted, removed since: the page for a new phone and for one that used nothing known, Apple, Google and a password last.
**Not checked**: a real Apple or Google sign-in with the new order; the two are the same buttons as before.
**Next steps**: his word on the merge turned round, on the demo, and 「ota」 for the sign-in page.

## 2027-01-01 23:05 UTC — phase1657.1: is one person with two accounts a real problem, and a second drawing with no new page

**Objective**: the owner on `/demos/one-account-v1`, with a picture of its "One account now" page: 「从没见过这个页面 你再设计设计 我们遇到的是个例还是真问题 要不要解决 怎么解决」.
**Found**, read from production, simulators and the demo and review accounts set apart:
- One person of 17 accounts has two on one phone. They signed out and in again another way; nobody but they and the owner has signed in on a phone a second time.
- It can grow: two of the three Apple accounts hide their address, and a hidden address can be matched with nothing.
- What is not one case: the three messages the owner sent that day rang no phone. The other two readers, both agents on 1.3.0 that day or the day before, have no phone in `push_devices`; the mail reached them. "Notifications are off · Turn on" shows inside a conversation alone (`NoticesOff`). Whether they were asked and said no is not known.
- Three phones tried to sign in (2026-12-13, 12-16, 12-23) and have no account since; the reason was not yet kept then (`why` is phase1614's). They may be Apple's reviewers.
**The proposal**: merge that client's two accounts by hand. Put the way in a phone used last at the top of the sign-in page, same page, same buttons (`/demos/one-account-v2`, part 1); this moves Apple or Google above the form for who used it last, where his word of 2026-11-14 put both under it. Joining two accounts in the app waits for a second person; then it is an iOS alert and no page of ours (part 2).
**Decisions**: "Welcome back" is dropped too: it leaves a name on the phone after signing out, for people who do not exist yet.
**Checks**: the page in headless Chrome at 1680 and 390 wide; `pnpm check`. No app or server code.
**Next steps**: his word on the hand merge and on part 1; a drawing for turning notifications on, if he wants one.

## 2027-01-01 22:51 UTC — phase1657: one person, one account (demo), and why a message brought no notification

**Objective**: the owner wrote to a client who saw no notification: 「你查一查」. Then 「有没有办法把这两个邮箱关联到一个人」, and on a "last used" label: 「你去看看别人怎么做这部分的 … 要非常智能」, 「给我demo」.
**Found**: nothing wrong in the push code. Two causes:
- The client has two accounts, made on one phone: Apple with a hidden address (the conversation, the saves, the reviews) and an email one (nothing in it). A push token belongs to whoever signed in last, so the account written to had no phone. The keychain's `device_id` in `mobile_events` shows both on the same phone. Of 17 accounts no other person has two; the other pair is the demo's.
- The email that stands in for a push bounced: `550 5.1.1 unauthorized sender` from `privaterelay.appleid.com`. The sender has to be registered with Apple (Developer portal, Services, Sign in with Apple for Email Communication).
**Actions**: the owner registered it; the bounced notice was sent again once, 21:24 UTC, and Resend says delivered. Demo `/demos/one-account-v1`, with a phone to tap through. No app or server code.
**The proposal**:
- The sign-in page knows the phone's last account: "Welcome back, Lily", the one way in she used, "Use another account".
- Signed in another way on a phone that knows an account: "Are you also Lily?" once, and only after a second sign-in (Face ID) to the other account are the two made one.
**Decisions**:
- Never joined without that second sign-in: couples share a phone. The question names the person and not what the account holds.
- Apple's own button stays as Apple draws it; the page does not say a bare "Continue".
- From others: Airbnb cannot merge two accounts, and reports 27% fewer duplicates since it asks who you are first; Auth0 asks for the second account right after an Apple sign-in. Apple's guidance: offer linking, never ask for the address somebody hid.
**What a build needs**: Supabase's manual linking (beta, off by default); a merge of our own, as Supabase has none for two existing users; the phone keeping the last account's name and way in, in the keychain.
**Risks**: a new phone, another way in and a hidden address together are not recognised. `agent_threads.buyer_mailed_at` is set when Resend takes the mail, so a later bounce leaves the thread without another email until it is opened.
**Checks**: the page in headless Chrome at 1680 and 390 wide; both flows clicked through, "No" included; `pnpm check`.
**Next steps**: his word on the demo; then the build. The client's two accounts are as they were.

## 2027-01-01 21:38 UTC — phase1656: what 1.4.0 still needed, mended without a build

**Objective**: the owner: 「再检查一下 发布1.4.0之前还有什么需要做的？」, then 「先修 但是别打包 稍等」. Nothing is built, submitted or sent to phones.
**Found**: the five live updates (1.1.2 to 1.3.0) and main differ only in Android's parts, dead code and comments, so an iPhone on any of them has everything. The faults were in the draft and in what only a build can carry.
**Actions**:
- `app.json`, for the next build: the native launch screen is white, as the launch drawing over it is (it was `#F7F5F0`, seen for 1/20 s); `webcredentials:www.percho.co`, so a password saved on the site is offered in the app. The site's `apple-app-site-association` names the app for it (`lib/share/app-links.ts`).
- A review's "You've reviewed this community before…" said "neighbourhood": a British spelling, and not the line that has translations, so four languages read English. A test now asks for all three kinds in all four.
- The 1.4.0 draft in App Store Connect: the notes for the reviewer said Google sign-in was removed (it is back since phase1644) and that the Agent tab has "Look up a home" (gone since phase1148); What's New now has Search by the homes for sale and one Community Picks list for several clients. Read back as written. The words before: `~/.asc-tools/text-140-before.json`.
- Store pictures 4 (Search) and 9 (Saved) show the old look. Taken again, two forms of 4: `/demos/store-screenshots-v12/`. The owner, 21:45 UTC: 「用a 传 但是不打包 还有个改动」: A and the new 9 are on the draft in both sizes, in their old places, each of the twenty read back by checksum (`~/.asc-tools/shots-140-swap.mjs`; the ones before are in the kit's `out/v11`). Pictures 6 and 7 were taken again too and are the same as before.
**Decisions**: the two `places.ts` translation rows with "neighbourhood" stay: nothing says those lines any more.
**Issues**: both lines of `app.json` change the fingerprint of main's iOS build. The bases of the next OTA are the tags in phase1652.12, as before; the review line is the only change here an OTA can carry.
**Checks**: typecheck, lint, tests and the unreachable scan. `expo config --type introspect` has both domains and the white ground.
**Not checked**: the white launch screen and the offered password, which need a build.
**Seen, not mended**: on Search's card for Greater Atlanta a "·" ends the line after the price.
**Next steps**, on his word: one more change of his first, then build 46 attached in place of 45, walked through; his App Privacy (Diagnostics) and a Google sign-in on a real phone; then submit.

## 2027-01-01 21:00 UTC — phase1652.12: OTA of the outline in the kind's colour and the search box, to 1.1.2 through 1.3.0

**Objective**: the owner: 「ota」, asked whether to send phase1652.10 and 1652.11 to phones.
**Published**, each on the newest update of its runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/22834686-ced9-425a-93df-bcf3255084f7`, on `f555bbd1`.
- 1.2.0 (36, `18e8bc6a`): `ota/d9c18c62-7056-4d19-b86c-51ac3c448ea7`, on `1fdd757b`.
- 1.1.4 (33, `8aeb975e`): `ota/3d74cbcf-dedd-4a53-8ebb-0c8122e524f4`, on `ce0d4c5f`.
- 1.1.3 (27, `d4a72525`): `ota/4920ffa7-37b8-49fe-8c03-7d26cc9c7993`, on `9139c045`.
- 1.1.2 (25, `e762540b`): `ota/e002ad79-c0c9-49ee-9265-1713ad276254`, on `658ae49b`.

**What is in it**: the eleven files of the two changes under `apps/mobile`, as on main but for Android's `MarkPhoto` in `map-marks.tsx`, which the bases do not have. The patch is the same on all five.
**Checks**: all five rehearsed: nothing but the patch differs from the live update, fingerprints right, `tsc`, 1,964 / 1,957 / 1,957 / 1,956 / 1,956 tests (the last two with the same `question-frames` failure as in phase1654.3), production server only. The trees of 1.3.0 and 1.2.0 run in a muted simulator, on a 1.3.0 native shell: both start on the feed; a community, a metro area and a city up on the map, results for "Atlanta", an address typed through. Afterwards the update server, asked as a phone of each version, named the new update, and the file it hands out has the change.
**Not checked**: a real phone; the 1.1.x native shells with this update (the change is drawing alone).
**Kit**: `~/.config/percho/session-notes/kind-outline-ota-2027-01-01/`: phase1655's `pub.sh`, which now also holds each checkout to the patch's own lines, and `ask.py`, which reads the file a phone is handed.

## 2027-01-01 20:44 UTC — phase1655: a new version is taken as the app starts, and after two minutes away

**Objective**: the owner: 「为啥要等10分钟 能不能再快点」, then 「好做吧」 to the two below.
**Found**, over the same two weeks: of 620 returns to the app 112 were after ten minutes, 220 after two, 276 after one, and more than half within a minute. 15 of 33 phones never once came back after more than half a minute: they start the app each time, so no shorter wait reaches them. From an update being on the phone to its running: 17 minutes at the median with ten, 9 with two. The download is 2.5 MB, 0.3–0.4 s from this Mac; the launch drawing takes 2.6 s.
**Actions**:
- As the app starts: when the mark is drawn and the app under it is ready, an update that has come by then is run before the launch layer leaves (`takeAtStart`). Nobody has seen the old version yet. Not when a link opened the app, not on a page over the tabs (a tapped notification's). One that is still on its way waits for the next time.
- While the app starts over, the screen holds the finished mark (`assets/launch-mark.png`, drawn from `scripts/app-icon/launch-mark.svg`), and the new launch layer has it from its first frame instead of drawing it again. So it is one drawing that stays about a second and a half longer, and a return shows the mark for that long instead of the whole drawing.
- `AWAY_MS` is two minutes, `LOOK_EVERY_MS` the same: every return long enough to take one looks for the next.
**Decisions**: not under two minutes, because a start over puts the film back to its beginning and drops the words in Search's box and where its map was; a text answered should not do that. Every form is on a page over the tabs, where nothing is taken. Not at once when the download ends: the drawing would stop halfway and begin again.
**Checks**: `pnpm check`. In simulators of my own, nothing sent to production, on the 1.3.0, 1.1.4 and 1.1.3 native shells:
- started with an update out: the new version runs behind the mark, on all three; filmed on 1.3.0, two frames of 1/60 s without the mark at the start, none on a return;
- a download of six seconds: the app opens as usual, and the next return takes it;
- opened from closed by a link: the community's page stays; no update server: opens as usual;
- an update that cannot start: the app closes once, opens on the version before, never tries that one again, and takes the next good one;
- the true two minutes on 1.1.4 and 1.1.3: back after 90 s, nothing; after 130 s the new version running a second later.
**Published**, the six files of the change alone, each on the newest update of its runtime. These five are the bases of the next OTA:
- 1.3.0 (44, `41f0fa0a`): `ota/f555bbd1-f5b3-4c46-a125-f0a942fc337c`, on `103a334b`.
- 1.2.0 (36, `18e8bc6a`): `ota/1fdd757b-dc92-449f-8da6-91187c0f2fd6`, on `5872a32c`.
- 1.1.4 (33, `8aeb975e`): `ota/ce0d4c5f-77d3-4cdf-a8a5-1f72d50b4021`, on `78195731`.
- 1.1.3 (27, `d4a72525`): `ota/9139c045-513f-4341-9bf0-9fa3aeeaf465`, on `12c81233`.
- 1.1.2 (25, `e762540b`): `ota/658ae49b-4e55-4f8c-a1e7-7e80feed2af1`, on `bbc794d9`.

Phase1652.10 and 1652.11, on main since, are in none of them. Each checkout was the live update's tag and the patch, nothing else differing; fingerprints right, `tsc`, 1,962 / 1,955 / 1,955 / 1,954 / 1,954 tests (the last two with the same `question-frames` failure as in phase1654.3). Afterwards the update server, asked as a phone of each version, named the new update, and its files carry the change.
**Kit**: `~/.config/percho/session-notes/sooner-ota-2027-01-01/`: `pub.sh <version>` with `patch.diff`, one script for all five; the simplest to copy for a small change.
**Issues**: the native launch screen's paper is still the old warm shade and lay bare for 1/20 s between the two marks; the picture now fades over it.
**Known**: a version that crashes as it starts is now met by everyone at their next start, where before it took two. The checks before an OTA matter more than they did.
**Not checked**: a real phone, and how often a phone's network brings 2.5 MB within the drawing.

## 2027-01-01 20:38 UTC — phase1652.11: the search box keeps the keyboard while an address is typed

**Objective**: a fault found on the way, looking at a home's card: "5300 Johns View" typed in Search stopped at "53" and the keyboard went away. On phones since the OTA of phase1653.5.
**Found**: two letters or figures that name no place turn the page of places into a search, and the box (`PlaceField`) from its flat look to the lifted one, with a shadow. React Native draws a view with no shadow without taking its children in; with one it takes them in, so the text box was moved to another parent and lost the keyboard. A name that is a place ("Atlanta") never got there, which is why the walks of phase1653 passed.
**Actions**: `components/search/FilterBar.tsx`: the box is `collapsable={false}`, so its children are its own from the start.
**Checks**: in a simulator, before and after: "53" kept no keyboard, now keeps it; "5300 Johns View" typed through finds the home, its card outlined in garnet.
**Learnings**: a style that adds a shadow, a clip or an opacity to a box round a `TextInput` while it is in use needs `collapsable={false}` on that box.
**Next steps**: on main with phase1652.10, not on phones.

## 2027-01-01 20:35 UTC — phase1652.10: a place's card on Search has its outline in its kind's colour

**Objective**: the owner's 「a」 of `/demos/card-colours-v2`: every card's outline in its kind's colour, thick on the one that is up, and its mark on the map the same.
**Actions**: `apps/mobile`.
- `kindLine` (`theme/tokens.ts`): the kinds' colours as a line. A community's is the map's green, since the tag's reads as black when thin. The map's rings (`TONE`) and the photo's edge read it too.
- `components/search/KindOutline.tsx`: 1.5 pt, 3 on the card that is up. Laid over the card, so nothing in it moves. On the rail under the map (`MapRail`; Send picks' map lays the same one) and on a typed search's cards (`SearchPile`). A school and a name with no tour keep the grey hairline.
- The photo's edge is gone on those cards (`PlaceRow`'s `edge={false}`). It stays where a row has no card round it: the saved places a message sends.
- The mark that is up (`UP` in `lib/search/map-looks.ts`): 3 pt larger, a 4 pt ring of its own colour on a white rim, in place of the black ring. A dot with no tour the same. A home's price that is up is garnet, as its card is.
**Issues**: phase1652.9 drew the results list without outlines and told the owner so. Wrong: I read `PlaceRow` and not `SearchPile`, which draws the card round it. Seen in the simulator, the list done as the rest, the demo put right, the owner told.
**Checks**: typecheck, lint, all packages' tests, unreachable scan. In a simulator: a metro area, a city, a community and a place with no tour up on the map; results for "Atlanta", an address, a school with what is near it; a home's pin. Not seen: Send picks' map (needs an agent signed in) and Android.
**Next steps**: on main, not on phones: an OTA on the owner's word.

## 2027-01-01 19:22 UTC — phase1654.3: OTA of the seamless update, to every version in use, 1.1.2 to 1.3.0

**Objective**: the owner: 「需要对以前所有的版本都进行这个无缝的升级 … 在1.4.0之前，你已经可以把其他的所有版本都可以带上这个 OTA，然后让他们更新到和1.4.0相类似的或者接近的版本」. His word covers the older versions too, which had been left where they were since 2026-12-29.
**Published**, each on the newest update of its runtime. These five are the bases of the next OTA:

| Version | Runtime | Now | On |
|---|---|---|---|
| 1.3.0 (44) | `41f0fa0a` | `ota/103a334b-1a87-46e2-97ef-f31c314f4031` | `dc1263b5` |
| 1.2.0 (36) | `18e8bc6a` | `ota/5872a32c-db0f-4d9c-acdd-908b747540ba` | `8fca07a0` |
| 1.1.4 (33) | `8aeb975e` | `ota/78195731-9b6d-4969-aa07-5a78a81f82d7` | `1096f823` |
| 1.1.3 (27) | `d4a72525` | `ota/12c81233-8f77-4ac7-a0c5-a9fa1b20df31` | `78d28944` |
| 1.1.2 (25) | `e762540b` | `ota/bbc794d9-d140-4c14-8d7b-19da08e9f37d` | `a3a66b5c` |

**What is in it**: 1.3.0 and 1.2.0 get phase1654.1 alone. 1.1.4, 1.1.3 and 1.1.2 get the whole of what 1.2.0 runs, phase1654.1 included: Search by homes for sale, Explore, Facts, Community Picks and all since. They stay without notifications, which is native code they do not carry (`lib/push/device.ts` is a stub there), and 1.1.3 and 1.1.2 without the smaller copy of a video before it is uploaded.
**Decisions**: an older version is 1.2.0's tree on its own `app.json` and native parts, not a port of two weeks of patches: same fingerprint, one code to keep. From now on what 1.2.0 gets can go to all three with `old.sh` and `pub-old.sh`. Left out: 1.2.1 (39), pulled from review, on one phone last opened 2026-12-21.
**Checks**: each published from a checkout whose fingerprint is the store build's; `tsc`; 1,960 / 1,953 / 1,953 / 1,952 / 1,952 tests. One test fails on 1.1.3 and 1.1.2 (`question-frames`: it looks for pictures in that old commit's web folder; all 21 answer 200 on percho.co). The 1.1.4 and 1.1.3 native shells were built from their tags and run in simulators, nothing sent to production: the old code takes the new at the second start, the next one by itself on return, and does not start over again after that. The feed, a community, Search, a city, You, a new Spotlight and signing in open on both; Saved, Messages, a metro area, a home, Agents and Settings on 1.1.3. The true ten minutes on 1.1.3: back after 10 min 40 s, the new version running 1.7 s later. Afterwards the update server, asked as a phone of each version, named the new update, and the file it hands out has the feature and talks to production only.
**Not checked**: a real phone; an agent signed in on 1.1.x; the 1.1.2 native shell (no phone on it now).
**Issues**: the first ten-minute run on 1.1.3 proved nothing: it opened a link, iOS asked "Open in Percho?", and the app was never in front. A test update dated before the shell was built is taken for older than the one inside it and is not fetched. 1.1.4's old code stood on the launch drawing at 9 s in two of three starts; the new code did not in any.
**Known**: this one still comes the old way: a phone fetches it at the next start and runs it at the one after. From then on updates arrive by themselves.
**Kit**: `~/.config/percho/session-notes/seamless-ota-2027-01-01/` (`go.sh` for 44 and 36, `old.sh` and `pub-old.sh` for the others, `rig/` for trying an update in a simulator).

## 2027-01-01 19:22 UTC — phase1652.9: demo of the kind's colour on the card's own outline

**Objective**: the owner, on the card under the Search map: 「这底下的边框不明显，要不要把整个那个大框变成边框变变个颜色呀？你再看看，给我个 demo。」
**Found**: the photo's edge is a community's `#0E4534` at 2.5 pt, beside a black outline; that green reads as black in a thin line. The same place's ring on the map is `colors.pos` (`#1B7A4D`) and reads as green. So a recoloured outline has to take the map's green, or it would look black again.
**Actions**: `/demos/card-colours-v2`, on the owner's own screenshot of the map, at the app's numbers. No app code.
- A: every card's outline in its kind's colour, 3 pt on the card in front, 1.5 on the others. B: only the card in front, the others keep the grey hairline. In both, the photo's edge goes and the chosen mark on the map takes the same colour, larger, in place of black.
- C: a strip of colour down the card's left side. D: the kind as the feed's small filled tag. Outlines as they are.
- The results list has no outline: in A and B its photo keeps the edge, in the map's green.
**Decisions**: I recommend A: it is what was asked for, and each card still shows its kind before it is read.
**Checks**: 15 switch combinations at 440 wide, the page at 390 and 1440: no sideways scroll, no error.
**Next steps**: wait for a letter. Then `PlaceRow.tsx`, `MapRail.tsx`, `map-marks.tsx`; to phones by an OTA on the owner's word.

## 2027-01-01 18:46 UTC — phase1654: the app takes a new version by itself

**Objective**: the owner: 「这个 OTA 感觉你很难让用户去退出两次，然后获得这个更新。有没有什么别的方法」, then 「这个 feature 太重要了 … 一定要做，现在就做 … 无缝的升级，不用用户去干预」.
**Found**: expo-updates looks for an update only when the app is started and runs it at the start after that. An app that is only put away and come back to never looks. In two weeks 33 phones opened the app (simulators left out, the team's counted): 13 of them ran an old version the last time, 12 had been started from closed once at most.
**Actions**: `apps/mobile/lib/updates/`.
- Each return to the app looks for an update, five minutes apart at least, and brings it onto the phone. So closing the app once is enough from now on.
- Come back to after ten minutes, with an update on the phone, the app starts over on it and opens on the tab it was on (the feed on its card, phase1637).
- Not from a page over the tabs (a message, a list of picks, a sign-in, a place's page), not while files go up or a video is fetched to share. Then the next return.
- Never twice for one update: one that cannot start is rolled back by expo-updates, and would start the app over at every return.
- iOS hands the restarted app the link and the notification the process was last opened by, as if just tapped. Both are passed over (`restarted.ts`).
- The Dashboard: a start-over is an `app_open` with `updated: true`, not counted as an open.
**Decisions**: ten minutes, because of 616 returns 112 were after ten and 46 after thirty. No "new version" notice: updates go out several times a day. No waiting for an update at the start (`fallbackToCacheTimeout`): every start would pay for it, and it takes a store build.
**Checks**: `pnpm check`. In a simulator of my own, updates on, against an update server on this Mac, nothing sent to production: taken on the feed, same card; taken on Search, back on Search; not taken on a community's page opened by a link, then taken from the feed without opening the link again; a notification tapped after a restart opens its page, and the next restart does not open it again. Those with a wait of seconds; the true ten minutes once: away 30 s, nothing; away 10 min 30 s, the new version running 1.7 s after the return, then the launch drawing, then the feed.
**Known**: this change itself still comes the old way, once. A new install's first open runs the store build's own code. A person who stays on a page over the tabs each time they leave takes the update when they next leave from a tab, or when the app is next started.
**Next steps**: to every version in use, next entry.

## 2027-01-01 18:35 UTC — phase1653.5: OTA of the filters by homes for sale, to 1.3.0 and 1.2.0

**Objective**: the owner: 「ota」, asked whether to send phase1653 to phones.
**Published**, narrow, on the newest update of each runtime:
- 1.3.0 build 44 (`41f0fa0a`): `ota/dc1263b5-4ee5-4d0e-863c-7f8f46bac6f3`, on `d9f77c91`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/8fca07a0-cc7b-47fa-943b-a14b2a6bd382`, on `1d0d39e5`.
These two are the bases of the next OTA.
**What is in it**: phase1653's 46 files under `apps/mobile` and `packages/shared`, as on main but for what the bases do not have: Android's parts (`androidMap`, `androidLift`, `useBackKey`, `resizeMethod`).
**Checks**: both rehearsed first: fingerprints right, `tsc`, 1,952 and 1,945 tests, production server only, the live server hands out the homes of 889 places. The 1.3.0 bundle was looked at in a muted simulator: the feed, Search (place, filters, map, list) and the communities step of Community Picks as the demo agent; "4+ beds" gave 589 communities in both. Afterwards the update server, asked as a phone of each version, named the new update.
**Issues**: the kits' checks that looked for the sheets phase1653 takes out (`WhereSheet`, `SearchSheet`, `FinderSlots`, `sheet-options`) and for the drive in Filters were rewritten; the next kit should start from this one. A variable named `FP` in a check overwrote the fingerprint the script compares with: names there are shared.
**Kit**: `~/.config/percho/session-notes/filter-homes-ota-2027-01-01/`.

## 2027-01-01 18:23 UTC — phase1652.8: OTA of the photo's edge and the word on every result, to 1.3.0 and 1.2.0

**Objective**: the owner: 「好」, asked whether to send phase1652.6–1652.7 to phones.
**Published**, narrow, on the newest update of each runtime:
- 1.3.0 build 44 (`41f0fa0a`): `ota/d9f77c91-bbba-4c86-8409-d60a37fe4919`, on `3360709a`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/1d0d39e5-492d-4cf8-81e1-d17e9d34bf2f`, on `2a40820b`.
These two are the bases of the next OTA.
**What is in it**: four files under `apps/mobile` (`search.tsx`, `PlaceRow.tsx`, `PlaceTile.tsx`, `lib/place/lines.ts`), the same lines as on main.
**Checks**: both rehearsed first: fingerprints right, `tsc`, 1,940 and 1,933 tests, every "not lost" check but the coloured word this replaces, production server only. Afterwards the update server, asked as a phone of each version, named the new update.
**Kit**: `~/.config/percho/session-notes/kind-edge-ota-2027-01-01/`.

## 2027-01-01 17:58 UTC — phase1653: Search and Community Picks filter the homes for sale

**Objective**: the owner's 「做」 on `/demos/search-live-v2`: every condition is asked of each home active or pending now, and what shows is the communities those homes are in. Search and the agent's Community Picks together.
**Actions**:
- The rule is one pure module, `packages/shared/src/finder-homes.ts`, read by the phone (Search, Community Picks, the feed's order) and by the server (a list of picks is held to it when its filters say `by: "homes"`). Numbers are one home's, exactly; what a community has goes by the looser list of phase1651; a city is in every part of Atlanta that holds a third of its communities.
- `GET /api/mobile/finder/homes`: every home for sale in the communities with a tour, in numbers only (889 communities, about 5,060 homes, 86 KB zipped, 0.5 s warm on this Mac). The phone keeps it (`state/live-homes.ts`) and answers each tap itself.
- Screens: one box for the place (`PlacePage.tsx`), one page for everything else (`FiltersSheet.tsx`), a green tag for each thing set and none when nothing is (`FilterBar.tsx`, `lib/search/filter-tags.ts`). Community Picks draws the same parts (`agent/picks/steps.tsx`). A tile says the prices asked there now and how many of its homes fit.
- Greater Seattle and the other metro areas are no longer choices on the page; they are found by typing.
- Gone: the three buttons and their sheets (`FinderSlots`, `SearchSheet`, `WhereSheet`, `sheet-options`, `use-finder-answer`, `finder-answer`, `cell-width`) and what only they read in `finder.ts`. `/api/mobile/finder` and the old rule stay for phones on older code and for lists of picks already sent.
- The new lines in all five languages.
**Issues**: found in the simulator and mended: a community found by name but outside what is set said "27 of 27 homes fit" (it says what it has for sale: `homesWordsOf`); the keyboard's Search lost the last letter typed (the field's own words are used); "Cualquiera" broke over two lines.
**Learnings**: `state/picks-draft.ts` is read from storage after the Send picks screen has asked whose draft it is, so a list begun signed out is thrown away at the first change after signing in. Only a link reaches that screen signed out; left as it is.
**Known**: a pending home counts on a tile, but the app opens active ones only, and a client's page shows active ones only. Saved and a community's own card still print the median of what sold.
**Next steps**: an OTA on the owner's word; the demo's page stays as the drawing.

## 2027-01-01 17:49 UTC — phase1652.6–1652.7: the kind's colour is the photograph's edge, and every row says its kind

**Objective**: the owner on `/demos/card-colours-v1`: 「颜色放到照片边上 怎么样？ 首页feed里只有tag需要变颜色」 (C for the small card, the feed as it is), then on pictures of it in the app: 「另外两张卡片上都有城市和都会区的这个文字的话，那小区应该也要加上这个文字」.
**Actions**:
- `PlaceRow.tsx`: a 2.5 edge in `kindFill` round the photograph where kinds are mixed; the word for the kind is black again. `Figures` in `PlaceTile.tsx`: the price is bold black, not green. So one card has one colour. Drawn by the cards under the Search map, the results, Messages' saved list and an address's page.
- `search.tsx`: a community's and a home's result say "Community" and "Home", as a city's and a metro area's did (left out since phase1500). Rows under "Communities near …" lead with how far, as before, and have the edge.
- Not touched: the feed (coloured tag, green figures), tiles in Saved, the map (a selected mark keeps its black ring), the row one level up.
**Checks**: `pnpm check`'s parts. Simulator in Chinese, muted: the map's cards, "Atlanta" (city, metro area, community), an address, "Lambert High School" with communities near it.
**Known**: on a 390 wide phone an address's ZIP is cut from its second line, "房子 · In Hillbrooke · Alpharetta, GA…".
**Next steps**: on phones with the next OTA, which waits for his word.

## 2027-01-01 17:28 UTC — phase1652.5: one card, fewer colours (demo)

**Objective**: the owner, with the kinds' colours on his phone and two screenshots of the card under the Search map: 「同一个卡片上的颜色太杂乱了 再设计一下给我demo」. One card had a black name, a blue or purple word for its kind and a green price. The feed's card has the same: a blue tag over four green figures.
**Actions**: `apps/web/public/demos/card-colours-v1/index.html`. The cards stand on his own two screenshots (the lower half, the cards painted out and drawn again at `PlaceRow.tsx`'s and `MapRail.tsx`'s numbers), and beside them the four kinds and the feed's block. Words and places do not move; only colours do. No app code is changed.
- A: the kind alone has a colour; the price and the feed's figures are black and bold.
- B: one colour a card; the price and the figures take the kind's. A home's price is then red, which reads as a price cut.
- C: the words are black and grey; the photograph has an edge in the kind's colour, as an unselected mark on the map has.
- D: the small card as it was before phase1652.3 (kind black, price green); the feed stays as it is now, two colours.
**Recommended**: A. A colour then says one thing, on every screen.
**Checks**: headless Chrome at 390, 440 and 1440, all 20 combinations of the switches, no error, each card 100 high as on the phone.
**Next steps**: his letter, then `PlaceRow.tsx`, `Figures` in `PlaceTile.tsx` and `PlaceBlock.tsx`, and an OTA on his word on phase1652.4's two bases.

## 2027-01-01 17:18 UTC — phase1652.4: OTA of the kinds' colours, to 1.3.0 and 1.2.0

**Objective**: the owner: 「ota」, for phase1652.2–1652.3.
**Published**, narrow, on the newest update of each runtime:
- 1.3.0 build 44 (`41f0fa0a`): `ota/3360709a-ac99-4041-a2ad-d1be188b7305`, on `92067094`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/2a40820b-5369-447a-a127-32fa994d7897`, on `5559dde2`.
These two are the bases of the next OTA.
**What is in it**: the ten files of `8691635b6` and `a59abe338` under `apps/mobile`, the same lines as on main; nothing else of main's.
**Checks**: both rehearsed first: fingerprints right, `tsc`, 1,940 and 1,933 tests, every "not lost" check of the earlier OTAs, production server only. The 1.3.0 bundle opened in a new simulator: a card, Alpharetta's page, Search's map. After it the update server was asked as a phone of each version and named the new update.
**Issue**: that simulator was not muted. `quiet.sh` cannot change an export's bytecode and says so with a failure; my command went on regardless and a film played aloud for some seconds. Look at an export only after `quiet.sh` has passed (`&&`), which means the plain bundle of `expo export:embed` built from the OTA's own checkout.
**Kit**: `~/.config/percho/session-notes/kind-colours-ota-2027-01-01/` (`W44=<worktree> W36=<another> bash go.sh dry|live`).

## 2027-01-01 16:56 UTC — phase1652.2–1652.3: a kind of place has a colour, on its tag, on the map and in the rows

**Objective**: the owner on `/demos/kind-tags-v2`: 「感觉大小不用改变 还是用之前的小的 变颜色就行 宝石色吧」, then 「你再查查 其他地方有没有也需要变颜色的 比如地图」.
**Actions**:
- `kindFill` in `theme/tokens.ts`: Community `#0E4534` (Percho's green), City `#1D4FA0`, Metro area `#6B2F86`, Home `#A3283F`. Everything below reads it; `theme/kind-fill.test.ts` holds the four apart and white words on them above 7:1.
- The card's tag (`PlaceBlock.tsx`) and the tag on the photo of a tile (`PlaceTile.tsx`: Saved, Search's list, Send picks; it was white glass). Sizes and places are as they were.
- The map (`map-marks.tsx`): a city's ring is blue and a metro area's purple; the small dot of one with no film is the same colour, softer. A community's keeps the map's own green. A selected mark keeps its black ring, a picked one its green tick.
- The word for the kind in a row (`PlaceRow.tsx`: the cards under the map, search results, Messages' saved list) and on the row that leads one level up (`UpRow.tsx`).
**Left alone, and why**: count dots on the map count communities, so they are green; a home on the map is a price, which no other kind is, and a red price reads as a price cut; the band with the name on a place's page is the app's green at every level; the website has no such tags.
**Checks**: `pnpm check`'s parts. Simulator, a build of this branch: the four tags on cards and in Saved; on the map Alpharetta, Dawsonville and Gainesville blue, Greater Atlanta purple, Echelon, Deerlake and Ashbury green, Murrayville and Taylorsville as blue dots; both rows one level up. A home's tag was seen in Saved, not in the deck of homes, which has none.
**Seen on the way, not touched**: Cartersville's cover has a number card's words in it ("2 · Smithsonian Affiliates").
**Next steps**: on phones with the next OTA, which waits for his word.

## 2027-01-01 16:34 UTC — phase1651.2: the first run of both jobs, and the demo made from what they keep

**The homes** (16:08 UTC, by the scheduled refresh): 4,378 updated, 672 under contract brought in, 30 not (21 may not show their address, 9 have no photo), 0 failed. Before and after, home by home: 64 blank areas and 54 blank HOA fees filled, no other area or fee changed. The public key sees none of the 672. The five-minute passes since have brought in 2 more by themselves.
**The communities** (16:33 UTC, the weekly job by hand, without `--profiles`): 312 asked, 0 failed, 19,617 rows. Of the 889 with a film: pool 631, playground 470, tennis 413, pickleball 238, fitness 193, gated 171, dog park 157, lake 132, golf 68, 55+ 34. With the new wording 20 lakes come from facts, not 35. The first asking took ten minutes (Codex lets through some 25 runs a minute); later weeks ask only of newer facts.
**The demo**: `/demos/search-live-v2`, data from both, 5,051 homes. 36 communities have only homes under contract, 97 have none. 300 mixes of conditions counted a second way, 0 differ.
**Next steps**: his word on the demo, then the app: Search and Picks filter at the server by `listings` ('active' and 'pending'), `homeTraits` and `search_amenities`; counts say "N for sale · M pending"; baths join the two query schemas.

## 2027-01-01 16:16 UTC — phase1651.1: the looser amenities are the weekly job's work, not one count

**Objective**: the owner: 「要确保这不是一次性的，计算，在每天更新房子的管线里也要确保我们现在做的所有工作都可以持续的被维护」. What is a home's (kind, HOA, area, 55+, under contract) is written by the five-minute refresh. What is a community's had been counted once, for the demo, with 24 corrections made by hand.
**Actions**:
- `lib/fmls-stats/search-amenities.ts`: what Search finds a community by. A quarter of two years' listings name it (half where there are under four), or its own sourced facts say it has one. Ten amenities; the clubhouse and the trails are out (441 of 451 with a clubhouse have a pool; 471 of 889 are near a trail).
- `build-community-facts.ts`, weekly, writes it to `community_home_facts.search_amenities` (migration `20270101170000`). It reads a filmed community's facts with Codex, on the plan, only where they speak of something the listings do not name and are newer than the last ask; what was asked and answered is kept (`community_page_data` kind 'shares'). A failed ask keeps what was known.
- 'adult' (55+) is counted beside the amenities, from the seller's circumstances field. No page prints it.
- `homeTraits` in `home-details.ts`: one level, a pool of its own, new, a garage for three, gated by its own listing. The demo's data is built with it, and the app is to use the same.
**Tried first, nothing written**: 322 of 889 communities had something to ask; 131 of the 474 things asked about are theirs. Against the corrections made by hand: gated, all 6 asked agree and 4 more are right (Twin Lakes, Windward, The Georgian, Fripp Island); pool, 4 of 5, and the other 12 are named by a quarter of their listings already. One fault: ponds that only take stormwater were read as lakes; the wording now says they are not.
**Decisions**: the profile and the page are untouched: a page still names what half its listings name. The weekly rhythm is the figures' own, two years of sales move little in a week.
**Demo**: `/demos/search-live-v2`, same address: a high school can be searched by name (a home's own, so a community two schools serve shows by the right homes); One level, Private pool and 55+ are new; New construction is under "The home has"; Near trails and Clubhouse are gone. "Bedroom on main" and the HOA row stay as they were, his word.

## 2027-01-01 16:13 UTC — phase1652.1: the kind tag's top on the name's top, and six more sets of colours (demo)

**Objective**: the owner on `/demos/kind-tags-v1`: size A is right, but its top edge has to be level with the top edge on the right, 「不然显得有点乱」; a colour for each kind is good; more sets of colours, and they must go with the app's look.
**Actions**: `apps/web/public/demos/kind-tags-v2/index.html` (photographs are v1's). No app code is changed.
**Alignment**: the tag's top is at the top of the name's capitals, 3.8 above the row's top at 390 wide (30 high, 15 pt as in A). A name that gives up size was centred on its line, so its top sank; here it keeps its top and its bottom rises, and the tag never moves. A second way is drawn beside it: 36 high, the city line up by 1.8, both edges level.
**Colours**: 3 is v1's; 4 green, grey, black, white; 5 cool; 6 earth; 7 jewel; 8 green, blue, black, and terracotta for Home; 9 is 8 as outlines. Community is Percho's green in all. White words on every fill are 4.5:1 or more. The nearest two of a set, to red-green colour blind eyes: 3 and 6 come close, 4 and 8 stay furthest apart.
**Recommended**: the first way, 8.
**His sentence 「不告诉我为什么」** may be 「并告诉我为什么」 misheard: the reasons are on the page, folded.
**Checks**: headless Chrome at 1360 and 390, all 84 combinations of the switches; `pnpm check`'s parts.
**Next steps**: his word, then the app: `PlaceBlock.tsx` (tag, name's top) and `PlaceTag` on the tiles.

## 2027-01-01 16:03 UTC — phase1652: a demo of the kind tag, its size and its colour

**Objective**: the owner, 2027-01-01, on the tag at a card's top left (Community, City, Metro area, Home): 「大小合适吗？颜色要不要有区别？… 底下那方还是有点空」, and a few demos.
**Actions**: `apps/web/public/demos/kind-tags-v1/`. A demo only: no app code is changed.
**What is there now**: the tag is 24 high with a 12.3 word, on the name's line; the city stands at the right of the second line, so the left half of that line has been empty since Map left the block (phase1083). A home has no tag in its deck; the tiles of Search and Saved have a small white one.
**Drawn**: size A (30 high, 15 pt, centred over the two lines), B (40, 18 pt), C (28, 14 pt, the city under the tag); colour 1 (one green, as now), 2 (one green in depths, Home outlined), 3 (green, navy, plum, brown, equally dark). The same colours on the tiles.
**Measured**: of 1,031 names, those drawn under 20 pt: 21 now, 33 with A, 67 with B (no back button). C reads "City / Greater Atlanta" on a city's card.
**Recommended**: A3. Colour 3 is an exception to "one colour" (phase492), and the page says so.
**Checks**: headless Chrome at 1360 and 390: no error, nothing wider than the screen.
**Next steps**: his word. If built: "Área metropolitana" is the longest tag (about 165 at A) and has to be seen beside a long name; the tag's shape and its words stay.

## 2027-01-01 15:57 UTC — phase1651: what the new search reads is filled in

**Objective**: the owner on the review of every filter condition: 「数据源遗漏的，你肯定要改要做 … 开始补吧」. The data first; no screen of the app changes.
**Actions**:
- Homes under contract come in. `listings.status` takes a third value, 'pending' (migration `20270101160000`). Every read asks for 'active' and the public policies say the same, so no count on a phone moves. A home already for sale here stays 'active' when it goes under contract, as before; `home_details.status` says what a home is now.
- `home_details.kind` (house, townhome, condo) from `PropertySubType`: the demo guessed it from the style of the house.
- `home_details.activeAdult` from `FMLS_SpecialCircumstances` "Active Adult Community": 165 homes in 26 communities.
- HOA: where the first fee is empty the second is taken. It fills 54 of the 106 homes that said nothing; of the 46 with neighbours to compare, 43 agree with them.
- Square feet: where the total is empty, the finished areas above and below ground together (64 homes).
**Decisions**:
- The two HOA fees are never added. 357 homes give both. Where they are equal (95) the neighbours pay one of them, so it is one fee typed twice; where they differ (153) the neighbours of the same kind pay the second alone in 38 cases, the sum in 14. Adding would be wrong more often than right.
- Homes for sale are filed among themselves and those under contract among all: filed together, 4 homes for sale lost their community, because where a name's homes lie is the middle of its homes.
**Correction**: the review said 126 communities have no school rating. 116 of them have one, in the lower half, which the card says as "Top 64%"; the other 10 are almost all 55+ communities. There is nothing to fill.
**Checks**: `pnpm check` (3,933 web and 1,951 mobile tests). Full pass, dry: 4,378 updated, 672 to bring in, 30 not (21 may not show their address, 9 have no photo), 0 failed.

## 2027-01-01 15:22 UTC — phase1649.1: the three buttons under the box are out of the demo

**Objective**: the owner on phase1649's demo: 「有 filtering，还需要底下那三个单独的 filtering 吗？」
**Decision**: no. Price, Beds & baths and Home type are the first screen of Filters, so each was one tap either way. With nothing set there is the box and Filters alone; what is set shows as green tags under them, and a tap on one opens Filters at its own part. The three small sheets are gone with their buttons. Trulia, Compass and Homes.com have a box and one button too.
**Actions**: `apps/web/public/demos/search-live-v2/index.html`, at the same address. Walked in headless Chrome, Search and Picks.

## 2027-01-01 09:10 UTC — phase1650.1: the five-minute refresh is running

**Actions**: main `54fa18b5a` pulled into the reference worktree, `com.percho.fmls-refresh` loaded again with its new schedule.
**First full pass** (09:04 to 09:08 UTC): 4,340 homes updated, 499 taken down (498 expired, 1 withdrawn), 23 brought in, 25 not (18 may not show their address, 7 have no photo), 0 failed. Most of the four minutes is our own writes, one home at a time, and 1,391 photos measured.
**Changes only**: a pass with nothing of ours in it takes one second. Over a six-hour window, writing nothing: 4,147 rows changed in the feed, 39 of them live homes of ours, 21 s.
**Pending homes, counted**: in our 889 communities FMLS has 4,183 homes active and 851 pending or under contract that may be shown; we hold under 180 of the latter. 40 communities have only such homes. They come in with the filter on homes.

## 2027-01-01 09:03 UTC — phase1650: the homes for sale follow FMLS every five minutes, by their changes

**Objective**: the owner, 2027-01-01: 「你需要实时更新，肯定是 … 如果能做增量的话 … performance 可能会好一些」. The first step of the plan in phase1648: a filter on homes is worth no more than the homes are fresh.
**What it was**: every live home read by itself, 4,834 requests of the feed's 5,000 an hour, eighteen minutes, four times a day; 8 to 11 of them refused each time.
**Actions**:
- `BridgeClient.getPropertiesByKeys`: a hundred whole listings in one request (0.3 s; the rows are the same, character for character, as read alone).
- `refresh-fmls-listings.ts`: a full pass reads by hundreds, and finds new homes by the feed's bulk door. New `--changes`: only the rows FMLS changed since the last pass (`BridgeModificationTimestamp`; this dataset has no `ModificationTimestamp`, which the unused `sync-worker.ts` asks for). `lib/mls/refresh-window.ts` says from when, with ten minutes' overlap, and asks for a full pass every six hours for what the feed drops without a word.
- Where a pass left off is in `mls_sync_state` (a table of 2026-07-04, never used).
- `com.percho.fmls-refresh`: every 300 s with `--changes --apply`. launchd never runs two at once.
- `feed-allowance.ts`: a batch no longer rests for two hours around each refresh; it had to when the refresh used the whole hour.
**Measured**: a full pass, dry: 25 s and some 65 requests. In the whole feed 11 rows changed in 15 minutes, 3,129 in 6 hours, 4,914 in a day. **The dry run at 01:03 PST found 498 of our 4,839 live homes expired**: FMLS ended them at the turn of the year, hours before, and we still showed them.
**Decisions**: a new home that may be a filmed community's is filed among every home for sale, as in a full pass: whose a home is depends on the homes around it. A full pass with a failure is made again in an hour, not in five minutes.
**Not done, and why**: FMLS has 5,198 homes pending or under contract beside 24,112 active (18%); ours are under 4%, because a home already pending is never brought in. Bringing them in makes every "N homes for sale" count them, so that waits for the filter and its words (next step).
**Checks**: typecheck, lint, 3,928 web and 1,951 mobile tests, unreachable files.

## 2027-01-01 08:58 UTC — phase1649: the search box holds the place, one row of pills holds the rest (demo)

**Objective**: the owner on phase1648's demo (2027-01-01): what has a number must be exact and miss nothing; features may be looser, so that no community is lost to them; real time, by changes alone if that can be done; and the row Where / Price / Home type / More, its small arrows and the page for choosing a place are odd and complicated: look at Redfin and Zillow, then design it again.
**What others do** (their own App Store pictures of December 2026; Zillow's 2022 notice of searching five places): the place is always in the search box, nobody has a "Where" button. Realtor.com has Filters, Price, Bed/Bath, Property type in one row with no arrows; Trulia and Compass one Filters button with its number; Homes.com an icon; Redfin's filters are one long page from price down. Zillow's, Redfin's and Realtor.com's own sites turned my browser away, so their live screens were not seen.
**Actions**: `apps/web/public/demos/search-live-v2/` (`index.html`, `data.js`). No app or server code is changed.
**Decisions, in the demo**:
- The box opens one page: seven parts, twelve cities, and typing for every other city, community, school district and metro area. What is chosen is written in the box.
- One row under it: what is set (green, each with its way off) and then Price, Beds & baths, Home type. Each opens a small sheet of its own. Filters opens one long page of everything. Search and Picks have the same.
- Bathrooms are new: every other app has them, and each home for sale carries its number. Price can be typed to the dollar. Drive to work moved from Where to Filters.
- A city tapped inside a part already chosen is that city alone.
- Features at a quarter of the listings, where the app asks half, or a sourced fact: pool 592 to 627 communities, gated 139 to 166, golf 54 to 63, pickleball 104 to 215, near trails 216 to 471. Of the communities between a fifth and a half, our sourced facts name golf for 16 of 17 and a pool for 24 of 37. "Any one home for sale says so" was tried and left out, but for Gated: it adds 73 communities with tennis and 119 with a playground on one listing's word.
**Checks**: headless Chrome at 1100 and 390; 207 mixes of price, bedrooms, bathrooms, home type and size against the homes counted one by one, none differ.
**Next steps**: his word on the screens. The feed by changes alone is begun.

## 2027-01-01 08:41 UTC — phase1648: a demo of Search and Community Picks by the homes for sale now

**Objective**: the owner's review of the filters. First (2026-12-31): Greater Seattle out of Where, a way to choose places that holds as they grow, what is chosen in plain sight, and no community missed that may fit. Then his rule for it (2027-01-01): 「每次做 filtering 的时候，就是对房子在做 filtering，然后 … 显示这些 community」, on homes active or pending now, with the community's price range read from them, one demo of it all, and the same in the agent's Picks.
**Actions**: `apps/web/public/demos/search-live-v1/` (`index.html`, `data.js`). A demo only: no app or server code is changed. The data is 889 communities and 4,837 homes as the 19:17 PST refresh left them, as figures alone: no address, no MLS number.
**What today's rule does, measured on those homes** (`packages/shared/src/finder.ts`: price against the 10th-90th percentile of two years' sales, the rest against the middle sale):
- $800K-$1.2M: 261 shown, 110 of them with nothing for sale that fits, 33 missed that have one. With 3,000 sq ft: 161 shown, 74 with nothing, 59 missed.
- In 249 of the 772 communities with a home for sale, the homes' range runs more than 10% past the range printed on the card. 116 of the 889 have none for sale.
- Gated needs half the listings to say so, so a community with one gated section never gets it: 139 have it, 50 more have a home for sale whose own listing says gated. Pool stands (the owner: half the listings is enough, a club's pool is a pool too); about 17 whose sourced facts name one lack it. Golf is wrong on Butner Estates. "Trails" is FMLS's "Near Trails/Greenway".
- A part of Atlanta is cut by the point, so it splits cities: Northeast holds 23 of Suwanee's 36.
**Decisions, in the demo**:
- A community shows when ONE home for sale or pending meets everything asked of a home; what is asked of a place (where, commute, amenities, schools) is asked of the community. Gated is either.
- The tile says the range of all its homes now and "2 of 8 homes fit".
- Conditions are chips under the box, each with its own way off. Where, Price, Home type and More are four tabs of one sheet.
- Where is one page: a field, seven parts, twelve cities, close to work. Other cities and other metro areas are found by typing.
- A part takes its cities whole: a city is in every part that holds a third of its communities (the City of Atlanta stays by the point).
**Checks**: headless Chrome at 1100 and 390 wide, every flow of both screens; 32 mixes of price, bedrooms and home type against the homes counted one by one, none differ.
**Not measured**: how many pending homes FMLS has that we do not. The refresh brings in new Active ones only, and the feed's hour was kept for it.
**Assumptions**: home type is read from the style in the demo; the real one needs FMLS's PropertySubType stored.
**Next steps**: his word on the demo and on the plan (the feed every few minutes, the filter on homes at the server, then the screens). This replaces two earlier rulings for the range on a card: 2026-12-07 (sold first, asking where none) and 2026-12-21 (the middle of homes sold).

## 2027-01-01 08:34 UTC — phase1647.1: OTA of Community Picks' way back to Messages, to 1.3.0 and 1.2.0

**Actions**: the app halves of phase1646 and phase1647 (21 files, one patch for both), on the owner's 「ota」 to my question naming both changes and both versions.
- 1.3.0 build 44 (`41f0fa0a`): `ota/92067094-b8fc-4b5b-8019-3bd38be466d6`, on `a69cbfe9`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/5559dde2-0e73-491c-8bd3-74016caed441`, on `1a1960b5`.
- **NEXT BASES: these two tags.** Kit: `~/.config/percho/session-notes/picks-back-ota-2027-01-01/` (`mkrun.py`, `go.sh dry|live`, `W44=`, `W36=`). Every earlier "not lost" check is kept but the three that kept phase1646 out.
**Decisions**: `picks/[code].tsx` is main's without Android's map and picture settings, which the bases do not have. `lib/you/note-box.ts` came along: the keyboard hook reads it on the iPhone too now.
**Checks**: fingerprints, `tsc`, 1,938 and 1,931 tests, production server only, at the rehearsal and at publishing. Before it went out both versions' code was walked in simulators against production: opened cold from a link, a note written and saved in one tap with the button over the keyboard, the edge swipe to Messages. On 1.3.0's, Message to the conversation there is; on 1.2.0's, step 1 without the link for anyone, and a send to two app clients, whose page says Active. Asked as a phone asks, Expo's server answers both with these updates.
**Not seen**: a real phone; the 1.2.0 code in 1.2.0's own build (it ran in 1.3.0's).
**Test data**: removed (6 lists, 3 accounts, 2 simulators).
**Next steps**: 1.4.0's last build, on his word. Android: see the note box with the shared keyboard code before its release.

## 2027-01-01 08:21 UTC — phase1647: "Anyone with the link" is out of Send picks

**Objective**: owner, 2026-12-31: 「Anyone with the link 这个 option 是不是有一点儿 confuse？…我们有没有必要去有这么一个 option？」; on my answer (take it out), 「拿掉」.
**Actions, app** (needs the build or an OTA): the row over the clients in step 1 and what hung on it in the draft (`anyone`), `new.tsx`, `DraftRow.tsx`, `several.ts` (`hasLink`: more than one person), `sent-to.ts`. A draft a phone kept of such a link keeps its communities and asks who it is for (`forNobody`, `state/picks-draft.ts`).
**Decisions**: nothing on the server. Links sent so, and the apps that still offer it, work as before (`unnamed`, `ANYONE`, the name asked with the shortlist): that is what a later "link with no names" would use again. None of the 17 lists in production was one.
**Checks**: `pnpm check` (web 3,926, mobile 1,951). In a simulator on a new test agent: step 1; one client to "Share the link"; a second added and the one link for both shared; both taken out again and a later step tapped, which stays on step 1. Every list made has its names. Test data and simulator removed.
**Not seen**: a real phone; the kept draft on a screen (a test holds it).
**Next steps**: his word on an OTA of phase1646's and phase1647's app half, on phase1645.5's two tags.

## 2027-01-01 08:08 UTC — phase1645.5: OTA of the QA pass's fixes, to 1.3.0 and 1.2.0

**Actions**: phase1645's app half (29 files, one patch for both), on the owner's 「ota」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/a69cbfe9-af3f-474e-9426-e42a4609507f`, on `976da77a`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/1a1960b5-69cf-4c45-aafc-b7e1813661ea`, on `83eeb848`.
- **NEXT BASES: these two tags.** Kit: `~/.config/percho/session-notes/qa-fixes-ota-2026-12-31/` (`mkrun.py`, `go.sh dry|live` with `W44=`, `W36=`). Every earlier "not lost" check is kept. Two files were laid on by hand, since main has Android work these versions do not: `picks/[code].tsx` and `TourRequestSheet.tsx`.
- phase1646 is **not** in it: it waits for his word in its own session. The script refuses its files.
**Checks**: fingerprints, `tsc`, 1,933 and 1,926 tests, production server only, at the rehearsal and again at publishing. Asked as a phone asks, Expo's server answers both runtimes with these updates, and the code it hands out has the new lines. The 1.3.0 code was walked in a simulator before it went out: the feed, a list and its shortlist card, connecting, sign-in, the end of a community's homes and of a city, and on from there.
**Found, not changed**: a city opened by a link with the app closed has no next places at its end, only "Keep exploring the feed": the phone has not read its whole pool yet (`wholePool()` is null). It was so before this update.
**Not seen**: a real phone; the 1.2.0 bundle on a screen.
**Next steps**: 1.4.0 (45) in TestFlight stays without these until the last build, which waits for his word.

## 2027-01-01 07:50 UTC — phase1646: Community Picks leads back to Messages

**Objective**: owner, 2026-12-31: test Community Picks with new agent and buyer accounts, sent to two or more people, until it links back to Messages in the app; then, to my question on the six findings: 「开始修」.
**Actions, server** (live with the merge)
- **A shortlist from a client with no account shows as new.** `community_picks.answers_seen_at` (migration `20270101080000`, applied; "now" for every row there was). `unseenOf` is true when the client answered after it; the client's row, the Agent tab's count and a person's own list read it, and opening the client's page moves it on (`seeAnswers`). "Read" on a client with no conversation does the same.
- **A shortlist sent before the account is in the conversation.** `keepShortlist` (`lib/picks/people.ts`) writes it once, at the time it was sent, when a list gets its thread (`connect`, `moveAnswers`, `bringAlong`). One the agent had seen arrives read; one they had not stays unread.
- The claim's answer carries `threadId`.
**Actions, app** (needs the build or an OTA)
- `hooks/use-tab-under.ts`: a page that a link started the app on has Messages under it, or the Agent tab where the list is one's own. Back and the edge swipe had nowhere to go.
- `hooks/use-above-keyboard.ts`: the box written in and its button stand above the keyboard, and Save takes one tap. For the client's note, the name at the foot, the agent's note and the names step. Android had code of its own for the note; both run this one now.
- "Message" on a list opens the conversation there is, or goes back to it where it is the page underneath. It opened an empty new letter.
- `noteSent` is waited for, and marks the link shared when a send reached people in the app only: the result page said "Draft · not sent yet".
- `agent/clients/[id].tsx` marks a client read under the key they have now as well; one who had just joined kept the dot for up to 30 s.
**Decisions**: no thread for somebody without an account: a letter to them has no reader. The dot hangs on the list.
**Checks**: two simulators with this branch's app against this branch's server, on new accounts: one agent, two buyers with accounts, two without. All six, signed in and out; the cold start frame by frame (no flash of another page).
- On production after the merge (`75da9a8e4`), two more people without an account on one link: each shortlist new to the agent, read once the client's page is opened and new for the other still; both signed in, and the claim names the conversation, which holds the shortlist at the time it was sent, read for one and unread for the other.
- A client who joined while the agent's list was on the screen: the dot goes as soon as their page is closed.
**Not seen**: Android (no emulator on this Mac now, and the keyboard code is new there); a real phone; a push.
**Test data**: removed: 17 lists, 7 saved picks, 5 conversations, 6 accounts, 2 simulators. Nothing uploaded.
**Issues**: biome run with `--write` from the repo root takes the root's rules and reformats both apps. Run it inside the app. Undone before anything was committed.
**Also**: phase1645 and phase1644.2 stood in the wrong order below, and main's `devlog-order` test was red for it. Put right.
**Put to him**: "Anyone with the link" on step 1. No list in production uses it (0 of 17), it opens like any other link, and only leaves out the name. I advise taking it out; nothing is changed until he says so.
**Next steps**: his word on the OTA (with phase1645's app half) or the last build, and on "Anyone with the link".

## 2027-01-01 07:25 UTC — phase1645.4: production sends mail again

**Objective**: owner: 「好 修」, to my question on Vercel's sending address and the notifier's restart.
**Actions**: Vercel's `RESEND_FROM_EMAIL` (Production and Preview, one entry) is `notifications@percho.co`, as on the Mac; it was an address on the retired domain since June. The live deployment was redeployed for it (`percho-ehhpkqgon`, the same code, main `204d08afa`).
**Checks**: one shortlist sent on production: no 403 in the log, Resend has the mail from the new address, and `answer_told_at` stays. Sent again with a change a few seconds later it is not told twice, which could not be seen there before. The demo agent's address has no mailbox, so Resend lists that mail as suppressed; of the last 100 mails from this sender 82 went to real addresses and all were delivered. Test list removed.
**Issues**: I had told him the notifier ran old code. It did not, and was not restarted.
**Learnings**: `vercel env run` from a folder with a `.env.local` shows that file's values, not Vercel's, and values of this project come back empty from a clean one: what an address is set to is read from the error Resend gives. What passes on a local server with the Mac's settings can fail on production: replay on both.
**Next steps**: his word on the build.

## 2027-01-01 06:40 UTC — phase1645.1: what the QA pass found, mended and on the server

**Objective**: owner, on the findings below: 「全部修」. Everything in them, each looked at in the code first; then the log and the code to main. No build and no OTA: those wait for his word.
**Actions, server and web** (live with `9304cb86f`)
- **Clients are told apart by their list.** `clientKey` (`lib/messages/rules.ts`): a list a visitor made for themselves is `list:<id>`, every other one goes by the name its agent gave. Letters, threads, `messageWaiting` and the agent's client rows use it, so somebody who writes a client's name on a link is another client (`selfNamed`).
- `lib/picks/people.ts`, `server.ts`: a second account on one browser gets its own row (was a 500); answers from a second device come along at sign-in (`strayOf`, `bringAlong`); a new name leaves no empty client; a blocked client's shortlist is 403 `blocked`; a resend within ten minutes is in the conversation at once and the notifier tells the agent once of what it came to (`justTold`).
- Budget is not spoken of where none was given (`homesAny`, `asksNothing`: page, app, mails, pushes, the notifier). The web page has "Use another account", one email box after sending, and keeps its name sheet open when the answer behind it fails.
- "Choose communities" opens with the best sellers that have homes. `/api/leads` says whose the request is. A city's basic card says its metro area.
- Alpharetta 44 and 45: `fetchCityCommunities` left out the community whose film is an agent's own (Nottingham Gate), which the feed plays. It counts it now.
- "Huntley Hills No,9" is "Huntley Hills No. 9" (migration `20270101061000`, applied). Other plat names with a comma in them stand.
**Actions, app** (needs the build or an OTA): findings 1–4 and every small and read one of the entry below. `feed.tsx` (a place gone on to ends, Cities of a metro area, `unread`, the counter's total), `EndPage.tsx`, `auth.tsx`, `picks/[code].tsx`, `messages/with/[slug].tsx`, `agent/picks/new.tsx`, `agent/picks/[id].tsx`, `several.ts`, `clients.ts`, `pick-verdict.ts`, `AlsoLike.tsx`, `TourRequestSheet.tsx`.
**Found while retesting**
- A list shared alone and then joined by a second client kept its link (the fix), but that person was not among the names on the new link. They get a list under it too (`listsToLeave`).
- **Production cannot send mail.** Vercel's `RESEND_FROM_EMAIL` is from June and on the old domain; Resend answers 403 "domain is not verified" to every one. Messages' mails (to an agent or a client with no phone to push to) and the shortlist's at-once mail have not gone out from there; the shortlist's comes up to half an hour later from the Mac's notifier, whose own address is right. Not touched: his word first.
- (Corrected in phase1645.4: the Mac's notifier needs no restart. Its process only waits; each look is a new `picks:notify --once`, which reads the code as it is.)
**Checks**: typecheck, lint, unreachable, web 3,920 and mobile 1,949 tests. On the branch's server, then on production: 11 server checks, all as they should be but for the resend on production, where the first mail had failed and the mark was rightly put back. In a simulator against the branch's server: each app finding above, but for the two below. The web page in Chrome.
**Not seen**: an answer that fails after the name in the app (seen on the web); a real phone; a push; Android; the other four languages' new lines on a screen.
**By design**: a signed-out person who taps a client's name still joins that client's list (the same person on another device); a typed name never reaches the app of somebody who named themselves, only a tap on their row does.
**Test data**: removed, from both servers: lists, saved picks, four accounts, one lead, two letters, the simulator. Jamie Rivera's list and the demo accounts are as found.
**Next steps**: his word on the mail address (done, phase1645.4) and on the build. Build 45's runtime must never get an update holding `lib/auth.ts` (no Google package in it).

## 2027-01-01 05:48 UTC — phase1644.2: OTA of Google sign-in's return, to 1.3.0 and 1.2.0

**Actions**: phase1644's app half (9 files, one patch for both), on the owner's 「ota」 to my question naming this update and both versions.
- 1.3.0 build 44 (`41f0fa0a`): `ota/976da77a-6dc0-4f09-859f-4f9ff0cabaaf`, on `f276ccf7`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/83eeb848-70f6-432f-b770-07ce8013942f`, on `e9c6d022`.
- **NEXT BASES: these two tags.** Kit: `~/.config/percho/session-notes/google-back-ota-2026-12-31/` (`mkrun.py` makes the script from the newest one, `go.sh dry|live` runs both versions at once, each in a worktree of its own: `W44=`, `W36=`). Every earlier "not lost" check is kept but "no Google", which now asks for the button, the package and the url scheme, and that the sign-in server takes Google.
**Checks**: fingerprints, `tsc`, 1,926 and 1,919 tests, production server only, at the rehearsal and again at publishing. Asked as a phone asks, Expo's server answers both runtimes with these updates, and the code it hands out has "Continue with Google" in it. The 1.3.0 code was walked in a simulator before it went out (phase1644).
**Not seen**: a sign-in with Google carried through; a real phone; the 1.2.0 bundle on a screen.
**Next steps**: he tries Google with his own account. 1.4.0 (45) in TestFlight stays without it until the last build.

## 2027-01-01 05:38 UTC — phase1645: a QA pass on main before 1.4.0's last build (nothing changed)

**Objective**: owner: 「现在准备发布新的版本 打包之前你去好好测试 尤其是新家的features」. I read 「新家」 as 「新加」, the features added this week, and told him so. Findings only.
**Tested**: main `501cf8502` (phase1643.2), its bundle in a simulator build of 1.4.0 (45), whose native settings were the same. Phase1644 (Google sign-in) landed during the pass and is **not** in it.
**Actions**:
- `pnpm check` green (mobile 1,942 tests, web 3,909); the render worker's 317 python tests; the public pages once each.
- Two simulators of my own (muted, deleted since), one a buyer and one the demo agent, and a browser as a second client: first opening, the feed's order, homes, onward swipes, search, place pages, Chinese, Picks sent to two names on one link, answered in the app with no account and on the web, an account signed in over a phone-only list (it joined: Messages and Saved), a tour request with no account (reached the demo agent in a second), the agent's conversations and results, Search.
- Two readers of the week's code, one for the app and one for the server. What they found is below only where I saw it happen, or is marked as read.
- Test data removed: two accounts, two links with the four lists under them, two saved picks, one lead. Jamie Rivera's list and the demo accounts are as found. Mails of the test went to the demo agent's address.

**Seen, in the app (each needs the build, or an update after it)**
1. Community → Homes → the end page → swipe on into the next community → back: an empty screen with the tab bar. `EndPage.tsx` moves the page to `-width` and nothing moves it back.
2. A city gone on to has no end: Milton → Alpharetta, and after its 45th community came Big Canoe, Twin Lakes, Lake Arrowhead. Once `wentOn` holds a city `pool` is the whole pool (`feed.tsx`), `appendPage` takes from it, and `placeDeck` for "city" does not ask for the city.
3. "Cities" on Greater Seattle's card opens Greater Atlanta: the button only turns the page (`feed.tsx`).
4. On Sign in iOS offers "Use Strong Password?": the field keeps its new-password type when the form switches.

**Seen, on the live server (no build needed)**
5. **The serious one.** An account whose name is the same as a client's ("Lily Qa") was told a message waits, opened the letter written to the real Lily, and the real Lily's list was filed under the stranger for the agent: `openWaitingFor`, `messageWaiting` and `clientGroups` go by name. `apps/mobile/lib/agent/clients.ts` `threadOf` does too, so a part of it is in the build. Leaving lists a visitor made for themselves (`self_made`) out of the match closes it.
6. One phone, a second account, the same "anyone" link: 500 on the name and on every like. The unique index `community_picks_from_browser_idx` is on (link, browser).
7. A blocked client's shortlist still lands in the agent's conversation, unread; their message gets 403.
8. Send picks' "Choose communities" opens in id order (Butner Estates first): `previewPicks` keeps the catalogue's.

**Seen, small**: "N homes for sale in your budget" with no budget given; a city card with no film says its county where the others say the metro area; the homes counter goes 1/12 → 10/16; Alpharetta "44 with a video tour" and "44 of 45"; the agent's list page does not refresh while open; "Huntley Hills No,9"; "Polo Golf & Country Club" shrinks to tiny type in You may also like; "An agent will reach out" where the agent is known; two email boxes one over the other after a shortlist on the web.

**Read, not reproduced**
- App: "That's all 0 homes" when homes fail to load (`feed.tsx` `endPage`); a heart taken off in Saved comes back when the list is opened again (`state/pick-verdict.ts`); no connection reads "This agent is not on Percho." (`messages/with/[slug].tsx`); an answer given before the name can be lost when its own call fails (`picks/[code].tsx` `said`); Send picks with its only client taken out becomes "anyone with the link" (`agent/picks/new.tsx`); a second client added can end a link already copied (`lib/agent/several.ts` `listsToDrop`).
- Server and web: answers on a second device go after sign-in (`who.ts` `standingOf` takes the held list first); the web page shows the last person's email with no way to change account (`KeepList.tsx`); a new name given while signed in leaves an empty client (`people.ts`); a signed-out person can join a list an account holds (`claimName` → `join`); every resend of a shortlist mails and pushes the agent at once, limited by IP only (`answer/route.ts`).

**Not seen**: phase1644; a real phone; Apple's and Google's sign-in to the end; a push; WeChat; Android; the camera and an upload; Compare and New Spotlight.
**Put to him**: do not build yet; mend 1, 2, 3 and 5 first, 6–8 on the server with them.
**Next steps**: his word.

## 2027-01-01 05:26 UTC — phase1644: Google sign-in is back in the app

**Objective**: the owner: 「登录页的Google选项怎么没了？加回来」. It went in phase1614.6 on his 「我们现在只 target Apple，不需要支持 Google」 and left phones with phase1614.10's OTA. His newer word stands. The website's `/login` never lost its button.
**Actions**: what phase1614.6 took out of `apps/mobile` is as it was: the package (16.2.0), its plugin with the url scheme, `GoogleButton`, the G, `signInWithGoogle`, and the button in both places it stood: under Apple on the sign-in page, and in the sheet that asks a signed-out buyer to sign in before a message goes. A failure files why, as Apple's does since phase1614 (`canceled`, `google <code>`, `server <code>`). The rest of phase1614.6 is untouched.
**Left out**: "Keep this list" after a shortlist (phase1643) has Apple and "Use email", as it was drawn; "Use email" opens the sign-in page, which has Google.
**Checks**: `pnpm check` (web 3,909 tests). The OTA rehearsed on both phone versions, not published: on `ota/f276ccf7…` (1.3.0, `41f0fa0a`) and `ota/e9c6d022…` (1.2.0, `18e8bc6a`), 1,926 and 1,919 tests, production server only. Those builds never lost the native package, so an update is enough. The 1.3.0 code in a simulator of my own (muted, since deleted): "Continue with Google" on Create account and on Sign in, Google's own page ("to continue to Percho"), Cancel with no error; the same from a message to an agent, which was not sent.
**Not seen**: a sign-in carried through to the end (it takes a person's Google account); a real phone; Android.
**Known**:
- TestFlight's 1.4.0 (45) was built without the package: no update can give it Google. Main's iOS fingerprint is now `aa7a6504…`; the last build before 「提交」, which was coming anyway, will have it. **Never send an update that holds `lib/auth.ts` to 45's runtime (`7bf95f1c…`)**: the import alone would break it.
- The 1.4.0 draft's notes for the reviewer say Google sign-in is gone: change them when that build is attached.
**Next steps**: his word for the OTA. Kit: `~/.config/percho/session-notes/google-back-ota-2026-12-31/`, `W44=<worktree> W36=<worktree> bash go.sh live`; its script turns the "no Google" check of the earlier ones round, so model the next OTA on this one.

## 2027-01-01 04:38 UTC — phase1643.2: OTA of a list that stays with its client, to 1.3.0 and 1.2.0

**Actions**: phase1643.1's app half (18 files, one patch for both), on the owner's 「ota」 to my question naming this update and both versions.
- 1.3.0 build 44 (`41f0fa0a`): `ota/f276ccf7-1be2-4d2e-8038-d6e6f2d8f84a`, on `88eb3b83`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/e9c6d022-56d4-4db2-9484-dd1a43ac186a`, on `4ca21db8`.
- **NEXT BASES: these two tags.** Kit: `~/.config/percho/session-notes/picks-list-stays-ota-2026-12-31/` (`mkpatch.sh` lays a commit's app half on each base file by file, `resolve.py` its conflicts, `mkrun.py` makes the script from the newest one, `go.sh dry|live` runs both versions at once, each in a worktree of its own: `W44=`, `W36=`). Every earlier "not lost" check is kept.
- Left out, as they are Android's: the keyboard, `resizeMethod` and map lines around the changed ones in the list's page, `auth.tsx` and `Inbox.tsx`. Nothing else differs from main in the files sent.
**Checks**: fingerprints, `tsc`, 1,926 and 1,919 tests, production server only, at the rehearsal and again at publishing. Expo's server answers both runtimes with these updates. The 1.3.0 code was walked in a simulator against the live server before it went out: who it is, two likes, the shortlist, both tabs with no account, an account made there, the same tabs after, a second list answered as somebody else.
**Not seen**: a real phone; the 1.2.0 bundle on a screen; Apple's sign-in; WeChat; Android (this update is for iPhones).

## 2027-01-01 04:25 UTC — phase1643.1: a list stays with its client: on the phone without an account, and in an account made on the web page or in the app

**Owner**: 「可以」 to the drawing, and 「应该也允许在网页里完成注册 这杨就可以save了 之后可以用来做登陆 我们能在网页里做吗？」. While it was being built, from his own phone in WeChat: 「需要两个吗 直接说打开app行不 然后如果没有app就自动转到app store？」; of the letter, 「这个措辞你再改改 我感觉agent不会一个一个都留言 不要overcommit」; and, first to open a list made for one client, 「我打开这个网页链接这个页面我也没法认证自己是不是…？」.

**The web page** (`/p/<code>`, live with this merge)
- After "Send my shortlist": an account by email and password, or a sign-in for somebody who has one, and the list is in it (`KeepList.tsx`, `/api/mobile/picks/claim`). The same email and password sign in to the app. "Not now" is remembered a list at a time; a browser signed in already gets one button. Email only: Apple's web sign-in answers 400 until a Services ID is set up at Apple, and the app has no Google (phase1614).
- One button, "Open in the Percho app" (`openOrStore` in `AppDoor.tsx`): the app, or the App Store where it is not on the phone; the same after the shortlist and on an agent's own code page. `getLine`, `getFree` and `haveApp` are gone from the words.
- "Are you Lily?" under the letter until they say so or answer; then "You're answering as Lily. Not you?" there too, not only at the foot. Nothing asked before, when nobody had answered on the list. The server now names a list's client before it is taken (`standingAt`).

**The server**: what was liked on a list goes to the account's Saved when the list joins it, and a heart on the web page after that moves Saved with it (`saveLikes`, `keepHeart`). `GET /api/mobile/picks` says which pictures are liked.

**The letter** (`letterNote`): "I picked these with you in mind. Watch the tours when you have a few minutes, tap ♥ on the ones you like, and we can talk about which to see in person." It claims no line under each place and promises no visits. Lists already sent keep what was written; the old line keeps its translations for them.

**The app** (on main, not on phones): `state/phone-picks.ts` keeps the lists a phone opened with no account. Messages has the agent's row, Saved what was liked, each with "On this phone only · Sign in"; after the shortlist, Apple, email or "Not now"; signing in anywhere takes every one of them to the account. "Are you Lily?" as on the web. A conversation whose only list is its last message writes the title once.

**Safari, tried in the simulator (iOS 26)**: `percho://` under a tap with no app says "the address is invalid"; not under a tap it says nothing. With the app it asks "Open in Percho?", and the page is without focus while it does. So the page asks for the app from a message (`MessageChannel`), and goes to the store 0.8 s later only if it still has the focus. A timer of 50 ms still counts as the tap.

**Checked**: both type checks, lint, 3,907 + 1,942 tests, the unreachable scan. The web page walked in Chrome at 390 and 1280: new account, old account, email taken, wrong password, Chinese, "Not now", a second list on the same browser, yes / someone else / an answer without saying, WeChat's browser name. The app in a simulator: a list kept signed out, an account made from it with the name filled in, both likes and the city in Saved, a second list, then the account made on the web signed in from You and both had joined. Safari's button with the app and without.
**Not seen**: the App Store itself opening (a simulator has none: its link gives the same "address is invalid" alone); WeChat on a phone; Apple's sign-in.
**Know**: saved cities live on the phone, not on the server, so a city liked on the web is in Saved only once the app has read the list. A password made on the web is offered by iOS in the app only with a `webcredentials` link, which needs a store build.
**Next steps**: his word for the OTA to 1.3.0 and 1.2.0; whether he wants Apple on the web.

## 2027-01-01 03:46 UTC — phase1643: drawn: what a Community Picks list leaves in the app for a client with no account

**Owner**, after sending a real list: 「刚才分享给我wang 她打开app后看到了这个picks在app里的显示 看完后app啥也没留下？我们难道不应该用她的名字注册一个账号？」, and 「好」 to my three points being drawn.
**Cause, read from that list**: the phone was signed out. A like, a maybe, a note and "Send my shortlist" all reached the server under the list's name; the app keeps nothing without an account (Messages "No messages yet", Saved "Sign in"), and after "Sent to …" nothing is offered. And an account made later from You or Saved does not get the list: `claimPick` runs only from `app/picks/[code].tsx`.
**Drawn** (`/demos/picks-stay-v1`, not built): (1) signed out, the phone keeps the agent's row with the list in Messages and the liked places in Saved, both saying "On this phone only"; (2) after the shortlist goes, "Keep this list and hear back from Grace", Apple or email, and a skip; (3) signing in anywhere claims every list this phone opened.
**Decided**: no account behind their back with a name alone: nothing to sign in with again, and two people of one name run together. It loosens "a save needs an account" (2026-09-04) for an agent's list only.
**To mind when built** (from the session that made phase1636): `state/last-pick.ts` keeps one code, not all; a phone handed on ("Not you?") has a row a person, and only the last one's may go to the account; the agent who made the link is left out of a claim; the index is on `(from_id, browser)`.
**Next steps**: his word on the drawing, then the build and an OTA.

## 2027-01-01 03:26 UTC — phase1636.4: OTA of Community Picks by person on one shared list, to 1.3.0 and 1.2.0

**Actions**: phases 1636.1 and 1636.2's app half (50 files, one patch for both), on the owner's 「ota！」 to my question naming this update and both versions.
- 1.3.0 build 44 (`41f0fa0a`): `ota/88eb3b83-d705-425b-8c51-119ff6e2255f`, on `9973054b`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/4ca21db8-8375-414c-917f-8964e556564c`, on `bff355f6`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/picks-by-person-ota-2026-12-31/run.sh`, takes `W=<worktree>`; every earlier "not lost" check is kept. It installs after the patch, not before, because the patch adds `qrcode` to `package.json`; the lock may gain lines and lose no version. `mkrun.py` makes a new kit's script from the newest one.
**Checks**: fingerprints, `tsc`, 1,919 and 1,912 tests, production server only, at the rehearsal and again at publishing. Expo's server answers both runtimes with these updates. The 1.3.0 bundle was seen in a simulator before it went out, as the client and as the agent.
**Not seen**: a real phone; the 1.2.0 bundle on a screen; WeChat's way out to the app; a real push; Android (this update is for iPhones).
**Next steps**: a try between two real phones, an agent's and a client's. A group chat is for later, on his word.

## 2027-01-01 03:00 UTC — phase1636.3: an agent who opens their own link in the app is not one of its people

**Found** while looking at phase1636.2 in a simulator: the agent, signed in, opened their own "Anyone with the link" and stood on it as a client, "Grace Walk · Opened". The link made them a list of their own, as it does for a buyer.
**Cause**: phase1636 moved the claim into `lib/picks/people.ts` and the check for the agent went from the whole claim to its last step (`connect`), after the list was made. The comment still said "not for the agent who made it".
**Built**: `claimPick` reads the account's own agent beside the link and leaves its maker out; another agent looking for a home is a buyer like any other. `claim.test.ts`.
**Checked**: against the live database with the people made for the walk: the agent adds nobody, a buyer is added. No real agent's list had one (0 rows), and no real link for several has been sent yet.
**The OTA of phase1636.1–.2**, rehearsed and not published: 50 files, laid on `ota/9973054b…` (1.3.0) and `ota/bff355f6…` (1.2.0); both fingerprints right, `tsc`, 1,919 and 1,912 tests, production server only; the 1.3.0 bundle seen in a simulator (muted) as the client and as the agent. `app.json` is the base's; `package.json` gains `qrcode` alone, which is JavaScript. Kit: `~/.config/percho/session-notes/picks-by-person-ota-2026-12-31/`, `W=<worktree> bash go.sh live`; `relay.sh` lays the patch on newer bases and `mkrun.py` takes the newest kit's checks over.
**Next steps**: his word on the OTA.

## 2027-01-01 02:59 UTC — phase1614.10: OTA of the app side of his answers to the QA list, to 1.3.0 and 1.2.0

**Actions**: phases 1614.2, .3, .4, .6 and .8 (28 files, one patch for both), on the owner's 「ota」 to 「要不要我把 B 和 C 用 OTA 发到 1.3.0 和 1.2.0 的手机上？」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/9973054b-f65b-4889-afcd-4ae6fc00e857`, on `cccc37cf`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/bff355f6-ce01-4f82-8b17-d916cece4cff`, on `f2c30fad`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/qa-answers-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both; `files.txt` is the 28 files. Every earlier "not lost" check is kept but two that he has overturned: the sign-in gate before a tour request (now it must be gone) and the words "Continue with Google".
**What phones have now**: a tour request with no account, to the buyer's own agent; a Spotlight anywhere in the country; the × on the agent's form; Apple or email alone; a page that breaks says so and the fault is filed; Search drops a drive to Atlanta with a place outside it; the Chinese home sizes stand apart.
**"C" needed nothing**: phase1585's line over a basic card's button was taken out on the server the day it was decided (`/api/mobile/basic` sends no `subtitles`), so phones had lost it already. I had told him it was still to come.
**Mended to the bases**: Android's parts left out (`useBackKey` in `TourRequestSheet.tsx` and `agent/join.tsx`, `MenuSheet` and the keyboard's blur in `app/_layout.tsx`). Google's native package and its plugin stay in these two runtimes, unused: without them the fingerprint is another and no phone would take the update.
**Checks**: both rehearsals (fingerprint, `tsc`, 1,892 and 1,885 tests, production server only). The 1.3.0 update in a simulator of my own (muted, production data, since deleted): the sign-in page; "Request a tour" on 12004 Aukerman Way signed out (opened, not sent); 60 min to Buckhead, then Dallas–Fort Worth; Bridgemill's page in Chinese; as the demo agent, the form and its ×, and New Spotlight with three photos that have no place: "Phillips Creek Ranch", "Frisco, TX" put the pin there (not submitted, no draft). After it went out Expo's server answers both runtimes with these groups.
**Not seen**: a real phone; the 1.2.0 bundle on a screen; "Try again" in this bundle (seen in phase1614's).
**On main and not on phones now**: Community Picks by person (phase1636.1 and .2, the other session's; its own OTA on his word). Otherwise only what an iPhone does not show: Android's work and pages split into parts.

## 2027-01-01 02:52 UTC — phase1636.2: one link is one shared list: everybody on it sees who liked what and who wrote what

**Owner**, of phase1636.1 before it reached phones: 「如果是同一份链接有多个人点，不要 override，可以去累计。比如说，点赞就可以有一个、两个、三个，然后 notes 也可以去累计」; then 「如果不是刻意的去发给两个人，就还是用同一个 link，然后所有人都可以在同一个 link 上看到其他人的这个输入 … 就先按这样作为一个默认的形态 … 看到谁谁谁点赞，谁谁谁点赞，以及谁谁谁说了什么话」. To the session beside this one, which passed it on word for word: 「发送的时候只有一个链接 … 他们之间也能看到互相的操作，它是一个累积的过程，所以不用在这层分开 … 后期我们可以再加一个 Group Chat 的这种功能，但现在先不用加」.
**What it is now**: each person still has a row of their own in `community_picks`; nothing changed in the database. Everybody under one link (`rootOf`) is shown to each other. This takes back phase1636.1's "what one picks, the others never see", on a single client's link that somebody else opened too.
**Server** (live with this push): `everyoneOn(link)` in `lib/picks/people.ts`, one query, read beside the page's first ones; `page.others`; `GET /api/picks/<code>/others` for a page come back to (60 a minute). No list's id goes out. `claimName`: what was done under a name somebody gave stays that one's when the same phone is handed on; only what was done before any name goes along.
**Web page**: under each place "♥ 3 Mei, Tom, Nina" and the notes by name; a line under the letter says everybody with the link sees it; a link for anyone keeps the first answer and then asks the name, once, with "Not now". Who gave no name is counted, and "Someone" in a note. Five languages.
**App** (not on phones): the same on the client's screen (`components/picks/Everybody.tsx`) and on the agent's, where it replaces the grid: totals, the people in a row, each place with who said what. `PeopleGrid.tsx` is gone. Sending to several: one button for those in the app, one link for all the others.
**Decided**: a choice "One list together / A list each" was built on the send step and taken out again on his second word. To keep two apart the agent sends twice; lists made without a link stay apart as they were. First names as written, no "and 2 others": the same in every language.
**Checked**: `pnpm check` (mobile 1,935, web 3,903). Against the branch's server and the live database, with people made for it: the web page in English and Chinese (a link for anyone, one for two names, a client's own link opened by a second person, a phone handed on); in a simulator of my own (muted) the client's screen signed in and signed out, answers, the name after the first, "Send my shortlist", a page come back to after another person's answer; the agent's send step, one link shared, and the result. Two lists sent apart do not see each other.
**Not checked**: a real phone; Android; a real push.
**Known**: (1) notes are seen by everybody with the link, so one link posted to clients who do not know each other shows them each other's picks; the page and the send step both say so. (2) On app versions before the OTA, somebody signed out sends no id, so on a link for anyone each tap is another unnamed person; nothing is lost, the count is too high.
**Learned**: Metro keeps the value of `EXPO_PUBLIC_API_BASE` in its cache: a bundle built for a local server can come out pointing at production, with no error. Build with `--reset-cache` and look for the address in the bundle. And run biome from `apps/web`, not the root: the root's settings write tabs.
**Next steps**: the patch in `picks-by-person-ota-2026-12-31` is rebuilt on `ota/cccc37cf…` (1.3.0) and `ota/f2c30fad…` (1.2.0), or whatever is newest then, rehearsed, and published on his word.

## 2027-01-01 02:38 UTC — phase1642.1: OTA of where a swipe goes on, homes for sale first and the north first, to 1.3.0 and 1.2.0

**Actions**: phases 1639, 1641 and 1642 (31 files, one patch for both), on the owner's 「ota」 to my question naming these three.
- 1.3.0 build 44 (`41f0fa0a`): `ota/cccc37cf-382b-46dd-ac2f-c7c24667a3c4`, on `b5b9b949`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/f2c30fad-a79f-4ed9-83ee-a2dad1f97871`, on `59854201`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/swipe-north-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both; `files.txt` is the 31 files. Every earlier "not lost" check is kept.
**The script, mended in rehearsal**:
- It installs each base's own packages first. main has no Google sign-in package since phase1614, so a worktree installed from main gives another fingerprint (`d34e66db…` for `41f0fa0a…`); the two bases' lockfiles differ as well.
- The server is asked as the app asks (`stage=4&videosOnly=1&words=0&listings=0`): with no stage the answer holds cities and no communities. 889 communities, 773 with homes for sale, 884 with sales.
- "The old end is still said" had caught a comment that quotes the owner; comments are passed over.
**Checks**: both rehearsals (fingerprint, `tsc`, 1,888 and 1,881 tests, production server only). The 1.3.0 update in a simulator of my own (muted, production data, since deleted): the first nine cards as phase1642 says; Chamblee's four → "That's all 4 communities in Chamblee" → Brookhaven → Ashford Park; Kingswood's two homes → Tuxedo Park; Denver from Search → Greater Atlanta → Marietta. After it went out Expo's server answers both runtimes with these groups.
**Not seen**: a real phone; the 1.2.0 bundle on a screen.
**Known**: a `percho://place?…` link opened while that page is already up changes the page under its old place, and it can say "That's all 12 communities" of a city nobody swiped through. Only a test does this: everything in the app pushes a new page, and shared links go elsewhere.
**On main and not on 1.3.0 phones** (every line that differs traced to its commit, for his question 「给我看现在所有的在 mainline 没有在 1.3.0 上 available 的全部 OTA」):
- phase1636.1, Community Picks by person: **do not publish `picks-by-person-ota-2026-12-31`**. The session that built it says he has since changed the form there (one link, one shared list by default); phase1636.2 replaces part of it and will have a patch of its own on the two new tags.
- phase1614, in TestFlight's 1.4.0 (45): a tour request with no account and to the buyer's own agent, Spotlight anywhere, the × on the agent's form, no Google button, pages that fail say so, Search's drive and the Chinese home sizes. JavaScript but for the Google package's removal; not rehearsed as an OTA.
- phase1585: a card with no film no longer writes the photograph's words.
- Nothing an iPhone shows: Android's work, pages split into `CommunityBody` / `CityBody`, 1.4.0's number.
**Next steps**: his word on each of those.

## 2027-01-01 01:38 UTC — phase1636.1: the app's half of Community Picks by person: several clients by commas, a grid of who picked what, the client's own screen, who joined, an agent's code

**Objective**: the app's side of phase1636 (`/demos/picks-who-opened-v2`, 「按照你说的这个计划来做」), and 「发送的时候应该要提示，用逗号分开每个人，然后我们自动识别每个人的名字，然后自动创建多个 clients … 每个人可以自己打开之后，去 claim 自己的名字，然后开始对接上」.
**1 · who it is for** (`components/agent/picks/steps.tsx`, `lib/agent/several.ts`): a comma (any script's), a semicolon or a line ends a name and makes it a client; ten at most. Clients in the app ("Gets it in the app") stand over those by link. A typed name that may be a client already there is asked about ("Is Qing your client Qing Chen?"). "Anyone with the link" is the other way on.
**2 · sending** (`StepSend.tsx`, `app/agent/picks/new.tsx`): one client is as it was. Several: one button for everybody in the app, one link for all the others together ("Each taps their own name"), or a link each; a name opens that person's letter. All lists and the link are made in one request. Ends on the link's page.
**3 · what came back** (`lib/agent/people.ts`, `PeopleGrid.tsx`): a column a person, then their notes; a name opens that person's page. The same grid stands on a client's list that others opened too. A list a send in Community Picks; a client's row says "Sent a shortlist".
**4 · the client's screen of a list** (`app/picks/[code].tsx`, `WhoSheet.tsx`): "Who's looking?" with the names, "You're answering as Tom. Not you?", Maybe and "Send my shortlist" on every list, "A message for Rosa · Open" for what was written before they had an account. Signed out, a phone has a list of its own by its install id.
**5 · the conversation**: the shortlist is a bubble of its own; the agent sees "Noor Ali joined from Rosa's link. Not Rosa?" and the account's name under the client's; "Not opened yet" under what waits; "Notifications are off · Turn on" on both sides.
**6 · an agent's own code** (＋ on the Agent tab, `app/agent/code.tsx`; `app/messages/with/[slug].tsx` opens it). Drawn in plain boxes from `qrcode`'s core: nothing native, so an OTA carries it.
**Found on the walk, mended**: (1) a page read signed out stayed the earlier person's after somebody else signed in over it, while answers went to the account's own list: it is read again. (2) the agent's link, left open under another page, took that page's place when the person signed in: it connects only when it is on the screen. (3) after "Not Lily", "Noor Ali joined from Noor's link". (4) "3 places" had no Chinese.
**Checked**: `pnpm check` (mobile 1,936, web 3,899). Walked on a simulator of my own (muted) against the branch's server and the live database, with an agent and three buyers made for it and taken out again: four names by comma, one in the app and two by link; "anyone"; one client in the app, one by link; three people answering one list; signed out, claimed a name, sent; signed in over it; a message written before the account, read after it; the code read back by a QR reader; the conversation in Chinese. No mail or push went out.
**Not checked**: a real push to a phone; WeChat on a phone; Android.
**Known**: whoever opens or answers on a single client's link first holds her list until "Not you?" or "Not Lily?" is tapped. Keys faster than a person types can lose a letter as a comma is taken out of the field.
**The OTA** is rehearsed on both runtimes and not published; it waits for his word. Narrow, on `ota/b5b9b949…` (1.3.0) and `ota/59854201…` (1.2.0): `~/.config/percho/session-notes/picks-by-person-ota-2026-12-31/go.sh dry|live`, `W=<worktree>`. 50 files, one patch for both; fingerprints `41f0fa0a` and `18e8bc6a`, 1,877 and 1,870 tests. Three files were mended by hand, as the phones have none of Android's parts nor phase1614's last list. 1.2.0's JavaScript was walked on the simulator against production: names by comma, the grid, the code, "Who's looking?", the page after signing in, the conversation. If another OTA goes first, the bases in `go.sh` move.
**Learned**: `pnpm install` inside `apps/mobile` reads that folder's `.npmrc` (`node-linker=hoisted`) and changes the fingerprint of every base; install from the root with `npm_config_node_linker=isolated`. `quiet.sh` mutes a JavaScript bundle, not an exported `.hbc`: one played on a simulator for about a minute before it was closed.
**Next steps**: his word, then `go.sh live`.

## 2027-01-01 01:31 UTC — phase1642: the feed starts in the north of Atlanta, then mixes in the most sold from everywhere

**Owner**, of phase1641's order: 「你这个纯粹按销量啊，也有一点不太考虑周全。因为现在我们主要是在推亚特兰大北部，从这些 agent … 刚开始的时候，可以从这些北部的城市和 community 开始，然后再混杂着这些销量比较高的」.
**Built** (`apps/mobile/lib/feed/north.ts`, the app only):
- Thirteen cities are "north": Alpharetta, Canton, Cumming, Duluth, Dunwoody, Johns Creek, Marietta, Milton, Peachtree Corners, Roswell, Sandy Springs, Suwanee, Woodstock. 363 filmed communities, 287 with homes for sale.
- The first twelve communities and the first three cities are of these; then one from anywhere else and one northern in turn. Each side keeps its order: near, and most sold.
- It lasts until the first heart or the first search. An answer to a question does not end it: most people answer the fourth card, and it would have been over there. With a budget said, it is the northern places in that budget.
- What is asked for and homes for sale still stand above it. The count goes by what the buyer has been dealt, so a new page does not start the twelve again.
- A phone outside Georgia is taken to stand in Alpharetta, not downtown. The walk through Greater Atlanta's cities (after Denver, say) starts with three northern ones too.
**What it deals now** (live data): a phone elsewhere: Bridgemill, Chastain Park, Vickery, a question, Greater Atlanta, Indian Hills, Rivermont, Windward, Marietta, Waterside; Big Canoe, Druid Hills and Legacy Park come in from the 22nd card. In Suwanee: Windward, Chastain Park, Rivermont. In Atlanta: Chastain Park, Bridgemill, Windward; Kirkwood is the 22nd.
**Decisions**: the cities are a list by hand, not Search's "North Atlanta" (`regions.ts`), which goes by highway: it leaves out Suwanee and Duluth (I-85), Woodstock and Canton (I-575). Lawrenceville, where the office sold 21 homes, is left out; adding a city is one line.
**Checks**: four checks green; nine new tests; the first nine cards in a simulator of my own (muted, production data, since deleted); the four budgets on live data. Not seen: a real phone.
**Next steps**: goes to phones with phase1639 and phase1641, on his word.

## 2027-01-01 01:22 UTC — phase1641: the communities come near and much sold first, as the cities do; they came by their row ids

**Owner**, told that everyone new opens on Butner Estates "because its id sorts first": 「你不能完全就是 random 呀，你得根据销量或者是它的 popularity 去来做一定的这跟 city 一样去去放在稍微放在前面点地方啊」.
**Cause**: a buyer who has shown nothing gives every community the same score, and equal scores kept the pool's order, which is the database's ids. phase1637 had mended that for the cities only. The same order stood behind a city's own deck, Search before anything is asked, and what follows a place.
**Built** (the app only; the count, `homeFacts.sales`, homes sold in two years, was on the phone already, for 884 of 889):
- `standing` counts for a community as for a city: up to 10 for near, up to 8 for homes sold (`communityHeat`, a square root against 300).
- The phone's pool is most sold first (`mostSold` in `for-sale.ts`, applied in `pool-dto.ts`), so everything that keeps the pool's order among equals has it. A metro area's cities go by `heat` (`citiesOf` in `whats-next.ts`).
- The opening hands: three dozen at a time, and laid far apart within each (`HAND`). Before, the spread ran over all 889 and dealt the dearest and the cheapest first.
- A phone outside Greater Atlanta, or nobody knows where, is taken to stand in the middle of it.
**What it deals now** (live data, a new phone): Kirkwood (234 sold), Chastain Park (120), Belvedere Park (80), a question, Greater Atlanta, Ashford Park (177), Twin Lakes (288), Brookstone I (203), Atlanta, Indian Hills. In Suwanee it opens on Twin Lakes. Milton's deck: Crooked Creek, The Manor, White Columns. Alpharetta's: Windward.
**Not counted**: what buyers watch and save. In thirty days nine phones had saved anything, and what they had been shown was the first ids over and over; counted now it would only keep those in front.
**Checks**: four checks green; four new tests; the first six cards seen in a simulator of my own (muted, production data, since deleted). Not seen: a real phone.
**Next steps**: goes to phones with phase1639, on his word.

## 2027-01-01 01:11 UTC — phase1639: a place opened by itself leads on; a deck's end says what was finished and where to go next; homes for sale come first; the feed opens on a community and keeps to Greater Atlanta

**Owner**: 「按照你的这个方案和建议来做啊，并且还有另外一个 … 如果有些用户他只想看有房子正在销售的小区，那我们应该有一个 filtering，对吧？或者说 … 那我们干脆先去把这些有 active listing 的小区和城市 … 放到最起码比其他没有的的这个优先级要高」. The plan is phase1638's entry and `/demos/swipe-goes-on-v2`; the advice was to open on a community with Greater Atlanta fifth.
**Built** (the app only, no server change):
- **The end of a deck** (`lib/place/whats-next.ts`, `components/feed/EndPage.tsx`): "That's all 11 communities in Milton", then three places to go, the first large; a swipe goes into it, and the deck after it mixes cities and communities. It slides in as the next card does. The homes deck's Next no longer greys out on the last home: it leads here. Never a home, and never "for now".
- **A place opened by itself** (`lib/place/onward.ts`, `open-card.ts`) goes on into its city, or what is around it. Outside Greater Atlanta, Seattle included, it goes to Greater Atlanta. The line over the film says where; for a place at home once only (`ownNextDone`), for one elsewhere always.
- **The feed** (`generate-feed.ts`): the first card is a community, Greater Atlanta the fifth (`OPENING_SLOT`); no other metro area and none of its cities unless a place is chosen in Search (`ownGround`).
- **Homes for sale first** (`lib/feed/for-sale.ts`), communities and cities: unseen, then what was asked for, then those with homes for sale, then the score. Also a city's deck, Search's finder, "You may also like" and what follows a place. A place typed in Search stands with the first.
- A city's card says the metro area it is in ("Milton, Greater Atlanta"), not its county.
- The new lines in the five languages.
**Figures** (live, 2026-12-31): 773 of 889 filmed communities have homes for sale (4,833 homes), 61 of 89 filmed cities. In a new buyer's feed the first community without one is card 858.
**Decisions**: no filter; it would take away 116 of 889, and the order does that work already. Homes for sale stand above taste, so a like never lifts a community without one over one with one. The first community a new buyer sees is Butner Estates, by its id and nothing else; "near and most for sale" was tried and opened worse (a wooden park sign), so it is left for him to name one.
**Checks**: four checks green. The rule run over all 981 live places and Denver: at least three cards follow each, no home among them, no Seattle card. In a simulator of my own (muted, production data, since deleted): a fresh install's first six cards; Milton to its end and on to Alpharetta; Denver to Greater Atlanta; Kingswood's two homes, by swipe and by Next, to Tuxedo Park; a community opened alone twice, the line shown once; the last two in Chinese too. Not seen: a real phone; Korean, Spanish and Vietnamese on a screen.
**Left alone**: the row of communities on a city's own page keeps the server's order. In Chinese the homes deck still says "4 beds · 4 baths" in English; it did before this.
**Next steps**: on phones only on his word. Bases and script are in phase1637.1's entry; that script's "WORK NOT MEANT FOR PHONES" line names `onward` and `for-sale.ts` and has to come out.

## 2027-01-01 01:07 UTC — phase1637.1: OTA of the feed's order, its cards' answers, Saved's large pictures and the American spellings, to 1.3.0 and 1.2.0

**Owner**: no new build and no new version until every change in progress is done, 「但是，一点三点零和一点二点零是可以发 OTA 的，这个不影响」. phase1635 had his own 「对，你可以 OTA」 after its table of before and after.
**Actions**: four phases (32 files, one patch for both) laid on phase1614.9's updates:
- phase1637, the feed opens on the card it was left on; cities near and much sold first;
- phase1635, the answers add up; house or townhome first;
- phase1624, Saved's large pictures;
- phase1617.2, American spelling. Its line on `CommunityBody.tsx` is on `app/community/[slug].tsx` here, where the phones have it.
- 1.3.0 build 44 (`41f0fa0a`): `ota/b5b9b949-eeb0-4824-a77f-4f3d20f5f5ac`, on `6e491bb8`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/59854201-b3e9-4c33-b466-609260131d47`, on `6afe8e7c`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/feed-order-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both. Every earlier "not lost" check is kept.
**Not in it**: everything marked "With the next version of the app" (phase1614's app side), phase1636's app side (not built yet), phase1639 (not merged). The removal of Download video (phase1627) asks for no update. TestFlight's 1.4.0 (45) is another runtime and got nothing.
**Checks**: both rehearsals (fingerprint, `tsc`, 1,849 and 1,842 tests, production server only, the server sends `heat` and `x-percho-near`). The 1.3.0 update in a simulator (production data, muted): left on Ashborough Village, closed, opened on it; with three Atlanta places saved the next metro area dealt was Greater Atlanta; the 11th card asked "A house or a townhome?"; Saved large and small; Google's button and CC still there. Not seen: 1.2.0 on a screen, a real phone.
**Issues**: Saved shows nothing signed out, so the demo client (`demo.client@percho.co`) was signed in; three saves put in the simulator went up to its account with the sign-in and were taken out again (its own three are there). What it saw in the feed stays in its Recent.
**Known**: a phone near Seattle with no heart yet opens on Greater Seattle, as phase1637 has it. phase1639 takes that back, on the owner's word of today.
**Left alone**: "neighbourhood" is still in two strings the spelling pass missed, on main too: the review page's noun (`lib/reviews/reviews.ts`) and the note under a city's crime figure (`lang-words/places.ts` and where it is made).

## 2027-01-01 00:51 UTC — phase1636: a Community Picks list a person, connected by opening it; the server and the web page (the app's screens follow)

**Objective**: the owner opened an agent's list in WeChat and had no way into the app, no "Send my shortlist", and nothing of it in his conversation with the agent. Two drawings (phase1629, phase1631, `/demos/picks-who-opened-v2`), then 「按照你说的这个计划来做」, and for several people: 「用逗号分开每个人，然后我们自动识别每个人的名字 … 自动创建多个 clients … 每个人可以去自己打开之后，可以去自己去 claim 自己的名字」.
**The rule** (`lib/picks/who.ts`, pure; reads and writes in `people.ts`): each person is a `community_picks` row of their own. A person is their account, or the browser they came with (`percho-picks` cookie, `?me=` when a link is handed from one browser to another). One client's link is theirs who answers first, or whose account opens it first; anybody after is asked "Are you Lily?" and has a list of their own, seen by nobody else. A link for several asks each to tap their name (a name already answered under is asked once more); a link for anyone asks a name only when the shortlist is sent. No names are compared with accounts.
**Connected by opening**: signed in, `claim` puts the list in the conversation and the account is the client's. What the agent wrote before that waits until the client opens it (`open: true`), for the link may have reached somebody else; "Not Lily?" (`part`) undoes it. The buyer's Messages row is the newest of a message and a list.
**Every list** has Maybe and "Send my shortlist"; it lands in the conversation as a message, and the agent is told at once by push.
**The page**: a sheet first on an iPhone (in WeChat: Open in the Percho app, then a guide to ··· → Open in Safari when nothing opened; in Safari: Get the app, free), "Continue on the web" remembered a list at a time, "Get the app" in the header after it, and once more when the shortlist is sent.
**An agent's own link**: `/messages/with/<slug>` and its API. Opened in the app it connects the account with nothing sent; `agent_threads.joined_at`. At a computer it is a code to scan. Nobody is given one until the app's screen for it ships.
**Create** takes `clients` (0–10) and `link`; `link.id` adds people to a link made before. An app from before is served as it was: one list a client, its own on one link.
**Issues**: (1) in a browser walk a second person on Lily's link, with no cookie yet, was drawn Lily's answers: no id read as "an app from before". Their first visit now has an id that is nobody's (`FIRST_VISIT`). (2) `dc32e70d7` put the columns' types on main before the code that reads them, and three production deployments failed; phase1637 mended it (`50533f2c8`). A migration's types go to main with a typecheck of their own.
**Checked**: `pnpm check`; 32 calls through the API and a browser walk (WeChat and Safari on an iPhone, a computer, five languages) on a production build against the live database, with three throwaway accounts and nothing to mail or push with.
**Not known**: whether WeChat lets `x-safari-https:` through (the guide stands behind it); a page cannot tell whether the app is installed.
**Next steps**: the app: several clients by commas, the send screen and results by person, the client's own screen of a list, the waiting message, the agent's code.

## 2027-01-01 00:46 UTC — phase1638: the end of a place says what was finished and where to go next; outside Greater Atlanta the first swipe leads to it (`/demos/swipe-goes-on-v2`); nothing is merged into the app

**Owner**, on the first drawing (phase1633): 「永远不要说 "That's all of them for now" … 你应该说清楚 … 然后你给他一个 option，keep exploring … 看他看完什么，没看什么，根据这个来决定给他推荐下一个的区域」; 「他们对这层级的概念是没有的 … 基本上就是 city 和 community」; on Greater Denver: 「他要滑的话，就让他尽快导到亚特兰大这个区域 … 西雅图 … 没有必要去把它特殊对待 … 用户搜的话可以搜，但是没有必要觉得它已经是一个成熟的地方了」.
**The design**, from a prototype walked in a simulator of my own (muted, production data; branch `phase1632/swipe-goes-on-app`, on this Mac only):
- **The end** names what was finished and its count ("That's all 11 communities in Milton", "16 homes for sale in Windward", "12 places you found"), then three places to go: a large picture, which the next swipe enters, and two rows. A city is offered while it has three communities not yet seen; nearest first, weighed by price (what was liked, else the city just finished) and by a like there, with the reason in words. After homes: communities near by with homes for sale. Nothing left near by: Greater Atlanta.
- **Mixed**: Greater Atlanta goes on as a city, two of its communities, the next city. Never a home.
- **Outside Greater Atlanta** a metro area, and a city with next to nothing in it, goes on to Greater Atlanta's card at the first swipe, and its hint says so. A search that finds one place counts as a place opened by itself: that is how Denver is reached.
- **The feed** deals no other metro area and no city of one, unless a place is chosen in Search. On phones today a new buyer's 5th card is Greater Seattle and the 9th Bothell. Under phase1637's order (on main, not yet on phones) a new phone near Seattle opens on Greater Seattle, then Bellevue, Kirkland, Mercer Island: measured here on the live pool without `heat`. This rule would take that back.
**Checked** on the 980 live places and Denver's card: at least 3 cards after each, no home, no Seattle; none of Seattle in the feed's first 200.
**The first card**: he first asked for Greater Atlanta to open the feed, then took it back (「还是按照原来的顺序吧 … 没必要第一个强默认就强制让他看到一个大区域」). The order as it is does open on it for a new phone (`CITY_FILM_MIX` starts with the geo slot, and a metro area takes that before its first city), before phase1637 and after it, except near Seattle. Put to him with a recommendation: open on a community, Greater Atlanta fifth. Not built.
**Left for the build**: the prototype moved onto phase1637, the end page as a card of the stack, the hint once only, the five languages, the last home's Next arrow, the feed's own end, four tests in `generate-feed.test.ts` that expect two metro areas to be dealt.
**Next steps**: his word on the page.

## 2027-01-01 00:42 UTC — phase1637: the feed opens on the card it was left on, and its cities come near and much sold first

**Owner**, asking what order the feed deals in and where it starts after the app was closed; told that cities came by the alphabet for someone new, and that a closed app starts a new deck: 「按照你建议的」 to both changes, and 「要考虑一定的热度」.
**1 · where it was left.** `state/feed-session.ts` keeps `frontId`, the place in front in the feed itself (not on a place's own page or a list; none while a question is in front). The first deck of a run is dealt with `openOn` (`lib/feed/generate-feed.ts`): that card takes the deck's first place, the rest is dealt as ever. Passed over when the pool no longer holds it. A deck dealt again later in the run (a scope chosen) does not go back to it. Kept on the phone, like what was seen; "Reset preferences" clears it.
**2 · the cities.** To the score each city now brings up to 10 for being near and 8 for how much is sold there (`standing`).
- *Sold*: `heat`, 0–1, on a filmed city's unit from `/api/mobile/feed` (`lib/feed/city-heat.ts`): two years of sales (`city_home_facts`, already read by the route) against Atlanta's, square root. Greater Seattle has no counted sales: its people × 0.021, the middle ratio of 39 Georgia cities.
- *Near*: full within 10 miles, nothing past 100, from the places with a heart; from the phone only while there are none. The phone is placed by its network: `middleware.ts` puts `x-percho-near` on the feed's answer, a tenth of a degree, out of Vercel's `x-vercel-ip-*`. Nobody is asked for a location, nothing is stored on the server, no request is added. The app keeps it with the pool for the next cold open.
- *A metro area* is dealt just before the first of its cities, no longer all of them before any city.
**Tried and changed**: near from the phone whatever was liked: someone in Atlanta who liked Bellevue went on being dealt Atlanta. Heat as a logarithm: Riverdale (692 sold) came before Alpharetta (3,398).
**What it deals now**, on the live pool, someone new: in Atlanta Greater Atlanta, Atlanta, Marietta, Decatur, Smyrna (Greater Seattle was the fifth card); in Suwanee Atlanta, Cumming, Lawrenceville, Alpharetta; in Bellevue Greater Seattle, Seattle, Bellevue; far from both, or unknown, the most sold: Atlanta, then Seattle.
**Checked**: `pnpm check`. On a preview, the header is each request's own on a CDN hit (a probe's clock moved on every HIT), and 89 cities carry `heat`. In a simulator (iPhone 17, production, muted): left on Ashborough Village, closed, opened again on it, nothing seen came back.
**Left alone**: the communities' order. For someone new they are spread by city and price, and the first is the first by id, not the most sold.
**Issue, not this phase's**: production had not built since `dc32e70d7` (phase1636's columns; three deployments in error): `agent_threads` rows had `joined_at` in their type and not in the query. `THREAD_COLUMNS` in `lib/messages/server.ts` asks for it now, the same line as on phase1636's own branch.
**Next steps**: JavaScript and the server; phones get it by an OTA, on his word. Until then the server's two additions are read by nobody.

## 2027-01-01 00:30 UTC — phase1635: the answers to the feed's trade-off cards add up; a buyer is asked house or townhome first; words on the cards that were not so

**Owner**, after a review of the cards a buyer meets: 「那你为什么要删掉 Kitty 的这张？可以先问房型。答案可以累加，就是你喜欢的东西越多，那当然这个可以累加了。改掉上面不准的字儿」 ("Kitty" is the phone's hearing of Gated). The deck deals eight: why (4th card), budget (6th, buyers), then a trade-off every 4th card from the 11th.
**Gated stays.** The review had proposed taking it out, as 423 of the filmed places are on neither side and Search has the filter. Not enough: 139 places are gated and 335 have low fees, a real split, and now that answers add up a place on neither side simply gets nothing.
**Actions**:
- **Answers add up** (`recommend.ts`): the part was 8 wide and one answer filled it, so a place that met one of five stood level with one that met all five. Now 24, six answers at 4 each (`ANSWER_SPAN` 6): together under price (27) and under place (26). The score's worst-to-best span is 199, so a missed condition (200) still decides first.
- **The kind of home** is asked first of the trade-offs (`turn: 1`), schools second (`turn: 2`), the rest by what each would change, as before. For someone buying it is a condition, as the budget is (`condition`); for anyone else an answer like the others. A place with both houses and townhomes counts for both; until now "House" passed it over.
- **Words**: "A bigger home" said 3,000 sq ft and went by the drive (13 minutes or more); it goes by the homes sold there now (`homeSqft`), and the drive it costs is the figure under it. "Lakeside trails" had no lake in its rule: "Trails and parks". The club is "Golf or a country club", the yard "On a calm street", the highway "8 minutes or less". "Buying a home": "Neighborhoods in your budget" (the feed deals no homes).
- **Other languages** (`QuestionFace.tsx`): an answer's two lines went to the translator as one string and came back in English; each is put over by itself now. "Around $250/mo" has its own pattern.
**Measured** on the live 889 places, the next 12 after six answers, over all 128 ways to answer, of 6 met: renting 2.85 → 4.96 (best possible 5.01); buying at $500–750K 2.90 → 4.27 (4.66); under $500K 2.46 → 3.89 (4.11). Of a buyer's 12, the right kind of home: 6.9 and 7.5 → 12. Likes still lead: after three likes and six answers the distance from the liked price is 0.12 → 0.13, places in the liked cities 2.4 → 2.1 of 12. One deal takes about 20 ms (18.8 before).
**The price of it**: one single answer after likes moves the feed a little less than it did (established places 10.0 → 8.4 of 12).
**Checked**: types, lint, all tests, unreachable files. In a simulator of my own (muted, production data): a buyer at $500–750K, cards 4, 6, 11, 15, 19, 23, 27, 31 in the order above; the same as a renter in Chinese.
**Known, left alone**: 88 condo-only communities are on neither side of the home-kind card. You's Safety and Potential do not move the feed. Few people reach the 11th card (5 of 14 phones).
**Next steps**: JavaScript only, so an OTA carries it, on his word; he was told he would see before and after first.

## 2027-01-01 00:30 UTC — phase1634: a shared film is sharp from its first frame; the subtitles on a Community Picks page are the app's size

**Owner**, on a Community Picks page and a shared link: 「这个字幕感觉稍微有一点大」; 「视频上来就有一点模糊 然后 download 之后才清楚一点 … preload 或者是 cache … 一开始就能用高清的来播放」.
**Cause**: `attachHls` gave the film to the browser's own HLS player wherever there is one: Safari, and Chrome since its version 142. That player starts on a low rung and climbs, and cannot be told otherwise. Our "start on the top rung" was written for hls.js, which no longer ran. At 30 Mbps the live pages showed 240x350 for 4-5 s and 1080 after 9-12 s; an iPhone started at 480. Until then the poster stood there, 438x640 drawn 1,170 px wide, soft as well.
**Actions**:
- `app/_components/attach-hls.ts`, `hd` only (the two pages; the site's small frames are as they were): hls.js first, top rung first. It runs on an iPhone from iOS 17.1, in a chat app's in-app browser too. An older iPhone keeps its own player.
- `fetchAhead`: a cover that rests half in view for 0.3 s has its tour's first frame and first piece (4 s, about 1.5 MB) fetched. The cover is watched, not the card: a card is taller than the screen and is never half in view.
- The poster is the film's own first frame at 1080x1576 (`openingFrame`), so nothing changes or sharpens when it starts.
- A slow line: one second into the first piece, if the rest takes over 3 s more, the film is opened anew at a rung the line carries. hls.js breaks when its rung is changed by hand before anything has played (tried).
- hls.js stops for good after about 30 s without a line, where the browser's player waits: it is started again every 3 s. Not when there was an answer, such as a 404.
- Subtitles: 4% of the film's width, was 4.7. It is the app's share, 15 pt on a card of 371: about 15 px on a phone, 21 in a window on a computer (was 25).
**Checked** on a production build, and frame by frame:
- Chrome at 30 Mbps: picks 1080 at 30-46 ms after the tap; a shared link 1080 as its first frame, 1.4 s after the page is asked for.
- 10 Mbps: picks 1080 at once, 480 for the second four seconds, then 1080. 3 Mbps: picks 1080 at once when fetched ahead, then lower; a shared link starts at 240.
- iPhone simulator, in an in-app browser: a shared link plays by itself, muted, at 1080; picks plays with sound from the tap; full screen still has its subtitles. Not seen in WeChat itself.
- 42 s offline in mid-film: goes on within 4 s of the line's return.
**Costs**: on a line of about 3 Mbps or less a shared link starts about a second later than before. AirPlay is not offered on an iPhone in these two pages (hls.js turns it off). Each cover looked at costs the reader 1.5-2 MB.
**Next steps**: none for the app, the two pages are the website's. Owner, after this and phase1627: 「可以 OTA 然后等下一次一起 build 新的 release version 等我其他的 change ready 了」. The removal of Download video is on main and holds on every installed version from the server, so it asks for no update either.

## 2027-01-01 00:15 UTC — phase1633: a place opened by itself goes on to the next one, drawn from a working prototype (`/demos/swipe-goes-on-v1`); nothing is merged into the app

**Owner**, after a test with a user: from a city they tapped Greater Atlanta, swiped on, and were told there was nothing more; 「有没有别的更 user friendly 的方案？… 怎么把这个层级的概念能更丝滑的表现出来」. His rule: a metro area, a city and a community can be in the feed; homes are found only from a community.
**Cause**: `openPlace([], …)` opens a deck of one card, so the first swipe is "That's all of them for now". Eight taps do it: the three `UpRow`s (home → community, community → city, city → metro area; on phones since phase1612's OTA), "Living in" and "About …" on a home, a photograph in a city page's Communities row, a community in a message, "Explore this neighborhood" on a Picks page. The deck looks like the feed and lights the Feed tab.
**The design**: a swipe always has a next card, what is inside the place first, then what is beside it.
- Metro area → its cities, nearest the centre first. City → its communities, then the nearest cities. Community → its city's others nearest first, then the nearest elsewhere. Never a home.
- The first card says what follows, in the app's one hint ("Swipe for its cities" / "its communities" / "cities nearby" / "communities nearby"); once a level, then never again.
- A city's card is named over its metro area, not its county, as its page is since phase1612 (「都会区换掉县名」). Each card then names the level above it.
- The real end gets "Keep exploring" (the feed) over Back.
**Why "beside" too**: of 89 filmed cities 27 have no filmed community (all 13 of Greater Seattle) and 24 have one to three.
**Left alone**: the feed's order; decks the buyer asked for (search results, Saved, Cities / Communities / Homes) still end.
**Actions**: the prototype is the local branch `phase1632/swipe-goes-on-app` (the number was taken by another session meanwhile) and `~/.config/percho/session-notes/swipe-goes-on-2026-12-31/app.patch`: `lib/place/onward.ts`, and a few lines in `open-card.ts`, `place-deck.ts`, `place-block.ts`, `feed.tsx`, `SwipeHint.tsx`, `ExhaustedCard.tsx`, `CitySections.tsx`. No server change: the phone's pool holds all 889 communities and 140 cities.
**Checked**: in a simulator (iPhone 17, production data, muted, updates off): the owner's walk on today's main and on the prototype; Windward → Alpharetta → its communities; a home → Windward → its neighbours; Bellevue → Greater Seattle → all 13 → the end → the feed. The rule run on the live pool for all 980 places: at least 13 cards after each, no home among them. The prototype's types pass.
**Not done in the prototype**: the hint comes up every time (no "once a level" yet); no rows for the new lines in the four languages; no tests; a city whose communities have photographs only goes on to the cities nearby, not to those.
**Next steps**: his 「做」, or 「做，县名留着」. JavaScript only, so an OTA carries it, on his word.

## 2027-01-01 00:03 UTC — phase1632: a community's and a city's full page are for admins for now; anyone else gets the shared film

**Objective**: owner: the full page is useful but he has not decided how to use it, 「要不要有什么方法让他们先不要被 public access」; then 「可以这么搞」 to what follows.
**Actions**:
- `lib/auth/admins-only.ts`: `/c/<slug>` and `/city/<slug>` ask `requireAdmin` first, in the page and in its metadata; anyone else is sent (307) to `/watch/c/<slug>` or `/watch/city/<slug>`. Nothing of the page is read or sent before that. To open them again, take the two calls out of each page.
- `sitemap.ts` lists the site's own pages alone; the 889 communities and 89 cities are out.
- `/watch` on an Android phone: "See the full page" is gone for a community and a city (`watchCta` has no `href` there), and the closing page says "The Percho app is on iPhone". A home's film keeps its button, as `/v/…` stays open. A metro area's film had an App Store button on Android, which was no use there; it has none now.
- Buyers page, "Is there an Android app?": "every tour plays on this site" was no longer so; it is the tours on that page and any tour someone shares.
**Unchanged**: an iPhone with the app still opens `/c` and `/city` links in the app; shared links; Community Picks; the links in the console.
**Checked**: every film on show had its page before this (889 communities, 89 cities, by the database and the sitemap; 13 opened). Signed out: 307 for a community, one without a film, a city and a name that is none (404 after). Past the gate with the answer stubbed on this machine: both pages whole. **Not seen**: an admin really signed in.
**Know**: this hides the pages, not what they say. `/api/mobile/community/<slug>` answers without an account, as the app needs.

## 2027-01-01 00:00 UTC — phase1631: a Community Picks list by who receives it, second drawing (`/demos/picks-who-opened-v2`); nothing is built

**Owner**, on phase1629's drawing: (1) someone already in the app should be sent the list from Messages and their phone should ring; someone with the app who is not connected yet gets the web page, which should stop them with "open the app" and connect them there; someone without the app is asked to get it, can skip, and finds it again later, at the upper right for one. (2) "Is that you?" is 「有一点 tricky … 可以暂时 work」: look at how other systems know a person and connect two people. (3) "Anyone with the link" is right; a list sent to several people keeps each one's answers apart, 「不能混在一起，不能 override」.

**How others connect** (read today): WhatsApp by phone number; OneHome by email, which must be the one the agent typed; a Telegram or Slack link by being opened. Zillow's My Agent is the nearest to us: the agent's invitation link, and the tie is kept on the buyer's account. Its two help pages refused to be read, so what is said of Zillow is from search results' summaries only.
**Decision proposed**: the link is the invitation. Opened in the app, signed in, it connects that account with the agent; no names compared, no question. What the agent calls a client stays the agent's own label, with the account's name under it. Replaces phase1629's part 1. Number and email cannot be the key here: no account has a number, 11 of 17 have no name, 2 of the 3 Apple accounts hide their address.
**The cost of it**: a link passed on before the client opens it connects the wrong person. So what the agent wrote earlier waits behind "A message for Lily · Open", the agent sees who joined with "Not Lily?" to part them, and each later account is a new client with answers of its own.
**One prompt for two cases**: a web page cannot tell whether the app is on the phone. Both get the same three ways (open, get, continue on the web); WeChat puts Open first, Safari puts Get first.
**Found**: sending into the app exists already (a client's conversation, ＋, Communities) once the two are connected; what is missing is the connecting, and a list of who can be reached. Only 5 of 17 accounts have a phone registered for notifications; the others get an email. Whether they said no or were never asked is not known. Nothing in the app says notifications are off, so the drawing adds that line to the conversation.
**Also drawn**: an agent's own code to scan at a first meeting; one list sent to several people, a column each.
**Checks**: the page at 1240 and 390 wide, no failed request, nothing wider than the screen.
**Not known**: whether WeChat lets `x-safari-https:` through; the page points at ··· → Open in Safari where it does not.
**Next steps**: his word. Needs a table for answers by person (nothing dropped) and an app update; the web prompt can go first.

## 2026-12-31 23:55 UTC — phase1630: the subtitles on a Community Picks page stay where they are; the marked download files are deleted

**Owner**: 「我在看视频的时候滑动网页 它这个字幕上下一直在跳动 … 这个字幕要往下移 但是不要移了以后不要再往上跳了」; and of the finished files with Percho's mark, 「先删掉这些带水印的不用的下载文件」.
**Cause**: phase1627 let the line give way to a player's buttons. Outside an iPhone they come up at every move of the pointer, so a scroll sent the line from 44 px up to 76 and back three seconds later.
**Actions**: `app/p/[code]/Film.tsx`: 44 px over the foot, always; the listening and the glide are gone. The film's tallest height is in `svh`, not `dvh`: on a short phone it grew as the address bar went away, and the line with it.
**Checked**: the line's place read at every frame while the page scrolls, the mouse moves and the film is paused, at 940 and 375 px wide: before, 76 to 44 and all between; after, 44 alone.
**Decision**: on a computer the line can lie over the row of buttons (play, time) for the three seconds they are up. It does not cover the progress bar, and clicks go through it.
**Deleted**: 1,497 files, 57.9 GB, all of `ai-videos/share-cuts/`, and their `share_cuts` rows. All were the pipeline's own (`share-cuts/<film>[/<agent>].mp4`), none a person's upload. The 49 `failed` rows stay. If downloads come back, `run-share-cuts` makes them again.

## 2026-12-31 23:44 UTC — phase1627.1: how a tour is shared now, shown (`/demos/share-link-v1`)

**Owner**: 「给我一个 demo … 新的 share link 是怎么 share 的」.
**Actions**: one page: the share arrow filmed in the app (signed in as the demo agent, against production after phase1627), the link's card, the page it opens in Safari on a phone without the app, its last page, and a Community Picks list with the logo and subtitles as they are now. Two live links to try.
**Checked**: the agent's arrow opens the system sheet with the link alone; the shared page plays by itself, muted, in Safari and with WeChat's browser name (there its button says "Open in Safari to open the Percho app"). Not seen in WeChat itself on a phone.
**Learnings**: the simulator's Messages keeps a message sent but draws no bubble: the card on the page is drawn from the link's own picture and title, and says so.

## 2026-12-31 23:42 UTC — phase1629: who opened a Community Picks link, several people on one link, and the ways into the app, drawn (`/demos/picks-who-opened-v1`); nothing is built

**Owner**, after an agent sent him a list by link: no "Send my shortlist", nothing said the app could open it, and the list is not in his conversation with that agent; 「review 一下这个 process，告诉我你的判断和方案」. On my first plan: is there a better way than comparing names; one link read by several people or sent to a group must be designed; the page must not read as if only the app can show it, and must take the chance to offer the app at the right moments. Then a second agent's test: a message to a client by name, Invite, and the client still cannot write back.

**Found** (code and the production rows, read only):
- "Send my shortlist" and Maybe are drawn only for a list with a `brief`: the 6 made by script. None of the 7 sent lists agents made in the app has them, and on those no heart or note is told to the agent (`notify-community-picks.ts` looks at `answered_at` alone).
- `claimPick` joins a list to the conversation only when `samePerson` finds the account's first name in the client's. What an agent calls a client is often not the account's name; 11 of 17 accounts have no name at all.
- Answers are one a list (`community_pick_reactions`, by list and community): on a link two people open, the later answer replaces the earlier, and each reads the other's notes.
- The second test: that list had been opened on the web alone, in WeChat, never in the app. The invitation sends the same link, WeChat keeps it, and the page's band leads only to the App Store: someone who has the app goes round in a circle.

**The design** (three numbered parts on the page): (1) the app asks the person once, "Grace made this for Lily. Is that you?", only when the names differ; (2) answers are kept by person, a list can be for "Anyone with the link", and a name is given when a shortlist is sent from the web; (3) the page does everything without the app, which shows in four places: a line at the top in browsers that keep links to themselves, the agent's message, after a shortlist is sent, and Message.
**Decisions**: not the phone number or email as the key: the agent would have to have it, and 2 of the 3 Apple accounts hide their address. Not the first to open: a forwarded link would give the agent's messages to somebody else.
**Reverses, if he says yes**: phase1063's two answers on an agent's own list; part of phase1063.7 (no way into the app from `/p`), by his own words today.
**Not known**: whether WeChat lets `x-safari-https:` through (phase704, never confirmed on a phone); the page falls back to pointing at ··· → Open in Safari.
**Next steps**: his word. It needs a table for answers by person (nothing dropped) and an app update for parts 1 and 2; the web half of 3 can go first.

## 2026-12-31 23:41 UTC — phase1628: a neighborhood's web page says what the app's page says

**Objective**: owner, told that `/c/<slug>` still said "In its favor / Worth knowing" and that a client sees it when an agent shares a link: 「那你肯定得把它做一下呀，先修它。」
**Actions**:
- `_components/FactsCard.tsx`: `profile.facts` under Perks, Good to know and Heads up, three lines a head and "All 14 facts" for the rest. A computer shows each line's sentence at once, a phone when it is opened. `profile.verdict` ("4,589 neighbours", "Errands under 2 mi") is drawn nowhere on the site now.
- `lib/site/place-cards.ts`: the app's sections in its order, as rows: Price, Homes, Community, Schools, Convenience, Getting around. New on the page: the four weekday drives with their rush hour, groceries and the nearest park, bedrooms and lot, what the HOA shares. "Safety" is gone as a head, as in the app; its hospital and fire station are under Convenience, its flood zone under Homes.
- One page gave two HOA fees: $80 a month over the film, $824 a year in its card. Both are the monthly figure now, as in the app. The home value line says which ZIP or city it is of.
- `/city/<slug>` has the same Facts card; it had none. The rest of the city page is as it was.
- The sources line is folded under "Sources", as in the app.
**Decisions**:
- The rows are worked out on the web, not by moving `apps/mobile/lib/community/sections.ts` into the shared package: that file draws rings, routes and strips, and other sessions are in it.
- **Crime is not on the page.** The app has it; the site never had, and this page is public. His word first.
- A fact's own source is not printed here (the app and the picks page print it): he asked today that the site not say where content comes from until he goes over it.
**Correction, same day**: the reason he was given was wrong. A link shared from the app is `/watch/c/<slug>`, the film and a button; it never opened `/c/<slug>`. Those pages are for a search engine (`sitemap.ts`), an Android phone's "See the full page", and the tiles on a city's page. `site_views` has none of `/c` or `/city` from 14 to 30 December.
**Checked**: `pnpm` typecheck, lint, test, unreachable; Windward, Harbour Point (six Heads up), Inman Park, one place with no facts, one with no profile, Alpharetta, a home's page; 320 to 1440 px, nothing runs over.

## 2026-12-31 23:32 UTC — phase1626.1: the Buyers page no longer says where the numbers come from

**Owner**: 「你先不要说这个内容从哪里来 … 先把这个删掉」; he will go over this content himself later.
**Actions**: the question "Where do the numbers come from?" is out of `buyers/page.tsx`. Do not put sources back on the site before he says how.

## 2026-12-31 23:32 UTC — phase1627: a tour is shared by its link alone; on a Community Picks page the logo is at the upper left and the subtitles are lower

**Owner**, after a tester saw "Download video" on her phone: the legal risk is large and the use weak, 「我们暂时把它先撤下来」; one tour goes out as its link, several as Community Picks; go through all of it so that nobody can download a video. Then, on a client's page: the logo is in the middle, all logos belong at the upper left; and the subtitles stand too high, lower but not over the progress bar. (phase1536 was this, built and held on 2026-12-30.)

**Actions**:
- `VIDEO_DOWNLOADS = false` (`lib/share/share-cut.ts`): `canShareVideo` is false for every agent, so the share button opens the link sheet at once in every installed version, no OTA; `POST /api/mobile/agent/share-video` answers 403; `run-share-cuts.ts` makes no file ahead. The app's own download code stays, unreached.
- **The hole behind the button**: to make those files, `run-share-cuts.ts` had Cloudflare make an MP4 of each film and left it there. 1,414 were public at `videodelivery.net/<uid>/downloads/default.mp4`, with no Percho mark, and every shared page names the uid. Deleted for the 1,404 that are films (the films play on; one is made again in about 8 s). Left alone: 8 uploads and test videos, 2 stray renders. `deleteDownload` now runs as soon as the job has the file, should this be turned on again.
- `/agents`: "One tap sends the tour", the link alone; "On the link you send". Terms §6: a tour may not be downloaded or copied as a video.
- `FilmMark`: upper left, 42 px down, because Safari's full-screen button takes that corner when the film is tapped. `/go` has its logo at the upper left too. `/watch` had it there already.
- `/p` subtitles: 44 px over the foot, was 76. An iPhone's bar is about 31 high. Chrome's controls are 72 high, so there the line goes up to 76 while the pointer moves or the film is paused.

**Checked**: `pnpm check` parts; the picks page in Safari on an iPhone simulator, controls up and away; Chrome's own menu has no download item (its button is `display: none`, desktop and Android).
**Learnings** (put right in phase1630.1): after a delete, Cloudflare's address goes on answering 302 for hours, but the file behind it is gone. Follow the address, do not count the 302s. Checked that way at 2027-01-01 00:05 UTC: of the 1,404 films, 1,403 answer 404 and one still comes from an edge copy, its source deleted.
**Still open**: 1,497 finished files with Percho's mark in Storage, `ai-videos/share-cuts/`, public to whoever knows the address (the app never showed it): his word to delete. The stream itself can be recorded or ripped by someone who means to; only signed URLs would stop that. An iPhone's own full screen, on a picks page, shows the film without the logo.

## 2026-12-31 23:25 UTC — phase1626: the Buyers page is the App Store's buyer pictures, with the tour playing in the first of them

**Objective**: owner on `/demos/buyers-v1`: 「发布正式 merge」.
**Actions**:
- `buyers/page.tsx`: the line and Windward's tour inside the app's screen; five panels with the store's words and captures (`public/site/app/`); three other tours and Suwanee's (`SAMPLE_TOURS`); the questions; the app. Out: the numbered steps, the three lines on homes, agents and languages, and the table of sources (`FACT_SOURCES`), with their styles and the four old captures.
- `_components/AppScreen.tsx`: a capture in a phone, sized by its own width (`cqw`). `_components/InApp.tsx`: what the app draws over a tour. `TourFrame` takes `app` and is otherwise the player it was, for all pages.
- `lib/site/data.ts`: the subtitles and places of that one tour (`SiteTour.app`), and its still at the second it starts on.
**Decisions**:
- Subtitles are carried for the one tour alone: 900 tours' words would pass the 2 MB an `unstable_cache` entry may hold.
- The screen is a picture of Windward's, so it plays Windward's tour or none: without the data, the capture stands there whole.
- "The app has more than 900." is read from `site_coverage`, not written.
- The answer on where the numbers come from now names all of them: the state, FEMA, the FBI, OpenStreetMap, the MLS, and Google for the places nearby and the usual traffic (`communities/commute.ts`). The demo had put the places nearby under OpenStreetMap, which is not so.
**Issues**: the progress line was first called `.bar`, the header's class, and did not show.
**Checked**: `pnpm check` parts; on a local server: play, pause, sound, mute, the end of the film, tiles one at a time, 320 to 1440 px, the page without its tours, and the films on Agents and Builders as they were.
**Remaining**: `HERO_FROM` (6.8 s) is Windward's second scene as cut on 12-28: look again when it is cut again. The Saved picture has the large-pictures button, which phones get with the update phase1624 waits for. When the store's captures are taken again, copy them to `public/site/app/`.

## 2026-12-31 23:17 UTC — phase1625: the Buyers page demo, made from the App Store pictures a buyer sees (`/demos/buyers-v1`); nothing on the site is changed

**Owner**: the Buyers page still looks old; go over it again, the look and whether the video is the new one; the buyers' part of the store screenshots can be used for it.

**Found**:
- The films are the new ones. The page plays what the app plays, by the same reads: Windward and Sugarloaf cut 2026-12-28, Harvest Park 12-30, Vickery and Suwanee 12-31, all with the newest lines. All four neighborhoods were cut by the picture rules before the last (version 1 of `plan.rules`), as 582 films on show were.
- What is old: the four app screens (12-24 and 12-30, "nearby" and "Search" of a layout the app no longer has), and three of the four off the edge of a phone. "One-minute" is not so either: the film runs 89 seconds. The film and the first screen both open on one winter photograph of the clubhouse, which reads as an old video.

**Actions**: `apps/web/public/demos/buyers-v1/`. The film plays inside the app's own screen, with its subtitles and place names; then five panels with the store's words and screens (Facts, around it, Search, Saved, Compare); four tours to play (Harbour Point, Inman Park, Vickery, Suwanee), the questions, the app. Out: the numbered steps, "Homes for sale / Ask an agent / In your language", and the table of sources, which is now the answer to "Where do the numbers come from?".

**Decisions**: silent, the film starts at its second scene, the store picture's own; with sound it starts at the beginning. Tile covers are photographs that play in their films with no photographer's name.

**Checked** on a local server: film play, pause, sound, mute; tiles one at a time, each quieting the film; 320 to 1440 px, nothing wider than the screen.

**Not run**: `pnpm check` (one static page and this entry).

**Next steps**: his word, then the real page. The Saved picture shows the large-pictures button, which reaches phones with the update phase1624 waits for. Builder: `~/.config/percho/session-notes/buyers-page-demo-2026-12-31/`.

## 2026-12-31 23:17 UTC — phase1624.2: "download videos" is out of 1.4.0's store description; what is left is one last build, not only an update

**Owner**: change the sentence now, the removal of Download video is certain. And mind the builds: in the last months small fixes each took a new one, until the credit ran out.

**Actions**: the 1.4.0 draft now says "Send branded neighborhood tours directly to clients with a single link." (`~/.asc-tools/desc-140.mjs`; the text before is beside it). 1.3.0's description, live, still has the old sentence and changes with 1.4.0.

**Correction to phase1624.1**: an update alone is not enough. Build 45 holds the code from before Saved's large pictures and the removal, and a first launch shows what is in the build (`docs/ios-release.md`), to a reviewer too. So 1.4.0 needs one more build, once, when all of it is on main.

**Expo this period** (from 2026-12-29): 1 build, $2 of the $45; 10 of 3,000 update users.

**Next steps**: the removal on main; one build of 1.4.0 (tried on this Mac first, free; Expo's machines are $2), attached in place of 45; one OTA for the versions already on phones; the submission on 「提交」. No build before that.

## 2026-12-31 23:15 UTC — phase1624.1: the ten store screenshots are on the 1.4.0 draft; the update to phones waits for another session's work

**Owner**, on `/demos/store-screenshots-v11`: the pictures are right and can be used. The update waits: another session is taking Download video out, and both go to phones together.

**Actions**: both sizes uploaded to version 1.4.0 (`~/.asc-tools/shots-140.mjs`, sources `~/.local/share/percho-store-shots/v7-140/out/v11/`), each file's checksum read back and equal, in order. 1.3.0's own twenty are untouched. 1.4.0 is still PREPARE_FOR_SUBMISSION; nothing submitted, no OTA.

**Found**: the store description still says agents can "download videos ready to share on Instagram Reels, Facebook, WeChat, and other social platforms". It has to go with the feature, before the submission.

**Next steps**, in this order, once the removal is on main: one OTA (the removal, Saved's large pictures, phase1617.2's spellings), or a new build if the removal touches native code; the description's sentence; the submission on 「提交」.

## 2026-12-31 23:07 UTC — phase1623.1: the Buyers page says what Percho covers now

**Objective**: "Which areas do you cover?" on `/buyers` still said "Mostly the suburbs north of Atlanta, and more all the time", against the Agents page's map. Owner's 「好的」 to the new words.
**Actions**: `buyers/page.tsx`: "All of Greater Atlanta, with cities and metro areas across the country."; the two sentences after it are as they were.
**Next steps**: the web's `/c/<slug>` pages still have "In its favor" and "Worth knowing", not the app's Perks, Good to know and Heads up. Told to the owner, not ordered.

## 2026-12-31 23:01 UTC — phase1624: Saved has Search's large pictures, one wide photograph a row; the App Store screenshots, fifth round (`/demos/store-screenshots-v11`); no OTA, nothing uploaded

**Owner**, on v10's Saved picture: no photograph behind the phone, the same as the others; and why is it still two across? 「要用那种横屏那种 … 一行只有一个卡片的那种形式，其他的都没问题」.

**Found**: the form he means is Search's large tile (phase1095, 「就全部小图 然后给个大图选项」). Saved draws Search's small tile and never had the button. phase1622 told him no wide form was built; it was, in Search.

**Actions**:
- `saved.tsx`: `TileSizeButton` at the end of the title's row, drawn as the three buttons beside it. `SavedViews.tsx`: large is the row's width, 16:10, from the photograph itself as in Search; a home says its beds and baths after its city, and its FMLS number under them (`PlaceTile.tsx`).
- The choice is Search's own (`state/finder.ts`): large in one is large in the other. Small stays the default.
- The pictures: Saved from this code in the simulator; Messages again with the app started in another time zone, so "Today" stands at 8:47 AM under a clock of 9:41. Both sizes are made: `~/.local/share/percho-store-shots/v7-140/out/v11/`.

**Checked** in the simulator, signed in as the demo agent: 440 and 375 points wide (the four buttons fit beside the title), picking two for Compare, Filter on "Communities". Not seen: a home in large, Android, other languages.

**Remaining risk**: 1.4.0 build 45 does not have the button. An update has to reach 1.4.0 before it goes to review, or the picture shows what the build has not.

**Next steps**: his OK on the ten; then the OTA (with phase1617.2's spellings), the upload of both sizes, and the submission on 「提交」.

## 2026-12-31 22:57 UTC — phase1623: the Agents page has the map and its counts, Vivian's words by themselves, and the site one type scale; what Percho covers is counted every night (`site_coverage`)

**Objective**: owner's 「go!」 on `/demos/agents-coverage-v5`: that version on the real page, its heading on two lines on phones, and Buyers, Builders and About given the same sizes and grays.
**Actions**:
- `site_coverage` (migration `20261231210000`, applied): one row with neighborhoods, tours, facts, cities, metro areas and the map as an SVG. Anyone may read it; nobody but the service role may write it (tried with the anon key: PATCH changed nothing, POST refused).
- `pnpm --filter @percho/web site:coverage` (`scripts/admin/build-site-coverage.ts`, `lib/site/coverage-map.ts`): counts, draws, and with `--apply` writes. It will not write a count under 90% of the one kept unless `--force`. Nightly at 5:12 by `com.percho.site-coverage.plist`.
- `lib/site/figures.ts` reads the row with the anon key, for an hour; `/api/site/coverage-map` serves the map.
- `AgentsPage.tsx`: the map section, the quote in its own band after Community Picks, "Emily Carter's Spotlight" with her photo on the film (`TourFrame` `face`, gone before the closing card), the sign-up step as the app has it now (You, then "I'm a real estate agent"), Vickery at $1.1M and 2011.
- `site.css`: `--t-head`, `--t-sub`, `--t-point`, `--t-text`, `--t-fine`, `--ink2`, `--fine`, used by all four pages and the neighborhood and city pages.
**Decisions**:
- Counts come from a nightly job and not from the page: the view that holds the cards is closed to the anon key, and the page may not use the service role (CLAUDE.md §3).
- "900+ neighborhoods and cities have a narrated video tour", not "900+ neighborhoods" as the demo had it: 973 tours are 884 neighborhoods and 89 cities.
**Issues**: at 320 px the Agents page was 349 wide (from before this work). Letting the example phone shrink put "Text" over Emily's name; under 340 px her initials go and the row fits. Biome from the repo root reformats `apps/web` files with the wrong settings: run it from `apps/web`.
**Checked**: `pnpm check` parts; on a local server, all pages at 320 to 1440 px with nothing wider than the screen; film play, pause, sound, face; the page when the counts cannot be read (heading and "Tell us where" stay, no map, no numbers).
**Learnings**: first counts: 18,253 neighborhoods, 973 tours, 12,731 facts, 255 cities, 107 metro areas.
**Next steps**: the Buyers page still answers "Mostly the suburbs north of Atlanta, and more all the time" to where Percho covers; that is out of date and is the owner's wording to change.

## 2026-12-31 22:51 UTC — phase1622: the App Store screenshots, fourth round: Community Picks with its phone in the middle and two small ones on it, and Saved (`/demos/store-screenshots-v10`); nothing uploaded

**Owner**, on v9: the others are right. In Community Picks the whole one is not to be at the left but in the middle, large, as in the other pictures; on it two more, one over the other on a slant, each covering about half of the next, only the tour, the name and the figures; they may hide part of the main one, not all. And Saved in the last part, with the look of wide photographs.

**Actions**: ten pictures, the most a set may have.
- Community Picks: the client's page captured again 533 points wide, which is 2 px a point in the phone, so a community fits from its tour to the client's note in a phone of the same size and place as the rest. Three ways to lay the two small ones: up to the right, the same tilted, down to the right.
- Saved: the app's own screen, six places saved on the demo agent's account for their wide views. Two ways: plain, and with one of those photographs across the picture.
- `~/.local/share/percho-store-shots/v7-140/`: `picks10.py`, `build10.py`, `mk10.py` (this page).

**Decisions**: up to the right is advised, because the name and the figures of the one behind stay in sight. Saved comes before Compare, which starts from it. The app's Saved has one layout, two upright tiles a row; a wide one is not built and was not drawn as if it were.

**Learnings**: a community's cover may be a Google visitor's photograph. The app credits it over the tour and the cover carries no name, so for a store picture each cover was held against its tour's `frameCredits`: Bridgemill's is one and Martin's Landing's was not found, and both were left out.

**Next steps**: his letters; a real Spotlight for 8 (asked, not answered); Messages taken again on another day ("Today 1:47 PM" under a clock of 9:41); then both sizes, and the upload on his OK.

## 2026-12-31 22:41 UTC — phase1618.5: the Agents page demo with one type scale, the map and numbers larger, and Vivian's words in a section of their own (`/demos/agents-coverage-v5`); nothing on the site is changed

**Objective**: owner on v4: the words of "Find the neighborhoods you sell" are small and light, Vivian's words under it dark and large and out of tune with it (move them out if need be), the map and numbers a little larger, and the type of the whole page gone over for size and weight.
**Actions**: every text style of the page measured at 390 and 1280 px (size, weight, contrast). `apps/web/public/demos/agents-coverage-v5/` (`index.html`, `emily.jpg`), made by `build6.py`, kept with the measuring script in `~/.config/percho/session-notes/agents-coverage-demo-2026-12-31/`.
**What was found**: the section's heading was the smallest heading of the page (22 px on a phone, the others 26); the map's city names came out at 10 px; explaining text stood at 14, 15, 16, 17 and 18 px and points' names at 17, 18, 19 and 20, all of the text in one gray (#5b5b5b); the quote was 20 px semibold black, heavier than everything around it; the film's place name was white on whatever the picture was.
**Decisions**:
- One scale: section headings 28 (phone) / 42 (computer), a section's line 18 / 20, a point's name 19 / 20, its words 17, small print 15; text #444, small print #5f5f5f. The two-column cards on a phone keep 18 / 16.
- The quote has a gray band of its own after Community Picks, which is what it speaks of (watch, Like, Not for us); it also puts gray between two white sections that had only a hairline. Ordinary weight, 20 / 24 px, no card, her name at the right.
- The map is cut to where the neighborhoods are (a third larger on a phone, edge to edge), city names 14 px and up. "Tell us where" ends this section.
- The heading on one line can be 24 px at most on a 390 px phone; a switch at the foot shows it on two lines at 32.
**Issues**: taking the v0 switch out of the styles weakened the rule that hid the outdated words, so step two and the Vickery card showed old and new together; seen in the captures before publishing, and v5 replaces the words outright (v2 to v4 checked live: right).
**Learnings**: `site.css` is shared, so on the real page the scale has to be put in it for Buyers, Builders and About too (their section headings are 30 and 26, their text 14 to 18), or the pages part ways.
**Next steps**: his word on the version and on one or two lines; then the real page, as listed under phase1618.4.

## 2026-12-31 22:35 UTC — phase1621: the App Store screenshots, third round: one community whole in the Community Picks picture with the others small beside it; Search ends the content part (`/demos/store-screenshots-v9`); nothing uploaded

**Owner**, on v8: Search to the end of the first part. The Community Picks pictures show only a video and a name: one community has to be there whole, its tour and Like, Not for us, Note and the other small buttons, and two or three others smaller, layered, on the same picture, without getting in the way of the main one; more demos.

**Actions**: three ways, all from the client's real page captured whole at a phone's width. Windward is whole down to the client's note in each. A, three others small at the side, each lying on the one before; B, three others behind, stepping back; C, one behind on each side. A hand of cards fanned behind was drawn and dropped: only slivers of the photographs showed. `picks9.py` and `build9.py` beside the last round's, in `~/.local/share/percho-store-shots/v7-140/`.

**Decisions**: A is advised: the others can be told apart by photograph, name and price. In all three the main phone shows about a fifth more of the page than a real screen does, so the whole community fits; the picture runs off the foot, where that is not seen.

**Next steps**: his letter; a real Spotlight for 8 (asked in phase1620, not answered); Messages taken again on another day, since it says "Today 1:47 PM" under a clock of 9:41; then both sizes, and the upload on his OK.

## 2026-12-31 22:31 UTC — phase1618.4: the Agents page demo with the face lower on the film and Vivian's name at the right (`/demos/agents-coverage-v4`); nothing on the site is changed

**Owner**, on `/demos/agents-coverage-v3`: the face is too near the top, lower it a little and think it over; the map, the figures and Vivian's words may stay, her name at the right in place of the left.

**Actions**: the light layout alone (the switch for dark is gone). The face stands 10% down the film, 24% of its width; a switch at the foot shows it at the app's own place too, 17%. Vivian's name is at the right: beside the last line of her words on a computer, under them on a phone.

**Decisions**: 10% is advised. A real Spotlight has the face at 17% to clear the app's row of buttons; the site's frame has no such row, and at 17% it lies on the clubhouse.

**Not run**: `pnpm check` (no `node_modules` in this worktree; one static page and this entry).
**Next steps**: his yes, then the build as in phases 1618.1 and 1618.2.

## 2026-12-31 22:25 UTC — phase1620: the App Store screenshots, second round: four tours in the Community Picks picture, Messages in, the month and Send a tour out (`/demos/store-screenshots-v8`); nothing uploaded

**Owner**, on v7: the light ground is the better one; The month does not show what the neighborhood is worth, out; Send a tour out, because Download video is not decided and will probably not be open to all (「这个功能我们先保留」: the feature stays as it is); Spotlight OK; Compare and Search fine; the conversation is missing and matters; the Community Picks picture shows one video, can it show four, one after another or one on another, so it is felt that the page holds several communities.

**Actions**: nine pictures: the tour, Facts, around it; for agents Community Picks, the answers, Messages, Spotlight; Compare, Search. The client's page is 5,765 points long and a community fills about 1,200 of them, so no single screen holds two. Drawn two ways from the page's own photographs, names and labels: A, the four cards tucked one under another below the page's own agent bar (which does stay there as it scrolls); B, the letter in a phone and the four cards beside it, whole. A tilted wall of the whole page was tried and dropped: too small to read.
- `~/.local/share/percho-store-shots/v7-140/`: `picks.py` (A, B), `build8.py` (the set), `../compose/long_page.mjs` (the whole page at a phone's width).

**Decisions**: A is advised: it reads as one page and keeps the size of the other pictures.

**Not real yet**: 7 is still the example of percho.co. The last two Spotlights (Dove Lake, Canterbury Reserve, 2026-12-15) cost $0.01 to $0.03 on Gemini and about 20 Google place searches each, and took about eight minutes.

**Next steps**: his letter for Community Picks, his word on a real Spotlight; then both sizes, and the upload on his OK.

## 2026-12-31 22:24 UTC — phase1618.2: the coverage map's layout A in light colors, its heading on one line; the hero's Spotlight with the agent's face (`/demos/agents-coverage-v3`); nothing on the site is changed

**Owner**, on phase1618.1's demo: layout A in light colors, and "Find the neighborhoods you sell." on one line. Then, on the hero of the demo: the play mark stands over the film the whole time and it cannot be paused; a Spotlight should have the agent's face at the upper right all through; and under it "Emily Carter's Spotlight" in place of "An example Neighborhood Spotlight. It ends on the agent's card."

**Found**: the play mark was the demo's own fault: the page's scripts are taken out when it is copied, and I had started the film by an attribute. percho.co itself pauses, plays and hides the mark (driven today). The face is missing on percho.co too: a real Spotlight has it burned in (`scripts/render-worker/portrait.py`: 24% of the width, 3% from the right) until the closing card; `spotlight.mp4` was cut without.

**Actions**:
- The demo's frames play, stop and sound as `TourFrame.tsx` has them; the Picks phone scrolls, plays its covers and takes answers again.
- Emily's face over the film, 23% of its width, in the corner itself (the app's sits lower, under its buttons, which the site has not); it leaves at 19.5 s, when her card comes. A still picture, where a real one speaks. "Emily Carter's Spotlight" is the caption alone, no longer said over the film as well.
- the same block with its colors as variables, light and dark, so the two are one layout: the page's own grey behind, the counties white, green figures, black names. The heading is sized to its room (`min(26px, 5.75vw)` on a phone, `min(36px, 3.15vw)` beside the map) and never breaks; read at 320, 375, 390, 430, 820, 1024 and 1280 wide. The switch at the foot has the page as it is, the light one and the dark one.

**Not run**: `pnpm check` (no `node_modules` in this worktree; one static page and this entry).
**Known**: at 320 px wide percho.co itself runs 29 px over (the Picks text and phone); not touched here.
**Next steps**: his yes, then the build as in phase1618.1.

## 2026-12-31 22:06 UTC — phase1619: the App Store screenshots planned again: whole screens on a pale green ground, content first, agents second (`/demos/store-screenshots-v7`); nothing uploaded

**Owner**, on v6: 「这十张截图好像不完全是截图，应该拼凑的一些模块」; the user aimed at is the agent, 「把内容排第一。把 agent 的使用排第二，然后剩下一些边边角角放在后边」; 「背景纯墨绿色有一点太深了」; look at how well-made apps do it and bring him a plan.

**Looked at**: about 25 apps' store pictures. Taken: one light ground and one whole screen a picture, running off the foot (Airbnb); a pale green for a green brand (AllTrails); a bold line and a plain line, some phones hung from the top (Compass); a label over the headline for agents (Realtor.com PRO). Not taken: cards lifted out of the phone (Zillow), which is what read as pieced together.

**Actions**: ten pictures from build 45 in a simulator, each one untouched capture in a plain frame: 1 the tour, 2 Facts, 3 the month, 4 around it; for agents 5 Community Picks as the client opens it, 6 the client's answers, 7 sending a tour, 8 a Spotlight; 9 Compare, 10 Search. The page also has the first three on two other grounds (near white, mid green) and what an App Store search shows (the first three only), in this order and with Community Picks third.
- The composer is `~/.local/share/percho-store-shots/compose/make_phone.py`, the set `v7-140/build.py` beside it, the captures in `v7-140/caps/`.
- The demo client (Jamie Rivera) answered the demo list `xtd33zuqty` through the page's own routes: three liked, one passed, two notes, all four watched. It had nothing on it but one tour watched. An answer notifies nobody. The reviewer's account shows them too.

**Decisions**: where a page is scrolled, its text passes under the clock, so 3 is hung from the top and 4 begins at a gap between cards. City cards are left out: their pictures carry a Google photographer's name.

**Not real yet**: 8 is the example Spotlight of percho.co laid in the app's screen; the demo agent has never had one made. Seen on the way: on a Spotlight's own page the title touches the film under it.

**Next steps**: his word on the ground, the third picture and a real Spotlight for 8; then both sizes, then the upload.

## 2026-12-31 22:00 UTC — phase1618.1: the Agents page's coverage on a map of Greater Atlanta, its six figures put in order, two ways (`/demos/agents-coverage-v2`); nothing on the site is changed

**Owner**, on phase1618's demo: he likes the map, but the country's shows how little is covered; the same map of Greater Atlanta, map and figures both; the figures are good ones but 「看上去有一点多，有点乱」, to be organized again.

**Counted**: communities with a card or a tour as the app joins them (`oneACommunity` over the rows `card:photos` logged): 17,282 with a photo card and 889 with a tour, 18,171. phase1589's "about 18,200" holds. /review's Basic counts rows, one community being several, so it is not the number to print. Inside Greater Atlanta's 29 counties: 16,403 photo cards, 880 community tours, 147 cities of which 67 with a tour.

**Actions**: one static page with a switch: as it is, A, B. The map is one drawing for both: the counties, a small dot on each community with a photo card, a larger orange one on each community and city with a tour, twelve city names; 192 KB, before compression.
- A, dark: one large figure (18,000+), the tours and photo cards under it as the map's own key, facts and homes smaller, cities and metro areas in a sentence.
- B, light: the map in a card and the six figures in two groups of three, "Places" and "What you can send", a word or two each.
Vickery's figures and step two of "Start in a minute" are right in both, as in phase1618.

**Decisions**: A is advised: one figure is read first, and the key says what the colors mean, so neither is explained twice. The map names Greater Atlanta by his word; the sentence on 100+ metro areas keeps the page from being about one place (「不要写只局限某一个地方」).

**Not run**: `pnpm check` (no `node_modules` in this worktree; one static page and this entry).
**Next steps**: his letter. In the build the counts are read on the server, communities counted joined and not as rows; the map is a picture made by a script and made again when a batch goes on show.

## 2026-12-31 21:48 UTC — phase1618: the Agents page's coverage by level and by kind of card, drawn three ways (`/demos/agents-coverage-v1`); nothing on the site is changed

**Owner**: asked whether the Agents page's figures need bringing up to date after the last two days, then: whether to say how many metro areas and cities there are, and how many places have a photo card beside those with a video, 「你先 propose 一些这个 demo。然后我们再决定」.

**Counted** (production, the app's own public reads, 21:45 UTC):
- Metro areas 107 (2 with a tour), in 46 states and D.C. Cities 255 (89 with a tour: 76 in Georgia, 13 in Washington; the 166 photo cards are all in Georgia). Communities with a tour 889; with either card about 18,200 (phase1589's count, not counted again).
- Facts: 12,731 on 2,187 communities. The page says 6,100+, because `lib/site/figures.ts` counts only communities with a tour and phase1561 gave about 1,300 more their facts.
- Homes for sale 4,662, as the page says.

**Out of date on the page, written by hand**: Vickery in the drawn Picks phone ($1M and 2009; its card says $1.1M and 2011 since Vickery Lake's homes left it), and step two of "Start in a minute" (Settings' "Claim agent profile" is there only once signed in; a new agent's way is "I'm a real estate agent" on You).

**Actions**: one static page, the live page's own HTML and styles, with a switch at the foot: as it is, 1 the two cards side by side with a count on each, 2 the three levels as figures over the present three, 3 a map. The two items above are put right in 1 to 3. The cards are real captures (Windward, Crabapple Parc).

**Decisions**:
- The split by level is not printed: "2 of 107 metro areas have a tour" says the opposite of what the page is for. Tours are one count, photo cards another.
- 1 is advised: it says what an agent gets for a place without a tour, and what to do about it.
- The map is honest about depth, and so shows it: one dot a metro area across the country, the tours in Georgia and around Seattle.
- Crabapple Parc's picture is a listing photograph (Keller Williams North Atlanta, credited on the card). For the site itself it needs that office's yes, or a photograph of our own.

**Not run**: `pnpm check` (no `node_modules` in this worktree; one static page and this entry).
**Next steps**: his number. In the build every count is read, the basic cards' on the server (`basic_card_places` is closed to the public key), and the two items above go with it. Generator: `~/.config/percho/session-notes/agents-coverage-demo-2026-12-31/build.py`.

## 2026-12-31 21:34 UTC — phase1617: version 1.4.0 made ready for the App Store; the China question; ten new screenshots for him to see

**Objective**: the owner: 「做完后准备下一个版本的上线 下一个版本需要支持中国区 有难度吗 ？ 审核能过吗」. Everything up to submission; the submission is his word, and so is any screenshot that goes up.
**Actions**:
- **Build**: `app.json` 1.4.0, build 45, from main `09608f07d`. EAS `ad4075ac-4194-4e26-a593-43020e50dc9f`, runtime `7bf95f1c6553512dccf2e445a60f978c45a49fc7`. App Store Connect has it as VALID (`f95dc6e3-6f56-4220-9964-d85828893960`), it is in TestFlight's `Internal`, and it is attached to the 1.4.0 draft. No unmerged branch was waiting for a store build (every branch with app changes compared with main).
- **The draft** (`f78c1d60-49d7-472f-a97e-4a15eded0087`, PREPARE_FOR_SUBMISSION, goes on sale by itself once approved, as 1.3.0 did): What's New, the description (no longer "metro Atlanta" alone), the notes for the reviewer (Google sign-in is gone; a tour request needs no account; where the crime figures come from). The ten screenshots on it are still 1.3.0's.
- **Privacy policy**: says that errors are reported, since phase1614 the app does.
- **Screenshots**: `/demos/store-screenshots-v6`, the same ten subjects in the same order from 1.4.0, with what is on the store now under them. Half of the present ones show things that are gone ("Trade-off", the tiles, "five short parts"). 8 is now a metro area's tour and a city's page. Both sizes and the captures are in `~/.local/share/percho-store-shots/v6-140/`.
- The app's own words had British spellings too ("Neighbourhood" in Compare for homes, "Licence no.", three notices): mended on main with their rows in `lang-words`, AFTER build 45, so they reach phones with the first update to 1.4.0.
**China**: the app is sold in the United States alone (the other 174 are off). What stands in the way of China mainland is the filing (ICP, 备案), not App Review: the ministry's notice 工信部信管〔2023〕105号 has every app that serves users there filed by its operator with the bureau where it is domiciled, and stores may not carry one that is not. In practice that takes a company in China, or a partner, and a server there; Percho has neither. Apple asks for the number and leaves the app out of China's store without one. A separate declaration on generative AI may hold up a submission that has China ticked; nothing read says whether narration made beforehand counts. Hong Kong, Macau, Taiwan and Singapore need no filing.
**Decision (mine, his to change)**: China mainland is not ticked in 1.4.0, so it cannot hold up the release here.
**Issues**: driving the app by links I put Settings on top of the agent card and signed out: a blank page. By hand it cannot be reached (both pages open from You alone); the ordinary way, You → Settings → Sign out, was walked and is right. Left.
**Not seen**: build 45 on a real phone.
**Next steps, his**: App Privacy in App Store Connect needs Diagnostics added (no API); a look at 45 in TestFlight; the screenshots; 「提交」. No OTA to `production` while it is in review.

## 2026-12-31 21:00 UTC — phase1616: Facts are printed in American spelling, whatever the research wrote

**Objective**: the owner's 「好」 to changing the British spellings in the Facts ("neighbourhood", "centre", "theatre") and seeing to their translations.
**Actions**: `lib/communities/us-spelling.ts` (`usSpelling`, + test), applied where every fact passes: `lineOf` in `own-lines.ts`, and `lib/cities/area-detail.ts`, whose rows are read directly. Proper names stay ("Fox Theatre", "Newnan Centre", "Ameris Bank Amphitheatre", "Harbour"). The rows of `community_facts` are as the research wrote them; the spelling is a rule of printing, so a later research is covered too. The keys that match a fact marked off on /review are made on the new spelling on both sides, so what was marked off stays off.
**What was changed**: **1,001 sentences on 572 community pages**, with some city and metro area pages. He was told "about 190": that was titles alone, without the explanations under them. The stored `profile.facts` of those pages were written again by one script (`~/.config/percho/session-notes/us-spelling-2026-12-31/us.mts`; the pages as they stood are in `pages-before.json` there).
**Decisions**: translations are found by the English line, so a changed line would have lost its four. The meaning is the same, so 1,924 rows were carried over to the new line and none was asked for again: no call, no cost. `app:translate --lines` afterwards: none owed on a page.
**Checks**: `pnpm check` green (web 3,848 tests). Live: Seven Oaks says "neighborhood", in Chinese its line is still Chinese.
**Versions**: no row in `versions.ts`: nothing a prompt asks for changed and no place is behind. The rule is in one module and all three levels have it (§11.6).
**Left**: British spellings in addresses of web pages, in proper names, and in a few texts that are not Facts.

## 2026-12-31 20:35 UTC — phase1615: a shared community's link card says its first two Perks

**Objective**: the owner, on phase1614.3's before and after: 「我觉得之前的这个版本好」, and asked where the old text came from. It was Nextdoor's (`communities.description`, imported 2026-07-15/16), never checked: of the 889 filmed communities 462 had one, 380 of those say who lives there, 407 judge the place ("peaceful", "upscale"), 19 do neither. What he missed was that it said what the place has; the line that replaced it said the same of every place. Put to him: the place's own first two Perks. 「好啊，按照你说的这个版本做。」
**Actions**: `lib/share/community-line.ts` (+ test), used by `/watch/c/<slug>` (what the app shares) and `/c/<slug>` (the site's page, whose line a search engine reads too). From `profile.facts` by `factTiers`, so the card has the page's words in the page's order. Never a Good to know or a Heads up.
**Findings**: 726 of the 889 say two, 129 say one, 34 have none and keep "Watch the tour of … with its schools, home prices and what is nearby." The longest is 91 characters. 51 name children's activities ("Kids can swim for the Dolphins"): what the place has, as on its page, so they stay. 50 spell "neighbourhood" or "neighbours" as the fact itself does, on the page and in the app too; not mended here, since translations are found by the English line.
**Known**: a chat app draws the card when the link is sent, so cards already sent keep the old text. iMessage shows the title and picture alone. Cities (their tagline) and metro areas (their figures) are as they were.
**Next steps**: his word on the British spellings in the Facts.

## 2026-12-31 20:09 UTC — phase1614.9: OTA of You → Recent → a city, to 1.3.0 and 1.2.0

**Actions**: one line of `app/(tabs)/you.tsx`, as main has it (`recentHref` is given a page's address by `unitHref(unitInPool(…))`, not a bare slug), laid on phase1607.6's updates, on the owner's 「然后需要 OTA 可以」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/6e491bb8-6f57-4822-bbdb-00bd658a9667`, on `ff2f78bb`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/6afe8e7c-8993-4e8f-8ca8-44c659dc6242`, on `d7d13f46`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/recent-city-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both. Every earlier "not lost" check is kept.
**Not in it**: the rest of phase1614's app side. It reaches phones with the next store build from main: Google's native package is gone, so that build has a new fingerprint and these runtimes cannot take main's bundle.
**Checks**: both rehearsals (fingerprint, `tsc`, 1,838 and 1,831 tests, production server only). The 1.3.0 update in a simulator (production data, muted): Recent → Atlanta opens the city's card, → Butner Estates the community's, and back to You. After it went out Expo's server answers both runtimes with these groups.
**phase1614's loose ends, done**: `notify-lead` is deployed (version 4) and one test request to the demo agent was emailed (`notified_at` stamped; the lead is deleted). Migration `20261231200000` is applied: no "Mcdonough", no name with a stray space.
**Not seen**: a real phone; the 1.2.0 bundle on a screen.
**Next steps**: the version's number and the store build from main, on the owner's word.

## 2026-12-31 19:57 UTC — phase1614: his answers to the QA list, one by one

**Objective**: the owner answered phase1613's report line by line. Each line, his word, and what was done.
**Actions**:
- **1614.1, the drawer is out** (「上滑抽屉的这个 feature 完全不要用，所有当时被上滑抽屉影响的也都不需要，全部从 mainline 里边移除。」): `CardPage`, `use-card-drawer`, `gesture/drawer`, `gesture/row-touch`, `feed/card-page` and their tests gone; `SwipeStack` and `use-swipe-card` as the phones have them; the film's bar seeks on touch again and the card has its height back. The page bodies (`CommunityBody`, `CityBody`) stay: the pages are drawn from them.
- **1614.2, a tour request goes to the buyer's own agent** (「修复」): `lib/leads/agent-for.ts`. Signed in, the agent dealt with last (a list opened or followed, a conversation, neither side blocked); signed out, the agent of the list this phone opened last (`pick_code`); else Percho's oldest admin, as before. No account is asked for first. `notify-lead`: an agent who is not an admin is told to reply to the email in place of a button to `/admin/leads`, which they cannot open. Privacy and Terms say the same.
- **1614.3**: a shared community's link says what the page has, not `communities.description` ("a family-friendly community"); that text was in the link's preview alone, never on the card or the page. The agent's form after "I'm a real estate agent" has a way out.
- **1614.4, a Spotlight may be of any place in the country** (「为什么做 Spotlight 不应该被地理位置所局限？」, read as "it should not be"): "City and state" is asked when the photos carry no location; the state is the pin's, by the Census (`lib/geo/state-at.ts`), no longer a fixed GA.
- **1614.5**: the open note on FMLS's amendment is out (「我们邮件里边已经和 FMLS 的人讲好了这个补充协议」).
- **1614.6**:
  - Google sign-in is out of the app (「我们现在只 target Apple，不需要支持 Google」): the two buttons, the package, its plugin. The website's sign-in keeps its own.
  - The `auth` event carries `why`: `canceled`, `apple <code>`, `server <code>`.
  - Errors are reported (「全部按照你的建议做」): `app_error` events for a page that would not draw and for anything nothing caught; each page has a guard (`PageGuard.tsx`), so it offers itself again and the app stands; "App errors, last 14 days" on the Dashboard. No new service. A crash in native code is not among them: App Store Connect has those.
  - The site's own 404 page, favicon and touch icon.
  - Dallas and a drive to Buckhead: choosing a place where no community has the drive drops it, and "Close to work" is not offered while only such places are chosen (`driveHolds`).
  - The Homes figures' cells are as wide as what they say (「1,300 平方尺」 ran into the next); sq ft is 平方尺 there as everywhere else.
  - Web: the hero's caption keeps clear of "Play with sound"; `/c/<slug>`'s homes fit a 360 px phone, with FMLS's number and date whole.
  - Migration `20261231200000`: 25 communities' "Mcdonough" → "McDonough"; 24 names lose a stray space.
**Left alone on his word**: the database stays Small (「根据具体的流量来决定」); "$0/mo HOA fee" (「这不是问题」).
**A mistake of mine in phase1613**: the "Top 76%" ring is drawn right. It fills by how many schools are behind it, so 76% is a quarter full.
**Findings**:
- Sign-in, real phones, 60 days: Apple 5 tries, 3 not ok (2 phones); Google 6, 4 not ok (3 phones). One of those phones tried both within a second. Whether anyone canceled was not recorded until now.
- Three accounts of people outside the team have Google as their only way in (two agents, one buyer). They get in by "Forgot password?": a code to the same address, then a password.
**Verification**: typecheck, lint, 1,858 mobile tests, 3,823 web tests, no unreachable file. In a simulator of its own (kept 1.3.0 build, this branch's bundle, muted): the feed, the sign-in page, the agent's form and its ×, 45 min to Buckhead then Dallas, a community in Chinese. Two pages broken on purpose in a throwaway bundle: the first said so and went back, the second closed the app, and both were in `mobile_events` with the email masked; the two rows are deleted. `agentForBuyer` on the real rows, and the place lookup for Frisco, TX, near Klahanie, WA and the old call for Vickery, on a local server.
**Known**: `/admin/leads` lists only the signed-in agent's own leads (RLS), so a request that went to another agent is not on it. An out-of-state Spotlight's community has no school scores or FMLS sales. FMLS's own 16 listings with city "Mcdonough" keep it: the next refresh would write it back.
**Next steps**: `notify-lead` deployed and tried; the migration pushed; You → Recent → a city by OTA; the next store build from main.

## 2026-12-31 19:15 UTC — phase1613: a QA pass before the next store build and the first agents (nothing changed)

**Objective**: owner: 「我准备发布下一个版本，正式让 A 阵开始推广测试。你现在作为我的 QA 做一次完整的测试，以及看有没有需要再增加或减少的 feature，然后给我汇报。」 I read 「A 阵」 as the first group of agents; he was told so. Nothing was fixed: findings only.
**Actions**:
- `pnpm check` on main `6207992ac`: green (mobile 1,867 tests, web 3,810, no unreachable file).
- A simulator of its own ("Percho QA", iPhone 17e, made and deleted; `quiet.sh` on every install), main's bundle and the phones' bundle (`ota/f5827933…`) one after the other in the kept 1.3.0 build: a new install, a buyer signed out and signed in (demo client), an agent (demo agent), Chinese. The demo accounts are left as found (a Picks draft discarded, two saves taken back).
- Three readers in parallel, read only: the public site (49 page loads, one browser), the live database and logs (58 small queries, one `vercel logs`), and main against the phones' tree by reading.
**Found, in the order it was put to him**:
1. Main is not what phones run (145 files apart after 19:02 UTC's OTA, native settings the same). The drawer is off (`PAGE_IN_CARD = false`) but two changes made for it are not behind the switch: the film bar's gesture (`CommunityFace.tsx`) and the card's height as an animated style (`SwipeStack.tsx`; phase1469's open "card goes blank" was seen on this code). In the simulator main's bar takes a tap and a drag, and no blank card came in a walk of some fifty screens; no real phone has run main's bundle since build 44.
2. On phones now, not on main: You → Recent → a city opens expo-router's "Unmatched Route", and "Go back" from it left a blank screen (seen on the phones' bundle; `you.tsx` hands `recentHref` a bare slug). Main opens the city's card.
3. The database gave no answer three times in 48 hours (12-29 23h, 12-31 02:00–03:59 and 11:25–11:32 UTC); the feed since phase1590 has not met more than five requests in a minute.
4. Of nine real phones that tried to sign in within 30 days, four never did; a cancelled Apple or Google sheet and a fault are both filed `ok: false` (`lib/auth.ts`, `CANCELED`), so which it was cannot be told.
5. No real agent has sent Picks, a message or a Spotlight; "Send my shortlist" has never been pressed by anyone; no Picks list in another language exists; `leads` is empty.
6. A tour request on an FMLS home goes to the oldest admin agent (`api/leads/route.ts`), not to the agent who sent the buyer the list; the privacy page says "the agent responsible for that home". A signed-out buyer must make an account first.
7. A shared film's link card prints `communities.description` (`watch/c/[slug]/page.tsx`): 5,217 of them say "family-friendly", against our own fair-housing page.
8. An Android phone is sent to Apple's store from `/app` (a shared metro-area film, `/go`, the message email).
9. A new agent: no way out of the card form after "I'm an agent" by mistake; a Spotlight stays "In production" until the owner activates it; Spotlight's Where and the film's state are Georgia only; the sign-in page has no line agreeing to the Terms; an agent with a lead cannot delete the account (`leads.agent_id` has no ON DELETE).
10. Small: "Mcdonough" (25) beside "McDonough" (300) in Where; nine community names with stray spaces; "$0/mo HOA fee" where there is no HOA; in Chinese "1,300 平方英尺" runs into "2–3"; "Top 76%" drawn as a nearly full ring; a page's text scrolls under the clock (phones too); Dallas–Fort Worth and a drive to Buckhead can be chosen together; "your price range" said to the agent on Send picks; the site has no favicon and no 404 page of its own; the home page's caption runs under "Play with sound"; `/c/<slug>` is cut at the right on a 360 px phone.
**Fine**: the feed, the place pages at all three levels with a film and without, Homes and a home's page with FMLS's notices, Directions, Saved, Compare, Search on the map, Where for the whole country, a drive to work, typed search, Messages, the You tab, Settings, Chinese, an agent's tab, a client's lists, the Picks preview, Send picks to its last step, My Spotlights, a signed-out heart kept through sign-in, `percho://` links; every shared link and the Picks page on the web; films, translations, FMLS's homes and the Mac's jobs in the database.
**Not seen**: a real phone; Apple and Google sign-in; a push; the camera and an upload; a universal link opening the app (Safari opened in the simulator, whose build is not signed for it); a Picks page in another language; main after `6207992ac` (the subtitles' button and the way up, both on phones since 19:02 UTC).
**Next steps**: his word on each. The readers' three reports are in the session's scratchpad and will not last; what matters of them is above.

## 2026-12-31 19:02 UTC — phase1607.6: OTA of the subtitles' button, Settings' order and the way up a level, to 1.3.0 and 1.2.0

**Actions**: phases 1607.4, 1607.5 and 1612 (18 files, one patch for both) laid on phase1602.1's updates, on the owner's 「ota」 to 「要不要现在把这次的 CC 按钮、上次的字幕按钮和 Settings 新顺序一起发到手机上（ota）？」, which named phase1612 as going with it.
- 1.3.0 build 44 (`41f0fa0a`): `ota/ff2f78bb-eb3c-4a3f-ad95-2a16982a97d0`, on `f5827933`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/d7d13f46-3427-410c-8040-28ecac3b7a45`, on `70c46176`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/subtitles-lead-up-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both in one worktree, or give each runtime its own and run them at once; `files.txt` is the 18 files. Every earlier "not lost" check is kept (the files that draw a wide cover are 13 now: the home's page has the row's photograph). A new one asks the live server for a community's `cityPage` before anything is sent.
**Mended to the bases**: a card with no film shows a photograph's own words there, up to two lines and with subtitles off (main no longer does): kept, with no button, since nobody speaks them. Left out: Android's language (`lib/lang/device.ts`) and Android's `onBodyLayout`.
**Checks**: both rehearsals (fingerprint, `tsc`, 1,838 and 1,831 tests, production server only). The 1.3.0 update in a simulator (iPhone 17 Pro Max, production data, muted): the button on Seven Oaks's card and page, no button on Rockmart's card (no film), Settings signed out, the row on Seven Oaks, Alpharetta and a home at 125 W Meadows Court, the last one tapped through to Seven Oaks. After it went out Expo's server answers both runtimes with these groups.
**Not seen**: a real phone; the 1.2.0 bundle on a screen; Settings signed in, in this bundle.

## 2026-12-31 18:51 UTC — phase1607.5: the subtitles' button on the film of a place's page too

**Objective**: Owner, on phase1607.4: 「小区详情页顶部那个片子也也可以加同样的这个 CC。嗯，你说的这个没登录的这个组，它的上面应该 OK，但是这一部分内容应该放到，就是这个 setting 应该放到，呃，它浏览记录，还有它的 preference 这些之后。」
**Actions**:
- `components/community/TourHero.tsx` (a community's, a city's and a metro area's page): the feed card's `SubtitlesDisc`, 32 points as its neighbour, left of the full-screen button; in the page and at the whole screen, only while the film plays and has words. The words' place is kept while they are off, so the name at the whole screen does not move when they go, and it answers "Subtitles off" / "Subtitles on" as the card does (`useSubtitlesNote`, now in `SubtitlesDisc.tsx` and used by both).
- The Settings row on You: nothing changed. It already stands after Recent and Preferences, signed in or out (seen signed out).
**Decisions**: Over the words first, as on the card, and taken back: this frame is shorter, and the button stood on "in Georgia · Best Places to Live" on Alpharetta's film; at the whole screen it pushed the name 44 points up, out of the dark. The printed figures end at 76% of the width (`figureFrame`) and both buttons start right of that: by reckoning on a 375 screen too, seen on 440.
**Checked**: simulator (iPhone 17 Pro Max, production data, muted): Seven Oaks, Alpharetta, Greater Atlanta; off and on in the page and at the whole screen, the film playing on; no button over the photos. typecheck, lint, tests (mobile 1,873, web 3,810), unreachable files.
**Next steps**: On main, not on phones: goes with phase1607.4 on his 「ota」.

## 2026-12-31 18:48 UTC — phase1612: every page leads up a level, by a row with the place's photograph

**Objective**: owner: 「现在从 city 可以找到 community，community 可以找到 homes，反过来从 homes 能找到 community，community 能找到 city 吗？同样的道理，从 city 能找到 metro area 吗？」 Only a home led to its community. Off `/demos/places-lead-up-v3` he chose B: 「换成整行的卡片」.
**Actions**:
- `apps/mobile/components/UpRow.tsx`, new: photograph, kind ("Community" / "City" / "Metro area"), name, arrow, the page's width. It opens the place's card (`openPlace`), as every place does since phase1469. Under the address on a home's page, under the green band on a community's and a city's.
- A home's bar is back, save and more. The community's name over the city stood in it, and he asked whether it had to (「本身返回就已经是在小区了」).
- A city's band no longer names its county where the row names its metro area (「都会区换调县名」). A city in neither area with a page keeps the county (Macon).
- API: a community's detail carries `cityPage` (slug, photograph; `lib/cities/city-page.ts`), a city's carries `area` (slug, name, photograph; `lib/cities/peers.ts`). The photograph is the film's first frame at 240×180 (13 KB, the whole frame is 69 KB), or a basic card's first photograph. Absent on an older API and where there is no page: no row then.
- `useCommunity` tells "being read" (undefined) from "could not be read" (null): the row keeps its height while it waits and is not drawn when it would open nothing.
**Checked**: against a local server with production data: Windward, Neely Farm, Park Towers; Rockmart, Eatonton and Jackson, cities with a basic card only; Fripp Island and Big Canoe, whose cities have no page (no row). In a simulator (iPhone 17, muted): the three pages, South Fulton, Macon and Fripp Island as drawn, and each row tapped through to its card and back. Not seen: a 375 or 390 screen, Android, the other four languages (the kinds' words have their rows).
**Decisions**: The two added reads on a community's page (its city, whether it has a basic card) run beside the page's others; a city with a basic card alone needs one more, for its photograph. The photograph comes from the server, not the feed's pool, which holds no city without a film.
**Known**: A home's page now names its community twice: this row, and the "Living in Windward" card further down with what the listing says the neighbourhood has. Left as it is, his call.
**Next steps**: On main, not on phones. JavaScript only, so an OTA carries it, on his word.

## 2026-12-31 18:39 UTC — phase1607.4: the subtitles' button on the film, Settings with its switches lower, and the phone's own language on Android too

**Objective**: Owner, on `/demos/subtitle-switch-v2`: 「就你推荐的这个方案，嗯，有没有办法识别用户的系统语言，然后用默认的语言变成系统语言？」 (so: G), then 「要是能找到系统语言，跟随系统语言的话，那设置里边这几个 button 不用放那么靠上，就放到靠下的位置」.
**Actions**:
- `components/cards/SubtitlesDisc.tsx`, new: a CC disc of the corner's size over the subtitle on a community's, a city's or a metro area's film. Filled when on, struck through when off. In `CommunityFace.tsx` it stands wherever the film has words to show, on or off; its tap goes through `tapSlot` (`SUBTITLES_TAP_TARGET`) like the speaker's. The words' place answers "Subtitles off" / "Subtitles on" for 1.3 s when nothing is being spoken (`presses` in `state/subtitles.ts`, not stored: Settings' switch and the store being read at launch are not presses).
- `app/settings.tsx`: Account first, then General (Sound, Subtitles, Language, Reset preferences), then Sign out. Signed out there is only General, as before.
- `lib/lang/device.ts`: an iPhone already opened in its own language (phase1123, `AppleLanguages`). Android did not: React Native's `Settings` answers nothing there, so it was always English and forgot a language chosen on Settings. It now reads `I18nManager`'s locale at once and keeps the choice in AsyncStorage.
- "Subtitles on" / "Subtitles off" in the four languages (`lang-words/cards.ts`), written by me, not reviewed.
**Checked**: in a simulator (iPhone 17 Pro Max, production data, muted): the phone set to Chinese and to Spanish opens in it on a first launch, one in French opens in English; the button turned off and on at Seven Oaks and Greater Atlanta, the film going on playing, off kept on the next card, on Settings and after a relaunch; clear of the figures on Alpharetta's film. Settings signed in seen in a throwaway build with a made-up session. typecheck, lint, tests (mobile 1,873, web 3,810), unreachable files.
**Issues**: Android is tested by `device.test.ts` only: no emulator build was at hand, and Android is not released. See it there before it is.
**Decisions**: The community page's own film (`TourHero`) follows the same setting and has no button: he asked for the feed.
**Next steps**: On main, not on phones. JavaScript only, so an OTA carries it, on his 「ota」.

## 2026-12-31 18:36 UTC — phase1611: the way up drawn as a button, three ways (a demo page)

**Objective**: owner on `/demos/places-lead-up-v2`: 「这几个 button 你的呃设计不太明显，不像是一个可以点击可以看的地方，你再重新设计一下。」
**Actions**: `/demos/places-lead-up-v3`, whole screens from a simulator, one look for all three pages: A a pill with the place's own photograph and its name (my advice), B a row the page's width with a larger photograph and the kind ("City"), C the band's white pill without a photograph. The prototype is `buttons.patch` beside `app.patch` in the session's notes, on top of `phase1609/places-lead-up-app` (still not merged).
**Decisions**:
- White words with "›" were too quiet between a white pill and a grey line. A photograph says there is something to look at; C says only "button".
- He did not answer A or B for a home's page (v2); the community stays under the address there and takes the same button.
- A drops ", GA" from the city's name and, on a city's page, shortens "Browse communities" to "Communities" (the feed card's word) so that the two fit one line.
**Known limits**: at 402 points Sandy Springs with 17 homes is two points too wide and drops the right pair a line; Peachtree Corners does so today. On a 375 or 390 screen more names will, by reckoning: not seen.
**Issues**: `ws claim` failed (all eight busy) and the commands after it, joined by `;`, still ran in ws6, which another session had just taken. Its rebase in progress refused my checkout; its reflog and branches show nothing of mine. Join what follows a claim with `&&`. This work was done in the session's own worktree.
**Next steps**: his letter. In the build the photograph must come from the server with the slug and the name: the prototype takes it from the feed's pool, which holds no city without a film.

## 2026-12-31 18:29 UTC — phase1607.3: the film's button only turns subtitles on and off; language stays in Settings (a demo page, `/demos/subtitle-switch-v2`)

**Objective**: Owner, on phase1607.2: 「这个开关应该在屏幕里边，但是你语言的设置应该可以在 setting 里，对吧？你不可能在屏幕上选择语言。你再给我设计设计。」 E, the list of languages on the film, is out.
**Actions**: `apps/web/public/demos/subtitle-switch-v2/index.html`, on v1's film, stills and faces. Three working phones, one tap off, one tap on in each; Settings drawn as it is today. No app code touched.
- **G (recommended)**: a CC disc over the words, the size of the corner's. Filled when on; outline, struck through, when off.
- **H**: the word "Subtitles" with a small switch, in the same place.
- **F**: phase1607.2's, a CC disc under the share button.
**Decisions**: G because the change happens beside the finger; from the top right (F) the words go at the other end of the picture. H needs no guessing but is three times as wide. With G and F the words' place says "Subtitles off" for a second, so a tap between two spoken lines shows something too. Settings needs nothing: Sound, Subtitles and Language are there already, the app starts in the phone's own language (`state/lang.ts`), and its Subtitles row is the same stored setting as the film's button (`state/subtitles.ts`, remembered).
**Checked**: every tap driven in a phone-sized Chrome (428); the page looked at again at 1500.
**Next steps**: Waits for his 「G 做」, 「H 做」 or 「F 做」. To build: the button in `CommunityFace.tsx`, on a film that has subtitles, its tap through `tap-slot` like the corner discs'; "Subtitles off" / "Subtitles on" (G, F) need rows in `lang-words`. `TourHero.tsx` reads the same setting: decide then whether the community page's film gets the button.

## 2026-12-31 18:29 UTC — phase1610.1: one Percho mark on a shared film's page

**Objective**: owner, on Grayson shared to WeChat: 「分享的城市、community 这些其他的，上面的 logo 重复了，你看看怎么回事？」
**Cause**: two marks of two phases. The page's own, top left (phase336), and `FilmMark` over the film (phase932). `FilmMark` was then mostly a large word across the picture; phase1063.7 took that word off, for the picks page, and left the same icon and name twice in one row here.
**Actions**: `WatchFilm` no longer draws `FilmMark`. The mark at the top left stays, and is what `agents.watermark_off` now takes off this page, so that paying still removes the mark (「花钱可以取消」, phase932). A client's picks page keeps `FilmMark`: it has no other mark over the film. The shared video files are not touched.
**Decisions**: the left one, since it stands clear beside "Sound on"; the middle one lay under the page's own shade and looked greyed.
**Checked**: Grayson with an agent's card, Seven Oaks and the shared home, locally at 390×760: one mark each. No agent has `watermark_off` on today, so nobody's page loses its mark. `pnpm typecheck`, `lint`, `test`, `unreachable` pass. Phase1610 was read live before this: the home's two photographs, one FMLS logo on the screen, a picture for its link.


## 2026-12-31 18:27 UTC — phase1610: a shared home's page shows its photographs, and FMLS's logo once on a screen

**Objective**: owner, on a home shared to WeChat (1189 High Falls Lane, FMLS #7874631): 「房子分享的链接打开没东西 而且底下的fmls logo有两个重复」.
**Cause**: `/watch/home/<id>` (phase404.12) draws a home's film. Homes have been photographs since phase537 and come in from the feed with no film since phase783; 12 of about 4,800 have one. The rest opened black, and their link card in a chat had no picture.
**Actions**:
- `WatchFilm` takes `photos`: with no film, the page is the home's photographs, whole, one under another, and it scrolls. The price and the button are held at the foot of the screen; the small print follows the last photograph.
- `/watch/home/[id]`: photographs even where an old film exists, as on the card in the app. The link card's picture is the first photograph.
- The FMLS tag (logo, number, date, status) moved from the small print to over the price (`tag`).
- WeChat's "Tap ···" pointer is fixed to the screen, or it would open out of sight on a scrolled page.
**Decisions**: both logos are kept. FMLS's rule 12.3(i) asks for one with each listing and one in the disclosure, so the second was moved, not removed. A first try kept the small print on the screen under a scrolling strip: the photographs had 310 of 760 px, 137 on a small phone.
**Checked**: five homes (2, 20, 21, 57 and 140 photographs; a portrait first; one under contract) at 390×760, 375×603 and 1280×800 in Chrome with WeChat's user agent, top and end of the page, and the pointer from a scrolled page. `pnpm typecheck`, `lint`, `test`, `unreachable` pass. Not seen in WeChat itself.
**Open**: a home with no photograph and no film (1 of 400 looked at) is still black over its price. WeChat may show an old card for a link it has already read.

## 2026-12-31 18:17 UTC — phase1607.2: the subtitles' own button on the film, to be tapped on a real film (a demo page, `/demos/subtitle-switch-v1`)

**Objective**: Owner, on v2: 「我们应该把常用的，尤其是字幕，放到 feed 里边。不要去改底下的五个词，还有那些离过的东西都不用动。但是你给我的这个 demo，我嗯不太能想象的来，怎么去让 user 知道这个字幕可以点击以及。点击之后有什么效果？」 So: the You tab, Settings and the five words stay as they are (v2's C and D are out, and so is holding the subtitle), and the control is one a buyer can see.
**Actions**: `apps/web/public/demos/subtitle-switch-v1/`. Two phones that work: the film on show at Seven Oaks (first 29.5 s of `f43f23f5…`, with its sound), its subtitles as served in all five languages, the app's own words from `lang-words`. No app code touched.
- **E (recommended)**: a small button over the words, "CC English ⌄". A tap opens a list: Off, then the five languages, the one in use ticked. Off leaves the button where it was, reading "Off".
- **F**: a CC disc under the share button. One tap off, one tap on; the words' own place says "Subtitles off" for a second. Language stays in Settings.
**Decisions**: E because it says in words what is on, so nobody has to know what CC means, and because it answers language as well as subtitles. A language picked there is the app's one language, as in Settings: the block, the tabs and the discs change with the words, and the page says so. F is on a second row because a fourth disc in the first cuts the place's name short, which he has turned down before. Nothing stands where the words were when they are off (`nameOnFilm`, phase1083): v2 drew the community's name there, which was wrong for the feed.
**Checked**: E's button stands clear of the figures printed on a city's film (they end at about 77% of the card's height, the button begins at 87%; read off the Johns Creek and Suwanee films). Every tap driven in a phone-sized Chrome at 428 and 390: five languages, Off, closing by a tap outside, pause, sound on one phone at a time.
**Learnings**: `feed-subtitles-v1` was already a page of 2026-12-20 (sizes); look before naming a demo.
**Next steps**: Waits for his 「E 做」 or 「F 做」. To build E: the button and list in `CommunityFace.tsx` over `useSubtitlesStore` and `useLangStore`, its taps through `tap-slot` as the corner discs' are, only on a film that has subtitles; new words "Subtitles & language" and "Off" need their rows in `lang-words` (the page's translations of those two are mine, not reviewed).

## 2026-12-31 18:14 UTC — phase1609: the way up built on a branch, and all of it in real captures (a demo page)

**Objective**: owner on `/demos/places-lead-up-v1`: 「都会区换调县名。你给我出真实的截图 demo，让我看看所有的变动，尤其是第一个，我们需要把 home address 顶端再写小区吗？本身返回就已经是在小区了。」 So A for a city's page is settled; the community on a home's bar is in question.
**Actions**: `/demos/places-lead-up-v2`: whole screens of the finished build in a simulator, today beside changed. The build is on `phase1609/places-lead-up-app` (pushed, NOT merged):
- A community's answer carries `citySlug` where its city has a page (`lib/cities/city-page.ts`), a city's carries `area` where its county is in a metro area on show. The area comes out of the read `fetchCityPeers` already made; finding the city's page is two small reads more for a community's.
- `NameBand` takes `onPlace`: white with "›" where it opens, the band's grey where it does not. A city's line is its metro area, or its county where it is in none.
- A home's bar is back, save and "more". Its community is a green line under the address.
**Decisions**: back is the community only for a home opened from the community's own Homes. From Search, Saved, a message, Picks, RECENT and a shared link it is not, and then nothing above "Living in ..." would say where the home is. So my advice is the line under the address (A); B is no name there at all. This takes back phase543's title, which he had asked for then.
**Checked**: walked by touch from a home to Greater Atlanta and back a step, against a local server on production's data. South Fulton, with no film, leads to Greater Atlanta; Macon and Fripp Island stay text.
**Issues**: `biome check --write` run from the repo root uses the root's settings and reformatted 167 files; undone before any commit. Run it inside the package.
**Next steps**: his letter for a home's page. Then the branch is merged (server first), `pnpm check`, and an app update on his word.

## 2026-12-31 17:58 UTC — phase1607.1: the You tab and Settings drawn again as other apps lay them out; the three boxes are out (a demo page, `/demos/you-settings-v2`)

**Objective**: owner, on `/demos/you-settings-v1`: 「你这几个三个八的在头上并排放的设计，从来没见人用过。嗯，你再参考参考类似的别的 app 是怎么设计的。」 A is out. Drawn, nothing in the app is changed.
**What others do** (sources are linked on the page):
- Captions are turned off where the film is watched, in all four: TikTok, hold the caption, "Hide captions" (and a switch under Settings, Display); Instagram, the three dots, "Closed captions"; YouTube, the CC button on the player, remembered; Netflix, "Audio & Subtitles" on the playing screen.
- Settings are lists of rows. Language is one row of them in TikTok (with a small icon) and YouTube (behind the gear at the You tab's top right), and in Netflix's profile.
- Read: YouTube's and Netflix's own help; TikTok and Instagram from real screenshots in articles (2022 to 2024), their help pages gave no text. The page has sketches, not those screenshots.
**Drawn**:
- **C** (recommended): a group of three rows, "Sound & language", on the You tab between Recent and Preferences, each with an icon, all in the first screen; Settings is Reset preferences, Privacy, Terms, Credits, and Account.
- **D**: YouTube's way, a gear at the You tab's top right beside an agent's photo, no Settings row at the foot; the three stay first on Settings. One tap more.
- With either: hold the subtitle on a film for "Hide subtitles"; off, hold the name that stands there for "Show subtitles". The same switch as the You tab's.
**For the build**: the subtitle's box takes no touches today and the card's tap is the feed's own gesture (`use-swipe-card.ts`), so the hold is a gesture there with a target of its own; a long press on a film does nothing now. "Sound & language", "Hide subtitles" and "Show subtitles" need rows in `lang-words`. The icons are drawn with `react-native-svg`, as `QuestionGlyph` is.
**Mine, caught before it was up**: the first draft had made-up figures and a made-up line for Seven Oaks; they are the ones `/demos/swipe-up-explore-v1` took from its page.
**Next steps**: his 「C 做」 or 「D 做」; 「片子上不加」 leaves the hold out, 「底下五个词不动」 keeps the foot as it is.

## 2026-12-31 17:57 UTC — phase1608: from a home up to its community, city and metro area (a demo page)

**Objective**: owner: 「从 homes 能找到 community，community 能找到 city 吗？…从 city 能找到 metro area 吗？」, then 「好」 to a demo of the three.
**Found**: a home leads to its community ("Living in …", far down, and the ••• menu). A community's page has no way to its city and a city's none to its metro area: both names are plain text on the band. On production today: all 4,825 active homes have a community; 887 of the feed's 889 communities have a city with a page (not Fripp Island, Big Canoe); 74 of the feed's 89 cities are in Greater Atlanta or Greater Seattle.
**Actions**: `/demos/places-lead-up-v1`, a phone that can be tapped from a home to Greater Atlanta, then each page today and changed. The pictures are the app in a simulator with the change in it. No app code is merged; the prototype is `~/.config/percho/session-notes/places-lead-up-2026-12-31/app.patch`.
**Decisions**:
- The names already there become the way up, white with "›"; no new button. Each opens the place's card (phase1469's rule). The names over the feed's cards stay text: a finger is swiping there.
- The county and the metro area do not fit on a city's line beside "Browse communities": A puts the metro area in the county's place (my advice; the city's card still says the county), B adds a line.
**Not for merging as it is**: the prototype makes the city's slug from its name and reads the area from the feed's pool. The build should have the server send both, only where there is a page, so Fripp Island and Big Canoe stay text and cities without a film get their area too.
**Next steps**: his word, A or B. Then the build, the other four languages, and an app update on his word.

## 2026-12-31 17:50 UTC — phase1607: Sound, Subtitles and Language on the You tab's first screen, what is seldom touched on Settings (a demo page, `/demos/you-settings-v1`)

**Objective**: owner: 「现在 setting 里边有几个功能还是很常用的，放到子页面这不太好找到。比如说语言切换，比如说字幕显示。还有声音，你能重新设计一下这第一个页面和第二个页面应该放什么，怎么放？」 Drawn, nothing in the app is changed.
**Found**: the three are two taps away, and the way in is the last row of the You tab: with "What matters to you" open (phase1188) the Settings row starts at 778 pt of the 830 above the tab bar on a 428 × 926 phone, its foot cut; on a 390 × 844 phone it is under the bar. Reckoned from the styles, not measured on a phone.
**Actions**: `apps/web/public/demos/you-settings-v1/`, nine phones at 428 × 926 in the app's own sizes, colours and tab icons.
- First page, the three right under the title, two ways: **A** (recommended) three small boxes in a row, a switch in two and the language's name in the third (it opens today's sheet), 83 pt high; **B** a card of three rows, as Settings has them now, 166 pt, which pushes the last row of dots off the first screen. The same place signed in or out, above the sign-in card.
- Second page: "General" is Reset preferences, Privacy, Terms, Credits; "Account" as it is.
- The first page's foot is Feedback and Contact; the version and FMLS's line stay.
**Decisions**: the three go above Recent, not in a card under Preferences, where they would again be below the first screen. Privacy, Terms and Credits move because without the three a signed-out person's Settings is one row.
**Reversals named on the page**: 2026-12-23 one Settings page for Sound, Subtitles and Language (「好」 on `you-tab-v5`; Settings stays one page), and the foot's 「一行5个词」, which he can keep by saying so.
**For the build**: `app/(tabs)/you.tsx`, `app/settings.tsx`; every word already has its row in `lang-words/account.ts`. To look at: the third box at 375 pt wide in Vietnamese (inside width about 81 pt), and phase1123's rule that the word "Language" is also written in English when the app is in another language: in A the language's own name in a fixed place stands for it.
**Next steps**: his 「A 做」 or 「B 做」.

## 2026-12-31 17:11 UTC — phase1606: the simulators are not counted as people; the Dashboard leaves the demo accounts out as /admin/people does

**Objective**: owner, on a screenshot of the Dashboard (75 new installs, 19 active today): 「把simulator做的测试不要算进去」.
**Found**: only phones an ADMIN signed in on were hidden. Our walks in a simulator are signed out, and each fresh simulator is a new person: 35 people since Dec 25, 33 of them since Dec 29. All 35 say `runtime: ''` in `app_open`, and nobody else does: the app put in a simulator has `EXUpdatesEnabled` false (or the store's update would replace the bundle under test), and expo-updates then answers '' (`AppController.swift`, `runtimeVersion ?? ""`). Store, TestFlight and dev client builds name a runtime. Of the six simulators on this Mac that hold the app, four are among the 35 by the install id they keep; `Percho Shots` (`aa33df31`) has updates on and is not, and one has sent nothing.
**Actions**:
- Migration `20261231190000_simulator_installs.sql`: view `simulator_installs` (the one place the rule stands), and `phone_timings` without them (1,095 of the last day's 4,154 timings were a simulator's).
- `readTeam` in `lib/usage/people-read.ts`: accounts that are ours (admins and `@percho.co` demo accounts) and phones that are ours (theirs, and the simulators). `/admin/people` and the Dashboard both read it; the Dashboard's own admin-only rule is gone.
- The switch says "Team and simulators hidden (n)"; with it off the Installs list says which a row is.
- On this Mac, `~/.local/share/percho-sim-drive/quiet.sh` (run before every `simctl install`) turns updates off as well, so no later walk can go without the mark.
**Decisions**: the demo accounts were added because the Android emulator's two walks of Dec 24 and `Percho Shots` were signed in with them, with a runtime of their own; that also takes out any phone App Review signed in on. Nothing is deleted: the switch shows them all.
**The figures** (30 days, the page's own functions; "before" equals his screenshot): new installs 75 → 33, active 79 → 37, today 19 → 2, this week 45 → 10, next day 6 of 47 → 3 of 32, film watches 611 → 400, places saved 19 → 13, sign-ups 9 → 6. Simulators alone: 75 → 40, 79 → 44, 611 → 502.
**Not covered**: an Android emulator that is signed out, or a simulator given a build as it came with updates on and signed out: both name a runtime. "Homes looked up" has no device on its rows: 4 signed-out ones in 30 days may be a simulator's. Request timings on the server (`request_timings`) do not know who asked.
**Checks**: `pnpm check`; a test of `readTeam`.

## 2026-12-31 16:05 UTC — phase1602.1: OTA of Where for the whole country, and of Search on the map (phase1604), to 1.3.0 and 1.2.0

**Actions**: phase1602's app part and phase1604 (22 files, one patch for both) laid on phase1605.2's updates, on the owner's 「ota」 to 「要我用一次 OTA 把「在哪里」、「搜索先看到地图」和「导航」按钮这三项一起发到 1.3.0 和 1.2.0 吗」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/f5827933-ff40-446e-8204-0db88b501809`, on `8774914f`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/70c46176-b7b0-436c-84ab-9c4258c4524f`, on `223b24a9`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/where-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both; `files.txt` is the 22 files. Every earlier "not lost" check is kept. A new one asks the live server for the new Where key before anything is sent.
**Decisions**: he said 「ota」 to three sessions within minutes, each for its own part. Directions went first by its own session; the session of phase1604 held, and its patch went in this one unchanged, so a phone takes two updates and not three.
**Mended to the bases**: Android's lines are left out (`androidLift`, `androidMap`, `STATIC_MARK_TRACKS`, the cells' `cellWidth` in `sheet-options.tsx`). The rest is main's.
**Checks**: both rehearsals (fingerprint, `tsc`, 1,836 and 1,829 tests, the bundle names the production server only). In a simulator, a new install of the 1.3.0 base with Directions and this patch: the app opens on the feed, Search on the map; Where, Dallas on the map with $412K, Greater Seattle's list, More. After it went out Expo's server answers both runtimes with these groups.
**Not seen**: a real phone; the 1.2.0 bundle on a screen; a signed-in agent.

## 2026-12-31 16:02 UTC — phase1605.2: OTA of Directions, to 1.3.0 and 1.2.0

**Actions**: phase1605's app part (9 files, one patch for both) laid on the newest update of each runtime, on the owner's 「ota」 to 「要我现在把它更新到手机上（1.3.0 和 1.2.0 两个版本，只带导航这一项）吗？」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/8774914f-ce16-4113-a39a-18454cf7b585`, on `d30b42ff`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/223b24a9-f7bd-439f-b805-d1408f36dec0`, on `b60875d4`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/directions-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both; `files.txt` is the 9 files. Every earlier "not lost" check is kept, phase1601's among them. phase1602 (Where) and phase1604 (Search on the map) are on main and not in it; their session was told to lay them on these.
**Mended to the bases**: `NameBand` there has no `onLayout` (Android's); the rest took main's patch as it was.
**Seen before it went**: both rehearsals (fingerprint, `tsc`, 1,813 and 1,806 tests, production server only). Both bundles, freshly installed in a simulator (iPhone 17 Pro, iOS 26.5): the feed opens, Windward's band has the mark, its menu opens and Apple Maps comes up, 47 Rustin Ridge has the mark after its address.
**Not seen**: a real phone with the update.

## 2026-12-31 14:35 UTC — phase1605.1: where Directions ends, written and looked at; a far one is held against the boundary; the feed's hour used up

**Objective**: the first writing of the end points (phase1605), a look at them, and what the look found.
**Written**: 18,751 communities have one. Of the 889 with a film 14 have none and so no button: Mirror Lake (Villa Rica), Fripp Island, Mountaire Springs, Old Town Suwanee, Apremont Highcroft, Millwater Crossing, Deer Run (Woodstock), Edenwilde, Soleil Belmont Park, Halcyon Garden Homes, Wyngate at Towne Lake, Midtown East, The Manor Golf Course & Country Club, Somerset and Park Lane.
**Found**: a name is not a place. 22 of the 42 homes filed under Piedmont Heights stand a mile and a half north of it, 12 of 13 of The Cascades' as far off, so their middle was in another neighborhood. 29 filmed communities ended over 300 m outside their own boundary.
**The rule now** (`visitPoint(homes, place)`): where the middle is over 400 m from the community's own point, the boundary is asked: the middle is of the homes it holds, or where it holds none, the home of that name nearest to it (West End's boundary is one plat 200 m across). 113 of the filmed were asked and 75 moved. None is now over 500 m outside its boundary; half are within 115 m of the community's own point, nine in ten within 327 m; four are over a mile from it (Windward, Sycamore Summit, Cambridge, Oakhurst Manor). Only the far ones' boundaries are read, about 26 MB of 277.
**Communities without a film** have a page too ("About ..." on a home's page). Theirs are still by the first rule: 361 of 17,876 stand over 500 m outside. The weekly run (Sunday 04:47) or one by hand puts them right.
**Issues**: my fault. I ran `community:facts` six times and more within the hour, about 900 requests each, and by 14:31 UTC the feed's 5,000 of the hour were gone, until 15:31. The refresh of the homes for sale is due at 15:17 and needs nearly all of an hour's. Until 15:31 an address looked up in the app answers without the house itself. The filmed communities' correction was therefore written from the homes already read, not from another read.
**So it does not happen again**: `community:facts` asks what is left of the hour and rests by `batchWait`, as the photograph batch does. A look at a rule is run over one saved read, not a read each time.
**Checked**: `pnpm check` part by part. In a simulator, from the page to the pin with the real points: Windward and 47 Rustin Ridge (Apple Maps), Waterside in Peachtree Corners (Google Maps on the web, which shows a point as its numbers), the menu in Chinese. In Apple Maps: Windward, Piedmont Heights, West End and The Cascades each stand on a street of houses. "Peachtree Corners, GA" with "39 homes for sale" and the disc is 11 pt too wide for a 402 pt phone, so the disc and the button go to the next line together. Not seen: Google Maps' own app, an Android phone, Korean, Spanish, Vietnamese.
**The refresh** (15:55 UTC): the 15:17 run was refused at its first request and changed nothing. Run again by its own job at 15:32, on the new hour: 4,816 updated, 4 withdrawn, 9 brought in, none failed.
**Next steps**: the communities without a film; an app update on his word.

## 2026-12-31 14:21 UTC — phase1602: Where is open to the whole country, Atlanta first

**Objective**: his 「a」 on `/demos/where-v1` (the two metro areas with a tour as rows, not photographs), built in the app. The rule for what a choice brings he did not speak to; it is built as proposed, because without it a choice of Seattle or Dallas brings nothing.
**What it is now**: Where opens on a field ("City, metro area or state"), Greater Atlanta and Greater Seattle as rows, eight of the largest other metro areas as cells, and "All metro areas" on a page by state. Greater Atlanta opens to today's parts, cities and "Close to work"; Greater Seattle to its 13 cities. A chosen city or metro area answers with its own card first, then its communities, or its filmed cities where it has no community; one with neither shows its card, "No community video tours in Dallas–Fort Worth yet." and "Ask us to make one". The map goes to what was chosen, with its mark and its card on the rail.
**Actions**:
- `packages/shared/src/finder.ts`: two new Where keys, `"Seattle|WA"` (`cityKey`) and `"Greater Seattle|greater-seattle-wa"` (`areaKey`), beside today's `"Suwanee"`, `"Suwanee|northeast"` and `"|north"`, which are unchanged. What stands before the bar is the label in every build, so an older app prints a new key right. A place may carry `level`, `area` and `state`; a city or a metro area is in the answer only when Where names it, so the list with nothing chosen is what it was.
- App: `lib/search/where-places.ts` (what Where offers, pure), `lib/search/states.ts`, `components/search/WhereSheet.tsx`, `components/search/sheet-options.tsx` (the rows and cells moved out of `SearchSheet`), `Finder.tsx`, `lib/search/finder-answer.ts` (a city or metro area is read on the phone, communities by the server), `app/(tabs)/search.tsx`; the feed's search signals read the new keys.
- Server: a basic city or metro area now sends its median price, and a metro area its Census name (`also`: "Miami" finds South Florida, "Tacoma" Greater Seattle), so no list of main cities is typed by hand. One read more on `/api/mobile/map/basic`: 234–251 ms against production. 102 of 105 basic metro areas have a price (not Cleveland, Dayton, Hudson Valley), 159 of 166 cities.
**Decisions**:
- Place and state names stay in English in every language, as on the cards. The lines around them have their rows in `lang-words/search.ts`.
- Price reads a city's or a metro area's median. Home type, amenities and the rest gray out where nothing chosen can answer them.
- The agent's Picks keep the old Where: a set of picks holds communities only.
**Issues**: in the simulator against today's server, "All of Greater Atlanta" said 887 places and drew one. The live `/api/mobile/finder` does not know the new key yet and answered none. The branch's own `findCommunities` over production's pool answers 886 of 889, and the metro area's card makes 887. It has a test now. **The server has to be live before any OTA of this**; a phone with the new app and the old server would show an empty Atlanta.
**Checks**: `pnpm check` part by part after merging main (1,867 app tests, 3,807 web tests, types, lint, unreachable). Walked in a simulator, in English and Chinese: Dallas, Greater Seattle, both together, Greater Atlanta, a state typed, a name with nothing, the page by state, a card opened from the list, the map after each. Not seen: Android, an agent's sign-in.
**Seen after the deploy** (main `3b0101204`, 14:24 UTC): `/api/mobile/finder` answers the new key; Greater Atlanta draws its card, then its communities, in the list and on the map; Dallas has its median ($412K) and its home types are gray; "Miami" finds South Florida.
**Next steps**: none; on phones the same day (phase1602.1).

## 2026-12-31 14:10 UTC — phase1605: Directions on a community's page and on a home's

**Objective**: owner on `/demos/directions-v1` (phase1603): 「aa」, the icon on the name's band and the same icon after a home's address.
**Actions**:
- `lib/directions.ts` (app, new): the links and the choice. An iPhone is asked, Apple Maps or Google Maps, in the system's own menu; Android goes to Google Maps. `components/DirectionsDisc.tsx` is the mark; `NameBand` takes `go`, a disc just before "homes for sale", alone at the right where there is none. On a home's page the whole address line is the button.
- `lib/communities/visit.ts` (new): where a community is driven to, the home nearest the middle of all sold there in two years or for sale today, to about ten metres. Kept in `community_page_data`, kind `visit` (migration `20261231180000`), written by the weekly `community:facts`; `--apply --only-visits` writes it alone. The page's answer carries it as `visit`; without one there is no button.
- A home's answer carries `visit`, its own point, when it was built in the last two years.
**Decisions**:
- Not `communities.lat/lng` (phase1603: Windward's is an office car park), and not the bare middle of the homes either: that can be a lake. A home that stands there is on a street.
- A community whose figures are a larger place's (`wholeOf`) gets no point, so no button.
- A community's opens on a pin with its name and one more tap, Directions; a bare point is called by its town in Apple Maps.
**Issues**: Apple Maps took "47 Rustin Ridge, Dahlonega" (built 2026) to 47 Rustic Trail and said nothing: it guesses at a street it does not have. Two other new homes were found. So a new home goes by its point, with its address for a name; the server decides which, so the line can move without an app update.
**Checked**: `pnpm check` whole; both pages, the menu and Apple Maps in a simulator from this branch's bundle, with a stand-in for Windward's point. Not seen: Google Maps' app, an Android phone, the other four languages.
**Next steps**: the migration, the first writing of the points and a look at them; then an app update on his word.

## 2026-12-31 14:10 UTC — phase1601.1: OTA of the agent's lists read once a while and the pictures' timing, to 1.3.0 and 1.2.0; the server half seen live

**Actions**: phase1601's app part (16 files, one patch for both) laid on the newest update of each runtime, on the owner's 「好」 to 「…并把第 2 项用一次 OTA 发到 1.3.0 和 1.2.0吗」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/d30b42ff-d6ed-48d1-9c33-4e97124eb094`, on `5ff68100`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/b60875d4-ce5c-4def-865b-1a1350ca70dd`, on `e9ba2cdf`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/agent-reads-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both; `files.txt` is the 16 files. Every earlier "not lost" check is kept, phase1600's among them. phase1604 (a buyer's Search opens on the map) is on main and not in it.

**Mended to the bases**: five files did not take main's patch as it was — Android's `resizeMethod` lines and `MarkPhoto` are not in the bases, and the push handler there is the older one. `PlaceTile`, `AlsoLike`, `PhotoViewer`, `map-marks` and `lib/push/device.ts` were changed by hand to the same end; biome on the 16 files alone.

**Seen before it went**: both rehearsals (fingerprint, `tsc`, 1,809 and 1,802 tests, the bundle names the production server only). In a simulator (iPhone 17 Pro Max, iOS 26.5), freshly installed, the patched 1.3.0 bundle beside the one on phones on the same walk — Search, the map, two taps in, 1.5 s and 4 s after: the same marks, all drawn, in both. Then a place's card (its film plays) and its Explore page to the foot: the photo strips and "You may also like" draw. The walk's own `picture` events arrived in `mobile_events`: marks 103–310 ms (8 filed), Search's cards 0–323 ms (14), originals 20–168 ms.
**Not seen**: a real phone; the 1.2.0 bundle in a simulator; a signed-in agent (the half minute is covered by `one-ask.test.ts`, not by a walk); a photo opened large.

**The server half, live** (main `44f478e4c`, deployed 14:00 UTC; single asks from the Mac at addresses the CDN did not have):
- a `full` photo cut for the first time 0.87–1.03 s (the function 632–1,020 ms); the same photo kept 0.19–0.27 s (the function 47–83 ms); a CDN hit 0.10–0.12 s. One photo was cut twice: asked again in the same second, the first cut was not yet kept.
- these four are 198–569 KB, larger than the 116–190 KB measured before: in base64 a cut is up to ~760 KB, under the cache's 2 MB an entry; the cost estimate doubles to a few dollars for the first writes and a few dollars a month of reads at most.
- `/api/photo/full` and `/api/photo/coverThird` rows are in `request_timings`.

**Learnings**:
- A picture filed at 0–1 ms was on the phone already (`Image.prefetch`, or the disk): the dashboard's middle value mixes those with real waits. Read the slow end.
- On a walk that opened a card right after the zoom, the map's marks behind it took 23–2,977 ms (20 filed, middle 1.4 s): eighty asked for at once, four at a time, with a film starting. Nobody is looking at them then; noted, not chased.
- Another simulator on main's own build filed `photo/square` 87–856 ms and `photo/coverThird` 381–1,224 ms in the same minutes: the covers under "You may also like" are the slow kind so far.

**Next steps**: read the owner's phone (install `9e02…`) once it has the update: reads of the four lists a change of tab, and his pictures' waits. Kept `full` cuts after the next deploy (this merge is one).

## 2026-12-31 14:06 UTC — phase1604: a buyer's Search opens on the map, as an agent's does

**Objective**: owner: 「买家点进 Search 时默认显示地图,和经纪人现在一样(整个都会区,结果卡片竖着排在地图下面)。买家打开 app 的第一屏仍然是 feed,不要动。用户仍可以切回原来的列表视图。」 It takes back 2026-12-07's "Search 一进来是格子、地图退到右上角".
**Actions**: `state/finder.ts`: the view starts as `"map"`, where it was null; `app/(tabs)/search.tsx` no longer asks whether an agent holds the phone. A test. `app/index.tsx`, the first screen, is as it was. A line in `docs/design/community-finder.md`.
**Decisions**: List, once chosen, holds until the app is closed, and the next launch is on the map again: that is how an agent's has worked since phase1500, and he asked for the same.
**Checks**: in a simulator (iPhone Air, against production), the patch on what 1.3.0 runs now, then main's own code:
- a new install, its very first open: the feed, then Search on the whole metro area, the map drawn within a second or so; List and back; List still there after a visit to the feed; "Suwanee" with the map on top and its cards one under another.
- signed out, a second launch: the same.
- signed out with a history (places watched, a search kept, a price of up to $675K set, the app closed while on the list): the feed, then the map of what passes, the condition and Recent as they were left.
Typecheck, lint, tests (mobile, web, shared), unreachable files. NOT seen: a buyer who is signed in (an account is needed; nothing in the choice reads it any more), a real phone, Android, the 1.2.0 bundle on a screen.
**Next steps**: an OTA to 1.3.0 and 1.2.0 on his word, after the screenshots. Rehearsed on both, nothing sent: `~/.config/percho/session-notes/search-map-first-ota-2026-12-31/go.sh dry|live` (`W44=`, `W36=` a worktree each, run at the same time), bases `ota/5ff68100`, `ota/e9ba2cdf`. A new install's very first open runs the store build's own code, so the list is there until its second cold start; only a store build changes that.

## 2026-12-31 13:58 UTC — phase1601: large photos are kept, an agent's lists are read once a while, every phone route has its limit, pictures are timed

**Objective**: the owner's 「好」 to three of the five things found after phase1597 (「如何测试和评估 还有别的性能问题吗」) and to two timings: (1) a community page's large photos are cut again after every deploy, (2) an agent's phone reads four lists again on every change of tab, (3) routes with no `maxDuration` hung for 300 s on 2026-12-31 02:56–03:12 UTC, and `/api/photo` and the pictures on the phone are in no statistic. Not ordered, and not done: the feed's 1 s on a CDN miss, the finder's 1.8 s, a city's "around" at 1.1 s (「等有了计时数据再定」); the large photos as files of their own in Storage.

**Actions**:
- `lib/photos/small.ts`: `full` is kept in the data cache like the other sizes (it was the one size cut on every ask). A page carries 32 `full` and 32 `square`. Measured from the Mac before: a `full` first asked for after a deploy 0.39–0.64 s, a kept `square` after a deploy 0.15–0.25 s.
- `app/api/photo/[size]/[...path]/route.ts`: wrapped in `timed`, one name a size (`/api/photo/full`, `/api/photo/cover`…), so `request_timings` and the dashboard's Site health show what a photo the CDN did not have costs; `maxDuration = 20`.
- `maxDuration` on the 39 `/api/mobile` routes that had none: 20 s for a file with `GET` alone (8), 60 s for one with a write (31). `lib/site-health/route-limits.test.ts` names any route under `api/mobile` or `api/photo` without one. Their slowest good answers on record are all under 8.4 s.
- `lib/agent-films/server.ts` `listFilms`: the cuts' posters are read in one query (`filmPosters`) beside the media and the communities, where it asked `tour_assemblies` once a film after them; and no photo is signed for a film whose poster is shown instead.
- App, `lib/one-ask.ts`: `oneAsk(ask, freshMs)` does not read again within `freshMs` of a read the server answered. `readsAreOld()` makes every earlier read old at once, and is called where the lists may have changed: after any write through `apiCall` (answered or not), when a push arrives with the app open (`lib/push/device.ts`), when the app comes back to the front (`app/(tabs)/_layout.tsx`), and when a store is cleared (signing out). A read asked before such a change is neither waited for nor taken as fresh. `state/agent.ts` and `state/messages.ts` use it with `LISTS_FRESH_MS` = 30 s; their `reload` now says whether the server answered (403 "not an agent" is an answer; a failed films or clients read is not).
- App, picture timing: `components/TimedImage.tsx` (an `Image` that files its wait, asked → drawn) on five kinds of picture: the map's marks (iOS), Search's cards (`PlaceTile`), "You may also like", a page's photo strips (`ExploreSections`) and the photo opened large (`PhotoViewer`). `markPicture` in `lib/usage/timing.ts` files one in four of a kind, each address once a launch, twenty of a kind a launch at most, as `timing` events with `what: "picture"` and the kind in `route` (`photo/full`, `photo/cover`, `mark`, `original`…). No migration: the events' schema passes it through and `phone_timings` already groups by `what` and `route`. `SiteHealth.tsx` lists a line a kind under "What people waited for".

**Decisions**:
- 30 s, from the phones' own record: of 563 reads of `/api/mobile/agent` in seven days on six phones, 229 came within 3 s of the one before, 301 within 10 s, 350 within 30 s, 380 within 60 s. With the push, the write and the return to the front all making the lists old, half a minute costs nothing a person would see.
- One place for "a write happened" (`apiCall`) instead of a `reload` after each of the thirty calls that change something: a call added later cannot forget it. A `POST` that changes nothing (a preview of picks) costs one extra read.
- The Vercel data cache takes entries up to 2 MB and bills by 8 KB units, a write about ten times a read (their docs, read 2026-12-31). A `full` cut is ~200 KB in base64: about 28,000 page photos written once is a few dollars, the reads cents a month.
- Keeping `full` halves the wait after a deploy, it does not remove it: a kept cut is still read through our function (0.2 s) where a file in Storage answers in 0.08 s. The files-in-Storage way is the durable one and was put to the owner as more work; not ordered.
- `/api/photo` imports `timed` as the other routes do. It brings the database client into a function that had not needed it (15–30 ms to load on the Mac, once a function start); to be looked at in the live numbers.
- A read is cut at 20 s and a write at 60 s: the app's own requests give up at 20 s (phase1129) or at the phone's 60 s, so nothing a person still waits for is cut.

**Not seen yet**: anything live. The server half is checked after the deploy; the app half goes out as an OTA to 1.3.0 and 1.2.0 after a walk in the simulator, logged as phase1601.1.

**Checks**: `tsc` for web, its scripts and the app; `pnpm lint`; 3,801 web tests and 1,840 app tests; `pnpm unreachable`.

## 2026-12-31 13:53 UTC — phase1603: directions to a community and to a home, drawn over the app's own pages (a demo page)

**Objective**: owner: 「对于一个小区 我们需不需要提供一个 到这里去 的功能？地址和导航」, then 「先demo」.
**Actions**: `/demos/directions-v1`. A community's page three ways: A an icon on the name's band beside "homes for sale", B the word Directions in a row of its own there, C a line at the foot of Getting around. A home's page two ways: A the same icon after the address, B the address in green with the word. The pages are captures of today's app in a simulator (Windward, one of its homes); the buttons on them open the phone's maps for real. No app code changed.
**Decisions**: my advice is A and A. Getting around, which I had proposed first, is more than two screens down on the real page. A community gets no address: it has none. Apple Maps or Google Maps is asked on an iPhone; Android goes to Google Maps.
**Learnings**:
- **A community's stored point is not a place to send anyone.** Windward's (34.09756, -84.23857) is an office building's car park beside Equifax. Of 884 communities with a film, 520 have three homes or more to measure against: the point is 190 m from the middle of them at the median, over 800 m for 42, over a mile for 10. The demo goes to the middle of Windward's own 17 homes, on Lake Windward Dr.
- Apple Maps calls a bare `daddr=lat,lng` by its town ("Alpharetta, GA 30005"), with `q=` beside it too. `?q=<name>&ll=<lat,lng>` opens a pin with the name and a Directions button: one tap more, the right name. A home's `daddr=<address>` goes straight to the route.
**Not checked**: Google Maps' app, an Android phone.
**Next steps**: his letters. Then an end point for each community worked out from its own homes, and no button where there is none.

## 2026-12-31 13:48 UTC — phase1602: Where drawn again, open to the whole country with Atlanta first (a demo page)

**Objective**: 「在哪里filtering 全是亚特兰大 这不对 / 要侧重亚特兰大 但是整体要open to all 重新设计」.
**Shown first**: Where offers seven parts of Atlanta and four places of work, all Atlanta's, and its field finds only cities with a filmed community: 85 in Georgia and Fripp Island. Meanwhile the app has a card for 107 metro areas (2 with a film, 105 basic) and films of 13 cities around Seattle; none of them can be chosen. The finder's list holds communities only, so a place without one has nothing to answer with: the choice and the result have to change together.
**Actions**: `/demos/where-v1`, a phone that can be tapped, with production's places, prices and covers. Metro area first, then inside it: Greater Atlanta opens to today's parts, cities and "Close to work"; Greater Seattle to its cities; eight of the largest are cells, and all 107 are on a page of their own by state. The field finds a metro area, its main cities (Miami → South Florida), a state, a part or a city, and says which Dallas is which. A draws the two first as rows, B as photographs.
**Decisions**: one rule for what a choice brings, put to him: the chosen place's own card first, then the neighborhoods in it, or its cities where there are none yet; with neither, the card alone and a way to ask for a video tour. Price reads a city's or a metro area's median; home type and amenities are gray where no community answers.
**Next steps**: his word on A or B and on the rule; then the app (`SearchSheet`'s `Where`, `packages/shared/src/finder.ts`, `/api/mobile/finder` with it). To mind in the build: older apps keep sending today's keys; the agent's Picks share the sheet and hold communities only; a metro area's main cities need a stored source, here they are typed by hand.

## 2026-12-31 13:40 UTC — phase1600.1: OTA of the conditions on the Search map, the districts' page and Saved's order, to 1.3.0 and 1.2.0

**Actions**: phase1600's app part (12 files, one patch for both) laid on the newest update of each runtime, on the owner's 「ota」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/5ff68100-b647-4601-8024-04e18838652f`, on `95ff2895`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/e9ba2cdf-baa1-4af9-8922-882c74ec8112`, on `56907275`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/map-filters-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both.

**Mended to the bases**: Android's back key on Saved's popover and its lift under the map's pills are not there, so those two lines are left out.

**Checked**: a rehearsal on each first; typecheck, tests (1,802 and 1,795), fingerprint, the update expected live was live, production's address alone in the bundle; the update server gives both new ones out. The 1.3.0 code was walked in a simulator against production: the list, the map with a price on it (684 places), the districts' page, Saved by City, A to Z (its items put in for the walk). Not seen: a real phone, the 1.2.0 bundle, the agent's one-sheet Filters, Chinese, Korean, Vietnamese.

## 2026-12-31 13:33 UTC — phase1599.1: the pie's percentages are quiet; OTA of phases 1598 and 1599, to 1.3.0 and 1.2.0

**Objective**: 「饼里的百分比不要太显眼」, then 「ota」.
**Actions**:
- `AreaSections.tsx` `JobsPie`: the percentages are 10 points, plain, at three quarters of their ink (were 11, bold, full).
- phases 1598, 1599 and this (12 files, one patch for both) laid on the newest update of each runtime.
  - 1.3.0 build 44 (`41f0fa0a`): `ota/95ff2895-83dc-432e-9d2d-44e14e0b9eec`, on `a8d0b217`.
  - 1.2.0 build 36 (`18e8bc6a`): `ota/56907275-5dea-47f3-85a9-d7ae80df4a64`, on `b2e6747f`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/jobs-pie-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `files.txt` beside it is the list of files the patch may touch.
**Issues**: main's patch did not lie on the bases (they have no `lib/gesture/row-touch`, one line of context); it was made again on the base, and what it adds and takes away is the same line for line. Nothing had been sent.
**Checks**: both rehearsed first: fingerprint, types, 1,794 and 1,787 tests, production server only. The very bundle for 1.3.0 seen in the simulator: both metro areas' pies, a home's month without upkeep and with insurance at 0.55%. Not seen: a real phone, the 1.2.0 bundle on a screen.

## 2026-12-31 13:31 UTC — phase1600: the conditions on the Search map, a page of their own for the school districts, Saved without Where and with an order

**Objective**: his four lines: 「搜索页面 / 地图视角没有filtering / filtering的学区太多了 不可能全放这里 / 收藏里的filtering去掉在哪里的选项 太多了 同时能不能增加一个排序的功能？」
**Actions**:
- `components/search/FinderSlots.tsx` (new): the row Where · Price · Home type · More · Clear with its sheet, taken out of `Finder.tsx`, so the list and the map draw the same one in the same place.
- `app/(tabs)/search.tsx`: with a condition set, the map's counts and marks are the communities that pass; the marks of cities and metro areas are not drawn then, for a condition is not asked of them. The map moves when a place was just chosen under Where, or when nothing that passes is in view; otherwise it stays where the buyer left it. Nothing passes: a pill says so under the row. The old note "N of M places match / Change" is gone, the row says it.
- `SearchSheet.tsx`: School district is one row in More ("Any", "Forsyth County Schools +1") that opens a page: those with a place left under the other conditions, most places first, and a field that searches all of them. The page lies over the sheet, so the sheet keeps its scroll. The agent's one-sheet Filters has the same row.
- `app/(tabs)/saved.tsx`: Filter is Everything / Homes / Communities / Cities. Sort: Recently saved, Price low to high, Price high to low, City A to Z (`lib/saved/sort.ts`). By price it reads the figure printed on the tile: the low end of a range going up, the high end coming down, no price last.
- `state/saved.ts`: a saved city was put at the foot of the list at every launch; it now stays where it was saved, or "Recently saved" would not be true.
- `packages/shared/src/finder.ts`: "City Schools of Decatur" printed as "City Schools of Decatur Schools".
**Decisions**:
- Of 35 districts the first six hold about 77% of the 889 filmed communities, so the page leads with the count and the rest are a few letters away.
- Saved's Sort button always reads "Sort", green when an order is chosen: with the order's name on it, both buttons were cut at 375 pt and in Spanish. The order lasts while the app is open, as the filter does.
**Issues**: written as phase1599, which another session merged first; renumbered before any push.
**Checks**: typecheck, lint, tests (mobile 1,833, web 3,798), unreachable files, all on the final code. Simulator with production's data, iPhone 17e and SE: price and place over the map, list to map, the district page and back, Clear, nothing matching, Saved's two menus and both price orders. NOT seen: City A to Z on a screen, the agent's one-sheet Filters, Android, a real phone, Chinese, Korean, Vietnamese.
**Next steps**: his word on an OTA (the app only; bases: the tags in phase1597.3's entry).

## 2026-12-31 13:27 UTC — phase1597.3: OTA of the small pictures and the one read of the feed, to 1.3.0 and 1.2.0

**Actions**: phase1597's app part with phase1597.2's marks (31 files, one patch for both) laid on the newest update of each runtime, on the owner's 「做」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/a8d0b217-6c4a-4da9-9421-9edf7873c408`, on `fdd346cc`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/b2e6747f-6124-43f1-923e-e7562c4dabc1`, on `b7046e93`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/small-pictures-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `go.sh dry|live` runs both.

**Mended to the bases**: Android's `resizeMethod` lines and its `MarkPhoto` are not there, so the pictures are the plain ones with a small address; `AlsoLike.tsx` is the older one.

**Checked**: a rehearsal on each first; typecheck, tests (1,793 and 1,786), fingerprint, the update expected live was live, production's address alone in the bundle; the update server gives both new ones out. The 1.3.0 bundle was walked in a simulator against production: feed, Search's grid, the map, a community's page to "You may also like", You. At a launch the feed is asked for once whole (270 KB) and once for its homes alone (12 KB, was 270). Not seen: a real phone, the 1.2.0 bundle, Saved with somebody signed in, an agent's screens.

**To look at in a day**: `mobile_events`: requests of `/api/mobile/feed` a launch (two, one of them small) and a community's page (none of its own but the narrowed one), `/api/mobile/agent` once an open.

## 2026-12-31 13:24 UTC — phase1599: a metro area's jobs are a pie with percent and number; insurance is 0.55% of the price

**Objective**: his answer to phase1598's three points: 「0.55 / 不要 / 饼图with percent and number」. Read as: the insurance rate is 0.55%; no upkeep (already out); the jobs by field are a pie, each with its share and its count.
**Actions**:
- `lib/listing/cost.ts` and `packages/shared/src/lenses.ts`: 0.35% → 0.55%, the two places a test holds equal. It moves a home's month, Compare's, the calculator of a neighborhood, a city and a metro area, and the map's cost of owning in each county (the same amount in every county, so their order stays). About $67 a month more on a $400,000 home.
- `lib/area/sections.ts` `jobSlices`, `AreaSections.tsx` `JobsPie`: a pie of ALL the area's jobs, from twelve o'clock, the largest first, "Everything else" last (the page is sent the six largest fields). The share is on the slice, the count beside the name.
- `theme/tokens.ts` `jobSlice`: six colours and a grey, in an order checked for colour-blind readers.
**Decisions**:
- The share on the slice and not a third column: name, share and count do not fit beside a pie on a phone.
- A city's "What residents do" stays a bar: he named the metro area. Atlanta and Seattle are the only two with jobs figures.
**Issues**: `biome --write` run from the app's folder over `lenses.ts` turned the whole file to tabs; put back before the commit. The timing test of the feed's ranking (400 ms) read 410 ms while a simulator was starting; 11 of 11 alone, and the web's whole set passes.
**Checks**: typecheck, lint, tests, unreachable. In the simulator against production: Greater Atlanta in English, Greater Seattle in Spanish (two names take two lines, the counts keep their column), a home's month ($636,188: insurance $292, no upkeep, the line says 0.55%). Not seen: a real phone, Android, Chinese, Korean and Vietnamese.
**Next steps**: an OTA for phase1598 and this, on his word.

## 2026-12-31 13:22 UTC — phase1597.1, phase1597.2: the map's marks are files of their own, and what is kept is kept under our own name

**Objective**: phase1597's OTA was looked at in a simulator before it went out, and the map was SLOWER in it: 14 of some 70 marks blank 1.5 s after a zoom, where the build on phones had them all. It was held until this was mended.

**Found**:
- An iPhone asks for four pictures at a time (React Native's loader). Seventy marks are seventy answers one behind another: how long each takes counts there, not how large it is. `/api/photo` straight after a deploy, with the CDN empty, was 0.1–0.5 s each; the original on Storage's CDN, 1.1 MB, 0.08 s on this line.
- What `unstable_cache` keeps does outlive a deploy (phase1598's emptied the CDN; the kept cuts came in 0.11 s). But Next puts the compiled text of the function in the key: phase1597.1 changed two lines of `small.ts` and every kept cut was lost.
- 3 of 2,778 covers asked for in a row came back "no such photo". They were there: Storage had answered badly once, and anything not ok was a 404.

**Actions**:
- `lib/communities/cover-mark.ts`: a cover's mark, 120 px square and 4 KB, is a file beside it (`community-covers/marks/<path>`), on Storage's CDN, which our deploys do not empty. `coverFromPhoto` makes it with the cover; `pnpm community:marks --apply` made the 926 of the covers on show (56 s). The app draws it, and `/api/photo`'s copy where there is none.
- `lib/photos/small.ts`: the key has our name for the function, not its text; Storage is asked a second time when it answers badly, and only "not there" is a 404; the library that cuts is loaded only to cut.

**Checks**: the same walk in the simulator, freshly installed each time: 1.5 s after the zoom every mark is there in the new bundle and in the old one. The first time a mark is asked for in a region it takes about 0.4 s, once. Typecheck (scripts too), lint, tests, unreachable files.

**Learnings**: filling the cache with some 3,000 requests in ten minutes from one address made Vercel take the script for a robot (403, `x-vercel-mitigated: challenge`). The site and the app, on the same line, were not touched. Fill Storage, not the CDN; no bursts at percho.co.

**Remaining**: the kept cuts of `/api/photo` were lost with the key and come back one by one as they are looked at (0.4–0.5 s the first time, as every one was after each deploy until today). Android's marks still ask `/api/photo`.

## 2026-12-31 13:07 UTC — phase1598: upkeep is out of a home's month; a page that sets a pie beside the bars for a metro area's jobs

**Objective**: his three lines after the Price card: 「保险费率需要包括吗？ / 去掉维护费保持一致 / 都会区的就业行业用饼状图好一点吗」. The middle one is an order, the other two are questions.
**Actions**:
- `apps/mobile/lib/listing/cost.ts`: the 1% a year for upkeep is gone from `buildCost`, its total and the line of assumptions. A home's page, its one-line take and Compare's "Monthly" read that total, so all three come down together: $333 a month on a $400,000 home. `CostBlock.tsx` draws one row fewer; `compare.ts` says "tax + insurance + HOA".
- `lang-words/homes.ts`: the row for "Upkeep reserve" removed, the four lines of assumptions said again without it in the four languages.
- `/demos/work-fields-v1`: a metro area's Work section three ways with the stored figures (Atlanta and Seattle, November 2026): as it is, a pie, and bars that say the share.
**Decisions**:
- A home's month and a place's month now count the same things: loan, property tax, insurance, HOA. Upkeep had been in a home's since phase D on the remote-buyer study; his word replaces it.
- Insurance stays in: a lender asks for it. Its rate (0.35% of the price) is low against published Georgia averages of $2,000 to $2,300 a year; 0.55% is proposed to him and NOT changed.
- The pie is not built in the app. The first three fields lie within six points of each other (21, 18, 15%; 18, 17, 15%), and seven slices need seven colours and a key. What a pie does give, the share of the whole, the bars can say too. He chooses.
**Issues**: the first drawing of the pie let the longest name run past the card, and "Everything else" was longer than its track in Seattle (19% against 18%): both mended before he sees it.
**Checks**: typecheck, lint, tests, unreachable all pass. Not seen on a phone or in the simulator.
**Next steps**: his word on the insurance rate, on the chart, and on an OTA (the change is in the app only).

## 2026-12-31 12:55 UTC — phase1597: small places draw small pictures, the whole feed is asked for once, an agent's lists are read once

**Objective**: the owner's 「还有别的性能问题吗」, then 「做」 to the four found.

**Shown first**:
- A cover's original is 1.1 MB in the middle of 24 filmed communities (0.5–2.3). It was drawn in the three tiles of "You may also like" (and fetched ahead for every community card swiped to: some 3.4 MB a card), Saved, Search's rows and the map's marks on iOS, Recent, the agent's clients and picks, messages.
- Of ~142 launches on the feed, 132 asked for the whole feed twice in the same moment. The second was `use-test-homes.ts`: 240 KB as sent, for 4 homes of 11 KB. An Explore page asked for it again as it opened (community 1.45 requests a page, its own small one among them; city 1.0).
- `/api/mobile/agent` was asked two or three times in half of an agent's opens: the role gate, the tabs and the screen each for itself. Films, clients and messages with it.
- `feed_ready` of an agent's phone (opens on Search since phase1500) said 5–225 s: the time until somebody went to the feed.

**Actions**:
- App: a cover is asked for at the size of its place — `coverWideUrl` for squares and rows, `coverCardUrl` for half a row, `coverThirdUrl` for "You may also like". A picture not in `community-covers` (a home's, a film's first frame) is as before.
- `/api/photo`: `cover` is 600×800 (was 420×560, soft beside the original on a 3x screen); `coverThird` is new. Each keeps the framing the original had in its place. `lib/photos/small.ts` keeps each cut in Next's data cache, under the original's `ETag` and the size: the CDN is emptied by every deploy, and a cover asked for after one took 0.4–0.9 s. `full` is not kept there.
- `/api/mobile/feed?places=0`: the homes alone. `lib/feed/whole-ask.ts`: the whole feed is one request for all who read it, and its answer is good for five minutes.
- `state/agent.ts`, `state/messages.ts`: `load` joins the read under way (`lib/one-ask.ts`); `reload`, after something was changed, never does.
- `feed_ready` is filed only for a launch that opens on the feed.

**Decisions**: five minutes, not each page: a place put on show is in "You may also like" up to five minutes late; the feed itself was never read again in a launch. The large tiles and a page's own head keep the original.

**Checks**: with production's data on the Mac, the homes alone are the four of the whole answer, and the answer an older app gets is the live one in every part. Small pictures: cut 0.2–0.6 s, kept 0.05–0.09 s, still there after the server was started again. Typecheck, lint, tests (mobile 1,823, web 3,794), unreachable files.

**Remaining**: whether the kept cuts outlive a deploy on Vercel is seen after this one; the app's part goes by OTA then.

## 2026-12-31 12:54 UTC — phase1596.1: OTA of the one Price card, to 1.3.0 and 1.2.0

**Actions**: phase1596's app part (25 files, one patch for both) laid on the newest update of each runtime, on the owner's 「好」.
- 1.3.0 build 44 (`41f0fa0a`): `ota/fdd346cc-7486-447b-bb78-553ee67c3f45`, on `89724919`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/b7046e93-32e5-4623-9807-d0df58ba7a46`, on `5e91ffbb`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/price-card-ota-2026-12-31/run.sh`, takes `W=<worktree>`; `files.txt` beside it is the list of files the patch may touch.

**Mended to the bases**: no `CommunityBody.tsx` there, so `priceTrend` is handed over in `app/community/[slug].tsx`; no `lib/gesture/row-touch`, so the line has none (it is for the card's drawer, which is off); no Android status backing.

**Checks of older work changed**, because this replaces what they asked for: the price slider's ends (the slider itself is still asked for: Compare has it), and a metro area's price by county, asked for in Compare now and not in its page's Price.

**Checked**: a rehearsal on each first; typecheck, tests (1,782 and 1,775), fingerprint, the update expected live was live, production's address alone in the bundle; the update server gives both new ones out. The 1.3.0 bundle was walked in a simulator against production before it was published: Windward with a drag and the ZIP code, Alpharetta with a price typed, Greater Phoenix. Not seen: a real phone, the 1.2.0 bundle.

**Remaining**, the owner's word: the insurance rate and the 1% upkeep on a home's page (the entry of phase1596).

## 2026-12-31 12:44 UTC — phase1596: one Price card on a community's, a city's and a metro area's page, with a price history a finger is drawn along and a calculator of three boxes

**Objective**: the app's half of the owner's 「3a」. His first words: 「有些只有一个数字 有些是数字和每月支出和计算机 我想统一这一个部分 计算部分感觉有点太长了 你参考redfin做的更小巧一点」, then 「价格走势截图不好看也不好用 能不能做成可以拖拽的看历史的动态的价格走势？」

**Actions**:
- `PriceSection` (`components/community/ExploreSections.tsx`) is the one card, fed a `PriceView` by each level's `sections.ts`: the figure, the line, the month.
- `PriceTrend.tsx` and `lib/place/price-trend.ts`: "Sold here" beside the ZIP code where the community has its own line; 1Y / 5Y / 10Y / All; the metro area (the U.S. for a metro area) dashed from the same start. A finger along it reads the month, the price, the rise since the left edge and how many sales that is of.
- `PaymentCalculator.tsx`: price, down payment and rate in three typed boxes, the sliders gone. A down payment over 100 is dollars.
- A metro area has a month to pay now, by its own property tax: `pnpm area:costs` was run for the 105 that had none, so all 107 have it.
- Put right on the way: "by county" stood over sections with no county in them; one sale was "What homes here sold for".

**Decisions**:
- The bars of a metro area's counties and the dots of a city's peers in Price give way to the line, as the page he chose from said.
- At rest a Zillow line says how much it rose and no price: beside the card's figure, which is of another source, a second price for today reads as a mistake. Held, it says it.
- A drag that begins sideways is the line's; one that begins up or down scrolls the page, and a finger that rests on it for 180 ms has it either way.

**Found by running it, and not by tests** (a simulator of its own, the 1.3.0 build, production's answers):
- The price box printed "$900,0…": the width of a digit was guessed. The box now has the room that is left, and $1,250,000 fits.
- The city's page did not move up for the keyboard, which covered the calculator; it has been so since phase1551. A community's has moved since phase1540. All three do now.
- "100000%" while a down payment was typed in dollars; HOA $120 in the calculator and $115 further down the same page.

**Checks**: `pnpm check` (web 3,789 tests, app 1,813). By touch: Windward, Crabapple Parc (basic), Alpharetta, Jasper, Greater Phoenix; both sources, 5Y and All, a drag each way, a scroll begun on the line, typing on a community's and a city's page, Chinese. Not seen: a real phone, Android, Korean, Spanish, Vietnamese, a phone narrower than 402 pt.

**Live**, the server's half (`ac588490d`): migration pushed, 3,621 lines written in 227 s, the public key reads none of them. Past the CDN, before and after: Windward 0.39 s and 0.39, Crabapple Parc 0.21 and 0.22, Alpharetta 0.34 and 0.36, Jasper 0.33 and 0.35, Greater Atlanta 0.44 and 0.44, Greater Phoenix 0.25 and 0.26; each 1 to 2 KB larger as sent.

**Remaining**:
- Insurance is 0.35% of the price a year everywhere (`DEFAULT_INSURANCE_RATE`): $1,400 for a $400K home, where published averages for Georgia are about $2,000 to $2,300 for $300K of cover. A home's own page uses the same rate, so changing it changes every month in the app: the owner's word.
- A home's own page still counts 1% upkeep in its month, against his 「不算」 for a place's.
- No OTA yet; the bases have no `useRowTouch`.

## 2026-12-31 12:34 UTC — phase1595.1: OTA of Saved in one read, to 1.3.0 and 1.2.0

**Actions**: phase1595's app part (4 files, one patch for both) laid on the newest update of each runtime.
- 1.3.0 build 44 (`41f0fa0a`): `ota/89724919-9913-4803-9925-eb869ce1e9cc`, on `6d30e6eb`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/5e91ffbb-56eb-4594-9545-d508cbac1b96`, on `74675e04`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/saved-in-one-read-ota-2026-12-31/run.sh`, takes `W=<worktree>`.

**Checked**:
- Each base: typecheck, its tests (1,764 and 1,757), fingerprint, the update expected live was live, production's address alone in the bundle. The update server gives both new ones out.
- In a simulator of its own, the 1.3.0 build with the 44 bundle against production, 12 saves put in its storage (9 communities, 2 homes, 1 id that is no place): 11 rows came back whole (name, place, price, figures, photograph), the twelfth was not kept. The Saved page itself was not seen: signed out it shows its sign-in words. How a row is drawn is not changed. Not seen on a real phone, nor the 36 bundle.

**Live**, for 11 communities:
- One request in place of 11: 0.2 s, where the 11 pages asked for at once took 2.2 s until the last was in; 356 KB → 10.6 KB. The same 11 rows.
- A city's and a metro area's page: 0.6–1.0 s when the server makes it, 0.08–0.27 s when the CDN has it.

**Remaining**: a phone still on an older update asks as before until its app is closed and opened again.

## 2026-12-31 12:32 UTC — phase1594.1: the signed photograph in an agent's own film, The View at Shiloh Ridge, is replaced

**Objective**: phase1594 left one film with the owner: the Spotlight of The View at Shiloh Ridge played a photograph signed "© 2021 Spiff Carner". His word, 2026-12-31: 「好」. That film only; no other agent's film is touched.

**Film**: its shot of Lazy Labrador Coffee House now shows the café's side wall, with its sign and two red chairs, from Google's pictures of the café. No unsigned picture of the porch was found (Google's other one is by the same photographer; the café's own site has one, with a person and a dog in the middle), so the sentence said over it changes with it: "Rocking chairs line Lazy Labrador Coffee House ahead of Marietta Square Market." is now "Red chairs sit outside Lazy Labrador Coffee House ahead of Marietta Square Market.", in the same voice.

**Compared before it went on show**, old cut against new: the same length; the other 22 shots and the end card the same, frame by frame; the sound the same but for that sentence and the end card, which is silent now as on every film since phase678.

**How**: `pnpm tour <slug> … --steps assemble` on a live Spotlight puts its new cut in front of buyers at once. This one was made beside the cut on show and compared, and `agent_films.assembly_id` moved after that. The old cut and its video are kept: going back is that one column (`0d8fb974`).

**Three things the steps as they are would have changed in the agent's film**, held off by hand:
- The end card is drawn from the agent's profile as it is today. A phone number has been added to it since, and the first try carried it; that try was never on show and is deleted. The card says what it said.
- In a community's film a ready Seedance clip of a photograph takes the shot's place whatever engine the shot names (`clip_files.clip_for_shot`). One of this film's photographs has had such a clip made since, for another film.
- Four of its clips had been made again at other lengths for other films. They are made again at this film's own, beside the others' (a file for each length, phase1311).

**Library**: the signed photograph is refused for every film and page.

**Checked live**: the watch page, the community's page and the phone's feed answer with the new cut (`292ca05f`); the photograph's credit is the new photographer's.

**Money**: about ten cents.

**Left**: the first two of the three would meet any agent's live film that is cut again. A step that changes one picture of a live Spotlight and nothing else is not built.

## 2026-12-31 12:28 UTC — phase1596: what homes have cost, month by month, is kept for every place and sent with its page

**Objective**: the owner's 「3a」 to phase1591 and phase1591.1: the price history a finger is drawn along (③) over the calculator of three boxes (A), one Price card at every level. This is the half the server does; the app's is the next entry. An app from before it leaves the new field unread.

**Actions**:
- `supabase/migrations/20261231170000_home_prices.sql`: `home_prices`, a row a place (`zip:30004`, `city:ga/alpharetta`, `area:<cbsa>`, `community:<id>`, `us`): the first month, a price a month, and the row it is drawn beside. RLS on, no policy: only the server reads it. `home_price_lines` is a row with the one beside it.
- `scripts/admin/build-home-prices.ts` (`pnpm --filter @percho/web home:prices`), Saturdays at 05:38 (`com.percho.home-prices.plist`). Zillow's three public files give a line to ZIP codes, cities and metro areas; a community's own is from what sold in it, FMLS closed sales since 2012 by the rule its page's figures follow (`salesByCommunity`).
- `replicateProperties` (`lib/mls/bridge-client.ts`): the feed's bulk door gives 2,000 rows a request where the usual one gives 200.
- `priceTrend` in the answer of a community, a city and a metro area (`packages/shared/src/price-trend.ts`), read beside the page's other reads.

**Decisions**:
- A month of a community's own line is the middle price of the twelve months up to it, reaching back to twenty-four until there are ten sales. The newest month needs ten; an earlier one five (owner, 2026-12-30: 「4、5个也是真实的」). A break ends the line, and one of under 25 months is not sent.
- Every line ends in Zillow's newest month, so the two that are drawn together end together.
- A run that finds far fewer lines than there are (`LEAST`) writes nothing: a file that has changed its shape must not take the lines off the pages.
- Medians only are stored: no sale's own price, date or address.
- A section whose figures are the larger place's (`wholeOf`) has no line of its own.

**Found**:
- Not "some hours" as phase1591.1 had it: 1,203,975 sales are read in 157 s, the whole run is 224 s.
- Lines: 206 ZIP codes of 209, 254 cities of 267, 105 metro areas of 107, 3,055 communities, of which 768 of the 884 with a film (that entry said 829; the rest are new since 2023, or are part of a larger place, or have too few).
- The line's end against the card's median: the middle community is 1.7% off, one in twenty over 10.7%. They are two windows: the card's is a year or two to today, the line's a year to the end of November.
- `pnpm area:costs` had been run for Atlanta and Seattle alone, so a metro area's month would have used 0.85% of the price for tax everywhere; Phoenix's is 0.40%, Dallas's 1.44%, Chicago's 1.90%. 71 areas have theirs now. The Census reader's service stops at about 70 in a row and says how long to wait; the other 36 follow.

**Checks**: `pnpm check` (web 3,786 tests, app 1,808). The job without `--apply`.

**Next steps**: push the migration, run the job, read the live answers and their time, load the job; then the app's half.

## 2026-12-31 12:28 UTC — phase1595: Saved asks for all its places at once, and a city's and a metro area's page are kept by the CDN

**Objective**: the owner's 「好」 to the two that phase1593.1 found and left.

**Shown first**: the bursts of `/api/mobile/community/<id>` are Saved. In `request_timings` each is 11 of them with 2 `/listing/<id>`, in the second of a launch (`areas`, `picks`, `agent` and the feed beside them), and the one person with 11 communities and 2 homes saved is the owner. `state/saved-rows.ts` read each save's whole page to write its name, place, price and photograph.

**Actions**:
- `GET /api/mobile/communities?ids=` (24 at most, `lib/communities/summaries.ts`): what Saved writes of a community and no more. An id not answered has no page any more; a read that fails is a 500, so that nothing is taken for gone by mistake.
- Homes are read from `/api/mobile/listings?ids=`, which was there since phase119 and had no caller left. Its photograph is now the enhanced one where there is one, as on the home's page.
- `state/saved-rows.ts` asks once a kind. "Retry" on one row tries every row that failed: they now fail together.
- `/api/mobile/city/<slug>` and `/api/mobile/area/<slug>` send the header a community's page has had since phase465 (kept 60 s, given out for 120 more while it is asked again).

**Checks**: 126 communities (all 27 that anybody has saved, 30 filmed, 30 basic, 20 not `active`, 20 others) and 14 homes, the new answers against each one's page: none different, 2 gone in both. 24 communities in 0.10–0.17 s on the Mac. Typecheck, lint, tests, unreachable files.

**Decisions**: the same minute for all three levels, not longer. Of the last week's 477 requests for a metro area's page 86% came within three minutes of the one before; ten minutes would make it 92%, and a page put right would be seen late for longer.

**Remaining**: the app's part goes by OTA once this is live.

## 2026-12-31 12:21 UTC — phase1593.1: OTA of the light feed and the pages' own translations, to 1.3.0 and 1.2.0; what it measures live

**Actions**: phase1593's app part laid on the newest update of each runtime; one patch for both, 41 files. What the bases lack was mended by hand: no card page (`CardPage.tsx`, the drawer's tap target), and a city's card still has its chapters.
- 1.3.0 build 44 (`41f0fa0a`): `ota/6d30e6eb-2bba-4888-ad43-df05ba42659d`, on `9a0cfa3d`.
- 1.2.0 build 36 (`18e8bc6a`): `ota/74675e04-01e2-495e-ad9b-a1322f28f567`, on `6c9705b1`.
- **NEXT BASES: these two tags.** Script: `~/.config/percho/session-notes/light-feed-ota-2026-12-31/run.sh`, takes `W=<worktree>`.
- `community_own_places` was pushed right after the merge; the feed sends `filmTags` for 277 communities.

**Checked**:
- Each base: typecheck, its tests (1,759 and 1,752), fingerprint, the update expected live was live, production's address alone in the bundle. The update server gives both new ones out.
- In a simulator of its own, the 1.3.0 build with the 44 bundle against production, in Chinese: the first card, two swipes and a card opened by link each had their place, Chinese subtitles and photographer when looked at, the second swipe within half a second; the place label pauses the film as the rest of it does; Explore of a community, a city and Greater Atlanta in Chinese throughout. In English: two cards and a community. Not seen on a real phone, nor on a slow line, nor the 36 bundle.

**Live**, past the CDN:
- Feed: 7.0 MB → 1.8, 1.72 MB → 0.26 as sent; first byte 1.5 s → 0.9–1.2. From the CDN 0.12–0.15 s.
- One film's words: 7 KB, 0.39 s from the server, 0.09 s from the CDN.
- A community's page in Chinese is 1.2 KB larger as sent, a city's 4 KB; 0.02–0.1 s longer. In place of 8.4 MB at each launch.
- The room the feed has under the CDN's 10 MB is now some 4,000 films more, from about 400.

**Found, not changed**:
- `/api/mobile/community/<id>` is asked for 10 to 25 at once within one second (12:00:16, 12:13:04 UTC) and each then takes 2–4 s, against 0.2–0.6 s alone. Before this deploy as well as after. Saved asks for each of its places one by one (`state/saved-rows.ts`), which would do that; not proven to be it.
- A city's and a metro area's page send no `Cache-Control`, so the CDN keeps neither.

## 2026-12-31 12:11 UTC — phase1593: a film's words and a page's translation are asked for one at a time

**Objective**: the owner's 「做」 to the two that phase1590 left: the feed without what is drawn over its films, and a language without every line of every page; and in the same update of the app, the place label is no longer a link.

**What was sent for nothing**:
- The feed carried the subtitles, places and photograph credits of all 889 films, 5 of its 7 MB, for the dozen a buyer plays.
- A phone in another language was sent that whole language at each launch: 8.4 MB in Chinese, 9.3 in Spanish, 10.1 in Vietnamese (over the CDN's 10 MB, so never kept there). 7.98 s at the median over the last day.

**Actions**:
- `words=0` on the feed, which the app now sends: no card has `subtitles`, `tourSegments` or `frameCredits`. `GET /api/mobile/film/<Stream id>[?lang=]` has them for one film; `useFilmWords` asks as the card is mounted, one card before it is in front, and holds them for the launch. By the film's id and not the place's: a cut again is another film.
- `?lang=` on a community's, a city's and a metro area's page and on both "around" answers: the answer carries `inLang`, its own lines and its film's subtitles. The phone keeps those of the pages it has opened, and drops the dictionary it had stored.
- `GET /api/mobile/lang/<lang>` and the feed without `words` stay as they were, for the apps already out.
- `filmTags` on a card. The score reads a neighbourhood's golf course, lake or trail off the places in its film, and would have lost it for 205 of 889. The view `community_own_places` (`20261231160000`, for the service role alone) has the names without the shot lists they are in.
- The place label on a film is a label: `placeTapTarget`, the feed's answer to it and Search's pin for a place are deleted.
- `/api/health` asks for the feed as the app now does. **`feed_ms` is a third measure from here.**

**Checks**, on the same data:
- The feed as an older app asks for it: the same answer, compared whole, from main and from this. Five more ways of asking, the same.
- 71 films by the new address against the feed's fields: 71 the same, and their Chinese subtitles.
- 90 answers in Chinese (26 communities and 18 cities with what is around each, two metro areas), every line in them, against the old dictionary: 29,524 the same, none different. (Seven were, at first: a kind of place and "in Washington" are now the app's own words, and the regions' names come with the city's answer.)
- What the score reads of each community, 889 of 889 the same from the light feed.
- In-process on the Mac: 7.0 MB → 1.8, 11.8 MB from the database → 4.3, about 0.9 s → 0.55. A film's words are 7 KB. A page's lines are 3–12 KB.
- Typecheck, lint, tests, unreachable files.

**Decisions**:
- A card can be in front before its words are: it plays with a plain bar until they come (from the CDN, or for the first to ask from the server). Read with the feed they would be there at once, and every launch pays for all of them.
- A page whose translations cannot be read is sent in English rather than not at all.

**Remaining**: the update of the app itself, after this is live. The two old addresses can go when no app from before this asks for them; `request_timings` says when.

## 2026-12-31 12:02 UTC — phase1594: a picture with a photographer's name or another firm's mark on it is not used, and the 23 on show are replaced

**Objective**: the owner on the three things phase1583 left with him, 2026-12-31: 「发紫我没看出来不用管 / 换掉这些署名的照片 / 好」. The lilac cast is left as it is and its page needs no answer; the names go, and none is used from now on; the two homes move to Vickery Lake.

**Films**: 23 photographs in 33 films (21 communities, 12 cities; 34 shots) replaced by others of the same place, each looked at in the finished cut. Every line, its voice and every other picture are as they were.

**Pipeline**:
- `tag` asks one thing more of a photograph: whose the words on it are (`SIGNED_RULES`). A photographer's name, a ©, an account, a web address, another firm's logo: refused for every film and page (`ai_tags.signed`), and never handed to the job that paints words out. An upload is its uploader's to show.
- A phone's own stamp ("Galaxy S24") and the place's own name are no signature. That is decided in code: named as exceptions in the prompt, the model reported them more often (3 of 18, twice, against none).
- Two films passed in the same minute with the same new photograph no longer stop on the clip's row being there already (Sibley Forest did).

**Tried first**, nothing written: 33 of 33 signed pictures found and none of 18 others, twice. The tagger's other answers moved no more than between two runs of the old prompt (160 pictures); on the owner's 513 marked photographs 88% agree, 86% before.

**Library**: its 1,112 pictures with words on them were asked the same. 206 are refused; the rest are noted as asked, so the pipeline asks none again. Fourteen the model called marks are none on a look (a school district on its own school, a city on its own office). 25 small places are without a photograph until theirs are fetched again. One of the 206 stood on 38 basic cards, first on four of them: the film's new picture of the same place is there now. The Mac's own text reader went over 12,821 pictures of films, free: one more firm's mark, on an old preview nobody is shown, refused too; no other a buyer sees.

**Vickery**: phase1583 said the two homes had been filed there by hand. They had not: every FMLS name that begins with "Vickery" was counted as part of Vickery. `community-fmls-names.json` now has `neighbours`, names another community goes by. Vickery's figures were made again at once, with the weekly job's own code on the sales with "Vickery" in the name: 91 sales to 84, the middle price $1.042M to $1.06M, nothing of it said in the film. The weekly job keeps to the rule from now on.

**Issues**: Austell's one clip was claimed at 11:31:43 and the claim's answer was lost in the database's stall of that minute; the worker's own sweep put it back after thirty minutes. The page had said free of charge: it came to about $2.50, $1 of it Google's pictures.

**Left as they are**: agents' own films (The View at Shiloh Ridge plays one signed "© 2021 Spiff Carner"). A photograph refused after a basic card was made stays on the card, since the card's read does not look at that; none does today.

## 2026-12-31 11:53 UTC — phase1591.1: a price history a finger can be drawn along (`/demos/price-section-v2`), and what each source can give; nothing in the app is changed

**Objective**: the owner, of the small line in Explore's Price: 「价格走势截图不好看也不好用 能不能做成可以拖拽的看历史的动态的价格走势？ 数据源能实时提供这个吗？」

**Found**:
- The line on phones is 11 points, one a year, and the CITY's for all but two communities. Its file (`scripts/admin/data/zhvi-ga.json`) ends at September 2026, was last made on 2026-11-15 and is made by hand: no job renews it. Georgia only.
- Zillow's public files (ZHVI, free, to be named on the page) have every month since 2000 for ZIP codes, cities and metro areas, renewed in the middle of the month for the month before (the present ones: 16 December, to November). By ZIP or city there is a line for 19,335 of the 19,363 communities with a card, 245 of 254 cities, 105 of 107 metro areas.
- FMLS has closed sales from 2012. Windward's 2,333 were read in four seconds. The middle price of the twelve months before each month is a steady line and ends at $899K, where its card says $900K; by the quarter it jumps (2025 Q4: $1.27M). 829 of 884 filmed communities and about 3,075 basic ones have ten sales in two years, which I take as the least to draw one from.
- Nothing is live as a share price is: a figure is new when a home closes. A day is the soonest.

**Actions**: `apps/web/public/demos/price-section-v2/index.html`, static, the five places of v1, real months. Three ways: ① ten years, no buttons; ② 1Y / 5Y / 10Y / All, with the metro area (or the U.S.) in a dashed line from the same start; ③ the same and "Sold here" beside the ZIP code where the community has the sales. The month below is v1's A.

**Decisions**:
- A line of another source than the figure above it (Zillow under Realtor.com's or FMLS's median) says only how much it rose until a finger is on it: two prices for today, $476K and $435K at Phoenix, read as a mistake. "Sold here" is of the figure's own source and says its price.
- A community's own line is drawn smoothed, its ends as they are; what is read under the finger is the figure itself. The page says so.
- The dots of a city's and a metro area's peers give way to the line, so that every level has the same card.
- Sales are shown as medians only, no home's own price or address.

**Checks**: a finger dragged along each of the three at 393 wide, let go, the ranges, the two sources, the five places; no script error, nothing past the edge. Heights at Windward: ① 401, ② 485, ③ 523, on phones today 648.

**Next steps**: his number, and v1's letter. The build then needs: a table of monthly values by ZIP, city and metro area with a monthly job; the community's own line from the weekly `community:facts` job, or a daily one; the sales from 2012 read once (about 1.2 million rows, some hours at the feed's hourly limit); the drag made as the page's slider is (`components/community/Slider.tsx`), so that it keeps neither the page's scroll nor the way back.

## 2026-12-31 11:39 UTC — phase1592: the basic cards of a view of the map are found by where they are, not by reading all of them

**Objective**: the owner: 「地图上拉近看不到基础卡那些地方了」. Zoomed in on the Search map, the small green dots of the places with a basic card were gone.

**Found**:
- `request_timings`, 11:24:36-11:26:27 UTC, one phone panning and zooming: `/api/mobile/map/basic` took 20-39 s a request, two of them 500; 59 of its 101 calls that hour were over 5 s. `/api/mobile/map`, the places with a film, answered in 15-90 ms, so those showed and the basic ones did not. The app drops an answer when a later request has begun, so while a finger moves a slow one is never drawn.
- Each rest of the map read every basic community, 18,479 of them, and threw away all but those in view: `communities.lat` and `lng` are numeric, `cities` and `metro_areas` double precision, and Postgres hands a condition into the parts of a union only where the column is of one type in all of them. The night's batch had taken the communities from about 5,000 to 18,479, and the read with them.
- That the pile-up is what slowed the rest of the database in those two minutes (messages, community, events were over 5 s too) is likely and not shown: other work was running.

**Actions**: `20261231140000_basic_card_places_by_point.sql`: the view as it was, a community's point cast to double precision, an index over the two, and an `analyze` (an index over an expression has no statistics until then). No code and no app change.

**Checks**: the old and the new against the live database in one block that ends in an error, so nothing was kept. Warm, by the width of the view in degrees:

| view | was | is |
|---|---|---|
| 0.09 (a few neighborhoods) | 274 ms | 5 ms |
| 0.20 | 265 ms | 48 ms |
| 0.40 | 263 ms | 74 ms |
| 0.90 (metro Atlanta) | 272 ms | 178 ms |

**Decisions**: the casts alone were tried first and gained nothing: the condition went down, but every photo row was still walked.

**Live** (migration applied 11:40 UTC, no app update): `request_timings` for the route, median and worst: 22.6 s and 38.9 s in the fault, 0.39 s and 2.4 s in the quiet minutes after it, 0.38 s and 0.50 s after the fix. Then sixteen new views at a phone's pace, 0.6 s apart: all answered, median 0.31 s, worst 0.51 s, as measured on this Mac. What is left of it is the photographs' read and the way there and back. Not repeated under a load like that of 11:25.

**Remaining**: a view of the whole metro area still sorts the 13,700 communities in it to bring back 150. A typed search reads the same view by its letters and is as it was.

## 2026-12-31 11:36 UTC — phase1590: the phone's feed asks at once for what it asked for in turn

**Objective**: the owner's 「查feed变慢的原因」, then 「做」 to the first of two steps: the server alone, no update of the app, the same cards. And 「你说的是左上角的地点链接吗？我感觉没人会用 … 我们可以干掉它」.

**What made it slow** (`site_checks.feed_ms`: 0.8 s on 12-17 with 146 films, 1.4 s on 12-26 with 590, 2.2 s on 12-31 with 884; the phone's own request 3.4–4.1 s to its first byte):
- Every ready cut was read to find the newest of each community, 3,187 for 889 films, in four pages one after another; and all 392 cuts of 88 cities with their shot lists. A batch of retellings made the feed slower though no film was added.
- Five reads stood in a row: the cuts, their shot lists, each place's point on the map, the communities, their homes.
- Two requests named all 884 communities in one address and were refused (400), and nobody saw it: a place's category, and the counts of places. Neither has reached a card since the 600th film or so.
- Of each community's profile the whole document was read, 8.9 MB, for eleven parts of it.

**Actions**:
- `20261231123000_cuts_in_use.sql` (pushed before this): views `community_cuts_in_use` and `city_cuts_in_use`, for the service role alone.
- `20261231150000_community_cut_shots.sql`, after the first of it was live: a shot goes to the feed without the pipeline's own fields (what was asked of the engine, what is said over it, how it is framed), half of all the feed read. And of a city's profile and page data only what its card is made of.
- `fetchFilmCuts` is a step of its own: it names the filmed communities, so the route reads their rows, homes and Spotlights' agents beside the shot lists.
- `CARD_COLUMNS` reads the card's parts of a profile (`cardProfileSchema`; a test holds the two together).
- The points and categories of places are gone from the feed: `fillSegmentPoints` is deleted, the category is joined for a page only.
- `/api/health` asks for what a phone asks for. It asked for stage 0, which has no communities. **`feed_ms` before and after this are two different measures.**
- `fetchVerticalVideoCommunityIds` no longer reads every shot list for a list of ids.

**Checks**: the old route and the new one run on the same data in seven ways of asking (the phone's, stage 0, a city, a community, a page without `videosOnly`, the dev sampler, a place there is not): the same cards in the same order with the same contents, but for `poiId`, `bucket`, `lat` and `lng` of a film's places. On the Mac 2.6–2.8 s → 1.0–1.1 s, 75 requests → 38, 29.7 MB from the database → 11.8, the processor 890 ms → 355, the answer 8.0 MB → 7.0. Live, asked past the CDN: 3.4–4.1 s to the first byte → 1.5–2.0 (2.3–3.2 with the first part alone); as the server counts it (`request_timings`), a median of 3.7 s → 1.7. Not run: a request with listings, which needs a session outside the server; the app sends `listings=0`. Typecheck, lint, tests, unreachable files.

**Decisions**:
- The label at the top left keeps the place's name. On a city's card a tap opened the map on the place; it opens it on the city now, as a community's has since phase812. The way to tap it goes with the app's next update.
- The counts of places are not brought back: the app draws neither of the two things they were for.

**Issues**: right after the first views were pushed, the site did not answer at 11:25 and 11:26 UTC. Not the views: from 11:24:36 to 11:26:27 the Search map asked 60 times for the basic cards of a view, and each request read all 18,479 of them, 800 MB of the database's memory. Mended at 11:40 (phase1592). At 11:32 the database stood still once more for some ten seconds with eight film boards being worked at once on the Mac; why is not shown.

**Remaining**: the answer is 7.0 MB and the CDN keeps none over 10 MB: about 400 more films. Subtitles, places and credits are 5 MB of it and only the card about to play needs them; that is the second step and needs an update of the app. `/api/mobile/lang/<lang>` is at the same line and one language is over it: Vietnamese is 10.1 MB and never kept, so every launch in it waits 3.5–8 s and has 49,000 rows read; Spanish is 9.3 MB, Chinese 8.4. 47,000 lines of every page there is are most of it.

## 2026-12-31 11:34 UTC — phase1591: four ways to draw Explore's Price, one card for every level (`/demos/price-section-v1`); nothing in the app is changed

**Objective**: the owner, with Redfin's payment calculator beside it: 「你查查所有卡片 包括基础和视频 explore里关于price的部分 我看有些只有一个数字 有些是数字和每月支出和计算机 我想统一这一个部分 计算部分感觉有点太长了 你参考redfin做的更小巧一点」, then 「给我几个demo方案」.

**Found** (read-only: the app's own `priceSection`, `cityPrice` and `areaPrice` over every place with a card):
- Communities: 884 with a film and 18,479 basic, all but two with the calculator. Cities: 88 and 166, the calculator on all but seven that have no price. Metro areas: 2 and 105, none with a calculator, 63 of them one figure and nothing else. The form follows the level, not film or basic.
- Those 63 say "by county" at the head's right with no county under it (`FigureSection` in `AreaSections.tsx` always says so).
- About 2,900 basic communities show one figure, most of them from one sale, under "What homes here sold for".
- The price slider's ends say "lowest sold" and "highest"; from five sales up they are the 10th and the 90th sale in a hundred (`span` in `lib/fmls-stats/facts.ts`), so neither is.
- A home's own page (`buildCost`) counts 1% a year of upkeep in its month; a community's does not (his 「不算」, phase1540).
- Insurance is 0.35% of the price everywhere: about $1,410 a year at Greater Atlanta's median, where the area's stored average premium is $2,961. Not checked whether the two are of the same home.

**Actions**: `apps/web/public/demos/price-section-v1/index.html`, static, live figures of five places (Windward, Cavender Creek with its one sale, Alpharetta, Greater Atlanta, Greater Phoenix) and a calculator that works. Today's card, then A three boxes in a row, B Redfin's rows and two by two with a 15-year loan, C a sentence whose figures can be changed, D three boxes with one slider between them.

**Decisions**:
- The four share an upper half: the figure, then one row (the value line, or a dot a city or county). They differ in the calculator alone, so that he chooses one thing.
- A metro area has a month in all four, at its own tax rate (Phoenix 0.40%, Census, against the flat 0.85%). It had none because the drawing he passed in phase1551 had none; his word now is one form.
- A down payment over 100 is read as dollars, so one box takes both.

**Checks**: driven in a headless Chrome at 393 and 1,240 wide: a price, a down payment in dollars, a rate, the 15-year loan, D's first and second tap and its slider. No script error, nothing past the edge at 393. Heights at Windward: today 648, A 327, B 428, C 271, D 363.

**Next steps**: his letter. Then the build: one Price card for the three levels, `pnpm area:costs` for the 105 areas without a tax rate (free), the wrong words above put right, and whether a home's page follows.

## 2026-12-31 11:08 UTC — phase1587.1: OTA of the ringed mark that opens on the Search map, to 1.3.0 and 1.2.0

**Objective**: the owner's 「ota」, to the question whether phase1587 should go to phones now.

**Actions**: phase1587's app change, one file (`search.tsx`), one patch for both bases, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `89ec5241-6d28-4eba-ac46-ed297f971f33` | `9a0cfa3d-7e73-43b6-82f3-777689471fe2` |
| 36 | 1.2.0 (`18e8bc6a`) | `3dd180fd-de7f-4ec2-b747-560a7183e06e` | `6c9705b1-fec9-43c1-9c53-9f8658aa9cd1` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/ringed-mark-ota-2026-12-31/` (`run.sh`, `patch.diff`). Every "not lost" check is kept, phase1586's added; the worktree is now given to it (`W=…`), so the two runtimes can be rehearsed at once.

**Decisions**: his 「ota」 answered the second of two questions. The first, whether a search's marks should open at the first tap, stays open; what went out is the version recommended to him: card first, the ringed mark opens.

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,753 and 1,746), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. Asked after as a phone asks, production serves each runtime the new update. **Not seen**: these two bundles on a screen, a real phone; phase1587 was walked in a simulator from main's code.

## 2026-12-31 11:02 UTC — phase1589.1: the bands are cut off the 96 stored photographs that had them

**Objective**: the owner's 「好」, with all 96 before him as they were and as cut.
**Actions**: every listing photograph of the basic cards was read (29,356): 98 had plain bands, one of them put right and one taken off with phase1589. The other 96 are cut by `frameOf` and stored at a new path (`…-cut.jpg`), 46 of them the picture their card shows. The files as they were are kept, and their paths are in `~/.config/percho/session-notes/basic-cards-facts-2026-12-30/unframe-before.json`; the script is `unframe.mts` there.
**Checks**: 97 rows on a new path; the covers of 60 of the places loaded from production, 38 of them cut ones.
**Remaining**: Wildwood Park's cover is a collage of four pictures, not one photograph.

## 2026-12-31 05:32 UTC — phase1589: the basic cards' batches are done, and the last names of the KW list

**Objective**: what was owed at the end of the batches: the photographs finished, the 27 names of the KW list with no row and the 3 with no sales; coverage counted.

**The batches, final**:
- Photographs: 6,870 communities made on 2026-12-30 from 15:30 PST on, none left over; about half with photographs of their own, half with landmarks near by. $9.00 on Gemini.
- Research: 1,274 of 1,274 communities asked, 6,445 facts, 17 places with none, none failed; the Codex week at 71%, other sessions' use included. 1,325 pages built.
- By sales of two years: a card for 76.5% of all FMLS sales (85.6% of those that name a community), facts for 36.4%. The KW list: a card for 576 of 583 (98.8%), a film for 262, research on 569 and the last 6 being asked.

**The 30 names**: 8 are communities Percho has under another spelling (Boxwood Manor is Boxtree Manor, Chestire is Cheshire Estates, …). 12 got a row, made as `card:rows` makes one (`~/.config/percho/session-notes/basic-cards-facts-2026-12-30/kw-last-rows.mts`). 3 had a row and no sales; Kings Ridge Estate has 3, filed one letter off. 7 are found nowhere, or stand beside a like name that may be the same place: Plymouth, Milstone Parc, States, Ashely Glen, Northridge Common, Primrose Park, Gates Hamilton. Vivian is to be asked.

**Actions**:
- `community-fmls-names.json`: the feed's names for Kings Ridge Estate, Boxtree Manor and Viewpoint West.
- `card:photos`: a place asked for by name is made though nothing sold there; a place with no name in the feed is no longer taken for another such place (six had been given one community's photographs for some minutes; made again).
- `lib/basic-cards/frame.ts`: the plain white or black bands an older gallery pads a photograph with are cut before it is stored.

**Issues**: 51 of the 11,474 stored first photographs have such bands. They are not cut yet: more than twenty go to the owner first.
**Learnings**: a photograph is served for a year from its address; one that is changed needs a new path, not the same file written over.

## 2026-12-31 04:53 UTC — phase1588: a community's cover follows its film, and a drawing is no photograph; and the last look at the older films

**Objective**: the end of the older films, on the owner's 「你来审核就行」; and 「是管线里缺少的步骤吗 如果是记得在管线里改好」 for what the look brought up.

**Films**: the $8 question of phase1583's entry was not asked. The Mac's own text reading, the agents' captions, the place each home stands at and the eye did it free.
- 18 cut again (17 communities, Atlanta), each changed shot looked at in the finished cut: 23 photographs replaced, 9 kept under the name of the place they show, one line of Riverbrooke's put right ("Riverbrooke’s got its own fenced dog park": it is the county's, 0.6 mile off, and a picture under the wrong name had put it there).
- 50 names in 38 films put right in the cut's own data, without a render.
- With phase1583's that is **325 films on show cut again** (299 communities, 26 cities), and 78 names put right without a render.
- 29 more covers chosen again since phase1583's 86, 115 in all. The last fifteen by eye: Red Oak Park's was Marietta Square, New Talley Station's downtown Decatur, Waterhaven's an architect's drawing.

**Library**: 28 pictures refused, none on show. 157 marked `ai_tags.elsewhere`, which keeps them from being planned as the community's own; they were not moved to the place they show, where they would spread into other films.

**Pipeline**:
- **A cover follows the film** (`coverFollowsFilm`, called by `film-review live`). A cover is a copy of a photograph, made once; when that photograph was refused or left the film, the copy stayed on the community's card. Now, once a film is on show, a cover that is none of its photographs is chosen again from them. They are told by the file's fingerprint in Storage (`info().etag`), the same for a file and its copy. A city's and a metro area's card reads its picture from the film itself, so there is nothing to do there.
- **With no shot fit for a cover, the first of the community's own is taken**, and the film's first only where it has none. It had been the film's first, whatever it showed.
- **A picture described as a drawing is not shown** (`DRAWING` in `isNoPicture`): films of all three levels, the page's tiles and the Photos wall. Only the file's name had told it. A `same` entry under the three plan tracks.

**Checked**:
- The drawing rule on all 13,010 pictures on show: one caught, a drawing, in Roswell's inner preview record, which no buyer sees. On 11,793 descriptions kept here: 86 caught, each read, all drawings; 43 of them passed as photographs until now, 25 scored 0.8 and more.
- The cover rule on the 31 communities whose cover was in doubt: the two it changed are the two shots chosen by eye.
- `pnpm check`.

**Issues**:
- A picture with "AI-generated content" written in its corner still passes, and the step that takes words out would paint that out. The step has to read the words first; that waits with the painted names, for the owner's number.
- The homes' update of 19:17 PST missed 23 homes on the source's rate limit; the next run takes them up. The daily list of films to make failed once, 04:24 PST, on the database's time limit; a dry run tonight worked.

**Learnings**: a told line can say what only a wrong picture showed: when the picture goes, read its line. Phase numbers were taken twice while this was being written (1586, 1587).

**Next steps**, the owner's: a number each for `/demos/lilac-review-v1` and `/demos/painted-names-v1`; the two homes of Vickery Lake.

## 2026-12-31 04:21 UTC — phase1586.1: OTA of the thumbs-down gone and the answers on Picks kept, to 1.3.0 and 1.2.0

**Objective**: the owner's 「好」 to: change it by the plan, merge once the tests pass, and OTA to 1.3.0 and 1.2.0.

**Actions**: the app half of phase1586 (43 files with the shared package, one patch for both bases), laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `3e2d9e4e-1f6d-4359-8d65-815cecd409a1` | `89ec5241-6d28-4eba-ac46-ed297f971f33` |
| 36 | 1.2.0 (`18e8bc6a`) | `ab80c7ac-e813-420b-8289-8163d867d12d` | `3dd180fd-de7f-4ec2-b747-560a7183e06e` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/no-thumbs-down-ota-2026-12-30/` (`run.sh`, `patch.diff`). Every "not lost" check is kept but phase1584's: what it added (`hiddenSinceOpen`) went with the list of hidden places, and the script now refuses a build that still has any of it.

**Decisions**:
- `app/picks/[code].tsx` was mended by hand on the bases, which lack main's Android parts there; its change is main's.
- phase1587 (the ringed mark of the Search map) is **not** in it: another session's, merged meanwhile, and not ordered onto phones. The script checks that it is absent.

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,753 and 1,746), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. The site's half was deployed at 04:17 UTC. **Not seen**: these two bundles on a screen, a real phone; the change was walked in a simulator from main's code.

## 2026-12-31 04:16 UTC — phase1586: no place can be turned down, and an answer on Picks is kept

**Objective**: owner, 2026-12-30, on the thumbs-down: 「对于所有的卡片，不存在强制不喜欢的这个选项，也就不存在把它们从任何地方抹去的可能性，以前做过这个功能的，全部作废。以前做过这个功能产生的任何影响，也作废」; and of an agent's Picks, 「有 like and pass。但是不能被保留，那这也是个问题」. The plan was put to him and he said 「好」.

**Actions**, the thumbs-down:
- The control is gone from the one place that had it, a tile of You → Recent (`you.tsx`, `CardCorner.tsx`, its glyph). The heart stays.
- `signals.ts`, `state/feed-session.ts`: a place can be liked and the like taken back (`applyLike` / `revertLike`, `recordLike` / `setLiked`); `applySwipe` is for questions alone. No list of hidden or passed places is kept, on the phone, in the account's `buyer_tastes`, or in the request to `/api/mobile/feed/ranked`; `lib/feed/hidden.ts` is deleted.
- Nothing is left out for one any more: the feed, a place's own deck, "You may also like", the pictures on a question's doors, Search and Recent.
- **What it did before is void** (`lib/feed/void-downs.ts`): read from a phone or from an account, the hidden and passed places are dropped, a city's tally against it goes back to nothing, and a thumbed-down row of Recent is a place only seen. Done once and marked (`downsVoid`).

**Actions**, Picks:
- `state/pick-verdict.ts`: a Like is the app's heart, and changing it takes back that heart; a Pass or a Maybe is an answer to the agent and touches nothing in the app. The phone remembers the answer it took last on each place, and takes only one that differs: until now every opening of a list gave its old answers to the app again, over whatever had been done since.
- A city is saved under its card's id. It was kept under the list's own, a row with no name in Saved; that row is moved when the list is next opened.
- An answer, a reason or a note that does not reach the server is tried again after 1 and 3 seconds (`answerSender`, `packages/shared/src/picks.ts`, for the app and for `/p/<code>`), the newest answer alone counting. If it still fails, the card goes back to what the server has and says "That didn't go through. Please try again."; a note stays in its box. Until now a heart that had not been saved stayed lit.

**Learnings**:
- The widest effect was not in the nine reported: **until phase414 (2026-11-27) every swipe to the left was a "no"**. Each left its place dealt last for good, and fifteen in a row on cities took EVERY city's card out of the feed (`dryStreak`) until one was hearted, with nothing on any screen to show or undo it.
- A build from before this reads `passedCommunityIds`, `dryStreak` and `skippedLayers` without asking whether they are there, and a store update starts on the bundle it came with, on the state this one wrote. So they are still written, empty (`EMPTY_OLD_LISTS`).
- Run `biome check --write` with paths, from the app's own folder: with an empty list it takes the whole repository, by default rules. Mine rewrote some 1,460 files of ws6 before it was stopped; all were put back from git before anything was committed, and ws6's `.next` was thrown away.

**Checks**: `pnpm typecheck`, `lint`, `test` (app 1,785, site 3,743) and `unreachable`, all clean. In a simulator, on state seeded as an old build left it (Windward and Suwanee hidden, a run of 20 cities): cities and Windward are dealt, Recent has hearts only, and the state on the phone is clean. With a stand-in server, in the simulator and in a browser: a Like failed three times goes back and says so; "Not for us" and "Too far" after it are sent once each. **Not seen**: a signed-in phone taking an answer into Saved (tests only), a real phone.

**Remaining**: the first time an old list is opened after this, its Likes are applied once more, the phone having no memory of them yet. A card left within two seconds still counts a little against its city (`applySkip`): it moves the order, and removes nothing. `SwipeStack`'s exit for a disliked card and `lib/gesture/dismiss-exit.ts` have had no caller since phase1084, and were left.

## 2026-12-31 03:58 UTC — phase1587: on the Search map, a tap on the ringed mark opens it

**Objective**: owner, of a search's results: 「在地图上点击却不能打开，只能点击下方的方框内的信息才能打开对应的卡片，这样不太方便。在地图上应该也有方式可以直接打开」.

**What it was**: as built. Since phase503 (his 「一边看地图 一边在下面看到preview 再点开」) a tap on a mark brings its card up and the card opens the place; a search's cards took the rule over in phase1500. A house found by its address had a mark that took no tap at all.

**Actions** (`apps/mobile/app/(tabs)/search.tsx` alone):
- The first tap on a mark is as before: its card comes up and the mark is ringed. A tap on the ringed one opens it, in the same deck as its card. The first result is ringed from the start, so it opens at the first tap. For metro areas, cities and communities, filmed or not, over a search and on the plain map.
- One touch reaches the resolver on three to five wires (`tapLog`), so "tapped again" is told by the touch, not by time: the touch that brought a card up never opens it (`raisedBy`).
- Only a tap on the mark or its name opens: within 22 pt of its middle (`OPEN_REACH_PX`), and no school's dot nearer. Farther off, to the 64 pt a tap reaches, it only brings the card up.
- A house found by its address opens from its mark at once, on the page its card opens.

**Decisions**: his "also a way" is read as an addition: the preview stays. The other way, a search's marks opening at the first tap, would take the preview from a search; put to him.

**Checks**: typecheck, lint, tests (mobile 1,817, web 3,740), unreachable. In a simulator of its own, the 1.3.0 build with this code against a stand-in server (nothing written to `search_log`): "alpharetta", Deerlake tapped (card up, three wires, not opened), tapped again (its film), 38 pt beside it (card only), another mark (its card), an address's mark (its page); on the plain map a green point and Windward, each twice. **Not seen**: Android, a real phone, a city's and a metro area's mark (the same path in the code).

**Next steps**: not on phones; an OTA waits for his word. The bases are phase1584.1's.

## 2026-12-31 03:41 UTC — phase1584.1: OTA of the place tapped by name, to 1.3.0 and 1.2.0; and no more work on the thumbs-down

**Objective**: the owner's 「ota 再查下有没有别的关于踩的问题一起修复」, then, while that was being done: 「我们的逻辑里已经不需要踩这个功能 经纪人发的picks例外 我觉得可以先不做特殊处理」.

**Actions**: the app half of phase1584, 3 files, one patch for both bases, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `8da59961-da3b-415d-85d9-4cf1df2a0fca` | `3e2d9e4e-1f6d-4359-8d65-815cecd409a1` |
| 36 | 1.2.0 (`18e8bc6a`) | `b61ace17-b833-4ca7-b076-48c07f9d1a28` | `ab80c7ac-e813-420b-8289-8163d867d12d` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/tapped-place-ota-2026-12-30/` (`run.sh`, `patch.diff`; every "not lost" check kept, phase1579's added).

**Decisions**: the look for other faults of the thumbs-down found nine, and they were fixed and tested on a branch. On his second message none of it was merged or sent: the feature is not wanted, so its edges are not worth code. phase1584 went out alone, being the fault he reported.
- What they were, should the thumbs-down come back: a hidden place given a heart is hidden and saved at once (a feed card, a home's page); a Recent tile shows its thumb unlit once the place's row has dropped off the thirty; brought back then, the place still ranks as passed; a hidden place opened by a shared link leaves on the way back from Explore; a photographed city's Communities deals hidden ones; an un-hide is lost when two phones' tastes are merged.
- Of an agent's Picks, left as they are on his word: a list opened again gives the app its old answers again, over a change made since; a Pass or a like on a city is kept under the list's id for it, so the city is not hidden and Saved has a row with no name.
- The fixes: commit `48f990e58`, local branch `phase1585/thumbs-down-holds`, not pushed.

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,785 and 1,778), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. **Not seen**: these two bundles on a screen, a real phone; phase1584 was walked in a simulator from main's code.

**Remaining**: the thumb on a tile of You → Recent is the one left in the app, and a place hidden with it is still not dealt in the feed. Taking both out waits for his word.

## 2026-12-31 03:34 UTC — phase1585: nothing is written over the buttons of a basic card

**Objective**: owner, 「基础卡底部的按钮上方不要写任何文字 包括价格 人口等等」.

**Actions**: the line over "Ask us to make a video tour" / "Make it yourself" is gone at all three levels: "Sold for …" and "Asking …" (community), the city's first fact, "… people, the 4th largest metro area in the U.S." (metro area). `coverCard` (`apps/web/lib/basic-cards/card.ts`) sends no `subtitles`; `communityLines` and `areaSizeLine` had no other reader and are deleted with their translations. The app no longer draws a line on a photograph (`CommunityFace.tsx`), whatever a server sends.

**Decisions**:
- Taken out on the server, so the phones as they are lose it with the deploy, with no OTA.
- Kept: the place label at the top left, the round buttons with their words, and the photograph's credit, which is UNDER the buttons (Google asks for it).
- A city's and a metro area's card asks the database one question fewer each (their Facts, read for this line alone).

**Remaining**: "across Windward" (phase1578) was in this line. The card of a part of a larger community no longer says that its figures are the larger one's; its Explore page still does. On a screen too short for the block above the card, the name still stands on the photograph: it is said nowhere else there.

## 2026-12-31 03:19 UTC — phase1584: a place tapped by name opens, though it was hidden once

**Objective**: owner, 「搜索windward 点击windward但是打开的是caravelle at windward park」.

**Found**: a card hidden with the thumbs-down leaves a deck when its screen comes to the front (`feed.tsx`, phase415), so that one hidden on an Explore page is gone on the way back. expo-router runs a screen's first focus callback a render late (`useOptionalNavigation`), when the deck of a list is already dealt: the place just tapped was taken out as it opened, and the next of the list stood in front. "windward" lists Windward, then Caravelle at Windward Park. The same from Recent, which opens through `openPlace` too. Saved and "You may also like" never list a hidden place.

**Actions**: `hiddenSinceOpen` (`lib/feed/hidden.ts`, tested): a list's deck loses only what was hidden after it opened. The feed and a place's own deck are as before; they are dealt without the hidden.

**Decisions**: the other hidden places of the list stay in its deck too. The list shows them, and `place-deck.ts` already says a list opens a hidden place.

**Checked**: `pnpm check`. In a simulator of its own, the 1.3.0 build against production, the same phone data with the old bundle and the new: Windward hidden on Recent and tapped opens Caravelle at Windward Park before, Windward after, and Windward still on the way back from its Explore page. Walked from Recent, not from the Search box: each search there writes to `search_log`.

**Remaining**: that Windward is hidden on the owner's phone is inferred from this, not read. On phones with the next OTA, which waits for his word.

## 2026-12-31 03:16 UTC — The older films' wrong pictures: done, 311 films cut again; and photographers' names our own step takes out go to the owner (phase1583, `/demos/painted-names-v1`)

**Objective**: the end of what phase1555 put on a page. Owner 2026-12-30: 「你来审核就行」, so every change was judged here, applied, cut again and looked at; and 「是管线里缺少的步骤吗 如果是记得在管线里改好」 for what let them in.

**Films**: 311 on show are new cuts (285 communities, 26 cities), each looked at once cut.
- About 500 photographs replaced, 120 taken out, 158 kept under the name of the place they show, 44 lines put right. Every other line kept its words and its voice. Bought: the voice of the 44, about a cent each, and about 20 cents of Google pictures for two schools.
- 26 place names in 25 films put right in the cut's own data, without a render.
- 86 community covers that showed another place chosen again from the community's own film.

**Library** (what the films had been drawing from): 60 pictures moved to the place they show, 97 refused as of another place, 16 for Homes.com's mark. Of 365 that left the films and still read `approved`, 347 are refused with the reason and 18 kept as spares.

**Pipeline**, what let them in: pictures of another place (1519, 1572), Homes.com's mark (1570), a pin or its line left behind (1576), a right picture kept out by a refusal under a wrong name (1580), half a place's name (1581), greys turned lilac (1565).

**Issues — for the owner, nothing changed**:
- `untext.py` paints out whatever words lie on a photograph, on his word (phase971). That takes photographers' names and other firms' marks too: 23 pictures on show, in 33 films (21 communities, 12 cities). Removing a photographer's credit is a claim of its own in the US (17 U.S.C. 1202; *Mango v. BuzzFeed*, 2020). The page shows each and asks for one number: replace them and use no such picture from now on (advised), from now on only, or neither.
- The lilac cast of the films already made: `/demos/lilac-review-v1` waits for a number too.
- 4,506 pictures older films show were never asked whose place they are, and 1,085 never whether words or pins lie over them: one question, about $8.
- Two homes for sale in Vickery Lake were filed by hand under Vickery on 2026-12-08.

**Left as they are**: agents' own films (Canterbury Reserve and Dove Lake name another field Grayson Park; Park Meadows plays a picture with Homes.com's mark; The View at Shiloh Ridge plays one whose photographer's name was painted out). Suwanee has a version made by hand waiting on `/review`.

**Learnings**: a file name or a Commons title that names a sister community or a school of the same name is no proof; a picture is to be judged by its portrait crop; "removed" in a step's own report is not a look at the result. Whether a lake is the community's own is read off the government's aerial photograph, free (`imagery.nationalmap.gov`, `USGSNAIPPlus/ImageServer/exportImage`): a builder's "lake" was the reservoir across the road.

## 2026-12-31 03:09 UTC — phase1582: a read of the database that gets no answer is asked a second time

**Objective**: the owner's 「好」, to the question whether reads of the database should get a time limit and one more try now, during the outage of phase1579.1's entry (requests from Vercel to Supabase left unanswered since 02:24 UTC, half the feed's answers a 504).

**Actions**: `lib/supabase/ask-again.ts` (new, tested), used by every client `lib/supabase/server.ts` makes, on Vercel only. A read (GET or HEAD under `/rest/v1/`) with no answer after 3 s is asked again, and the first answer of the two is taken. Each time writes one warning, `[supabase] no answer in 3000 ms, asked again: /rest/v1/<table>`: the table and never the filter, which can hold an email.

**Decisions**:
- The first request is not cut off, as the question to him had it: a read that is truly slow still comes back when it always did.
- Writes, `rpc` calls (POST), sign-in and files are left as they were. A write with no answer may have been made.
- Scripts on the Mac import the same clients and are left out: some read for longer than 3 s, many at once, and the database would be asked twice for each.
- The second request carries a header of its own, or Next hands back the one already waiting (React's dedupe, the data cache's lock).

**Checked during the outage**, the same minutes, a preview with the change against production without it: 33 of 34 feed, health and area answers against 26 of 34. Asked one at a time the feed took 2.1 to 2.8 s with it, its usual time; with 16 asks at once both were slow (5 to 17 s), which is the asking and not the change.

**Result** (live from about 03:11 UTC, `84d865781`): 80 of 80 answers, and 19 requests between 03:11 and 03:13 that lost a read were answered all the same (feed, listing, search, schools, Send picks). By 03:14 the deployment without the change answered 30 of 30 too: the outage had passed. `site_checks` has its last 504 at 03:06. No slower than before: the feed 2.6 s against 2.5 on the old deployment, a city's page 0.61 against 0.73.

**Remaining**: when both requests are lost the answer still ends at 20 s. Why they were lost is not known. It was at random: a feed makes 55 reads, 44 of them of `tour_assemblies` and `pois`, and the warnings named those two in that share. The same 55 reads made six times from this Mac lost none. Neither company had it on its status page.

**Next steps**: count the warnings once a day; none for a week means the outage is over. The rule stays: it costs nothing while reads are answered.

## 2026-12-31 02:52 UTC — phase1581: a place's name stands on a city's film whole

**Objective**: his standing order on the older films (「是管线里缺少的步骤吗 如果是记得在管线里改好」). City films on show name places "Emory University Orthopaedics & Spine Ho" and "Harrison poultry production facility tru".

**Found**: a city's written line kept forty letters of the place's name, and its schema took no more. A community's film has always carried the whole name: 1,132 shots on show have one of forty letters or more, up to 85. The film's label on the phone is one line and ends in "…" when it is longer (`CommunityFace.tsx`, phase581).

**Actions**: `storedLine` keeps the name; the schema's limit is 200. Cities and metro areas share both. A test; a `same` entry under `city.film.rules` and `area.film.rules`.

**Checked**: `pnpm check`.

**On show**: 49 names on 87 shots of 38 films are cut. **They stay as they are** (corrected 03:10 UTC; this entry first said the list goes to the owner): the label has room for 226 points of text on the widest iPhone and the shortest of the 49 is 228, so "…" stands before the cut on every phone. Only a finger held on the progress bar shows the forty letters.

## 2026-12-31 02:46 UTC — phase1579.1: OTA of a metro area's cities as rows of photographs, to 1.3.0 and 1.2.0; and half the site's database answers hang since 02:24 UTC

**Objective**: the owner's 「ota」, to the question whether the rows of phase1579 should go to phones now.

**Actions**: the app half of phase1579, 5 files, one patch for both bases, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `4a32b0ac-01ba-472f-a57f-1c5a28676732` | `8da59961-da3b-415d-85d9-4cf1df2a0fca` |
| 36 | 1.2.0 (`18e8bc6a`) | `0ec4cddc-5eba-495d-b560-01971e117db6` | `b61ace17-b833-4ca7-b076-48c07f9d1a28` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/area-cities-row-ota-2026-12-30/` (`run.sh`, `patch.diff`; every "not lost" check kept, phase1578's added).

**Decisions**: the bases have no `useRowTouch` (held with the card page), so it was taken out of the patch.

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,782 and 1,775), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. The five files looked at in a simulator on the 1.3.0 base before phase1578.1, with production's answers: the rows, a card from a photograph, a swipe to the next city, back to the same place. **Not seen**: the 1.2.0 bundle on a screen, a real phone.

**Issues — production, still going on when this was written (02:46 UTC)**: requests that read the database hang until the 20 s limit and answer 504. `site_checks` has none in the 30 hours before, then 02:24, 02:26, 02:30 and more since; by 02:45 7 of 9 asks of `/api/health` and 2 of 6 of the feed.
- Not a change of ours: the deployment made before this evening's merges fails the same way now (4 of 6 asks). Going back to an older one would not help.
- Not the database: no lock, at most one active query, 32 connections; 40 of 40 reads of Supabase from this Mac in about 0.07 s.
- Pages, and a function that asks the database nothing: 12 of 12 each. A route fails more often the more reads it makes. So single requests from Vercel (pdx1) to Supabase are never answered. Both companies' status pages show nothing.
- `noStoreFetch` in `lib/supabase/server.ts` has no time limit and no second try, so one lost request costs the whole answer.

**Next steps**: a time limit and one retry for reads in that one function, on the owner's word: it is under every route.

## 2026-12-31 02:42 UTC — phase1580: a picture refused for the name it was filed under is still offered under its own

**Objective**: his standing order on the older films (「是管线里缺少的步骤吗 如果是记得在管线里改好」). Tidying the library after them, Milton High's own pictures turned out to be offered to no community.

**Found**: the plan keeps one row of each picture, whatever the table holds, and the largest speaks for it, refused or not (`oneCopyPerPicture`). A reviewer's "Not this place" says that the name is wrong, not the picture. So refusing Milton High's portico under Northwestern Middle's name kept it out under Milton High's in 17 communities' plans, Marietta's welcome center in 5, Milton's library in 12, the Azalea Park boardwalk in 13.

**Actions**: `shots.ts`: a "Not this place" refusal no longer speaks for the picture. It still keeps out every copy filed under the same name. `computeFinalShots` counts a community's own listings as one name. `plan.rules` v2 has a `same` entry; four tests.

**Decisions**: the first version compared the place alone and let six pictures back that are not the community's: a river filed under both of Rowan Walk's own listings and refused under one, Cumming's town center under Southbrooke's and Arden on Lanier's. Hence one name for a community's own listings.

**Checked**: the rule before and after on the 674 communities that have such a refusal, nothing written: four pictures come back, all looked at and right; none is lost. `pnpm check`.

**Not in cities**: a city's pool compares only the pictures it may use (`lib/cities/photo-pool.ts`), so a refused copy never spoke there.

**Next steps**: films on show are not planned again for it; it holds for the next plan.

## 2026-12-31 02:32 UTC — phase1578.1: OTA of the words that say whose sales a community's figures are, to 1.3.0 and 1.2.0

**Objective**: the owner's 「好」, to the question whether the Explore page's words and the card line's translations should go to phones.

**Actions**: the app half of phase1578, 6 files, one patch for both bases, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `caf07817-9ba8-44dd-92aa-27c9a2cfbd77` | `4a32b0ac-01ba-472f-a57f-1c5a28676732` |
| 36 | 1.2.0 (`18e8bc6a`) | `75e934c3-f379-40d0-bc93-07ef60113dbf` | `0ec4cddc-5eba-495d-b560-01971e117db6` |

**The two on the right are the bases for the next OTA.** phase1579's was rehearsed on the two before them and not published: its patch goes on these now. Script and patch: `~/.config/percho/session-notes/part-ota-2026-12-30/` (`run.sh`, `patch.diff`; every "not lost" check kept).

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,782 and 1,775), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. The 1.3.0 code looked at in a simulator on Windward Place, in English and Chinese: the card's line, the line over the price, the corner of Homes. **Not seen**: the 1.2.0 bundle on a screen, a real phone, Korean, Spanish and Vietnamese on a screen.

## 2026-12-31 02:11 UTC — phase1579: a metro area's cities are a row of photographs under each part, every filmed city among them

**Objective**: owner, on `/demos/area-cities-row-v1` (phase1575) and its two questions: 「a 可以放」. A: 86 pt squares with name and price below, as Communities on a city's page. And the filmed cities no part names go in too: Atlanta's parts named 24 of its 61.

**Actions**:
- `lib/cities/area-rows.ts` (new, tested): which part a city goes in. A named one stays where the area's research put it. Any other filmed city goes to the part that holds its county, when all the county's named cities are in one part; otherwise to the part of the nearest city already placed.
- `area-detail.ts`: a part carries `cards` (slug, name, photo, price). The photo is the film's first photograph, or a basic card's cover; the price is the city card's own (`cityCardPrice` in `glance.ts`).
- App: `CityRow` in `AreaSections.tsx`, a list that draws five and fetches the rest as they come near. A tap opens the card in a deck of its row, so a swipe goes on to the next city of that part. Named cities without a card are one grey line, "Also here: …".

**Decisions**:
- By county before by distance: by distance alone Union City and Fairburn fell in "Intown and inside the Perimeter", and Sugar Hill, Ball Ground and Jasper in the wrong part.
- `LIES_WITH` holds one city, Clarkston: I-285 runs between it and Avondale Estates, its nearest, which is inside.
- The old fields (`photo`, `cities[].slug`, `cities[].mid`) are still sent: a phone without this version draws the page as before.

**Result**: Atlanta 5 / 9 / 18 / 22 / 11, 65 cities (61 films, 4 basic cards); Seattle 2 / 2 / 8 / 1 / 0. Each has a photo and a price.

**Checked**: `pnpm check`. On the iPhone 17 simulator with real answers for both areas: a photograph opens its card, a swipe goes to the next city, back returns to the same place on the page and in the row, a basic card opens (East Point), the last city of the longest row opens (Bethlehem).

**Issues**: in an app that had been opened by link again and again, with several decks left one on another, a tap after a swipe and back did nothing for six seconds or more. From a fresh start the same steps worked, three times out of three. Not explained, and not looked for on other pages.

**Not checked**: a real phone; Android.

**Next steps**: the server's part is live with the merge and nothing reads it yet. The rows reach phones on his 「ota」.

## 2026-12-31 02:10 UTC — phase1576: a map pin taken out of a photograph is really gone, and one that is not is not shown

**Objective**: the older films put right (his 「你来审核就行」). Looking at the re-cut city films, pins were still to be seen on aerials the enhance job had written `pins_removed: 1` on.

**Found**: 87 pictures on show had a pin taken out. In 17 of them the pin, its point, its arrow or the ring under it was still there; none was known, because `unpin.py` counted what it had painted, not what was left.

**Cause**: it took the largest smooth patch inside the model's box for the pin. The box is only near the pin: a point hangs out below it, an arrow runs out at the side, a ring lies under it; and the smooth patch was sometimes a roof.

**Actions**:
- `scripts/render-worker/unpin.py`: the pin is found by its colour, one its box has and the photograph around it does not, and followed out of the box. White is held close (a house and a drive are white too). The mask reaches a third of the pin's size past it, 35 px at most, for a shadow or a see-through ring; a pin up to 64 px goes with its whole box. Afterwards what is left is measured; if there is some, the whole box is painted once more, and the pin counts as gone only if it is.
- `worker.py`: `pins_left` in the photo's `enhanced_meta` when one is still there. `pinsLeftOn` (`tour-steps/shots.ts`): the plan leaves such a photo out, and `enlargeShown` calls it unfit, as with words that would not come out. A person's own approval keeps it. Community, city and area films alike.

**Tried first**: the 87 with nothing written, five versions side by side with what is on show; then 24 of them enlarged as the worker does it. Every pin is gone to the eye. The old way's 17 are told from the rest by the new measure. One in 87 is called "still there" and is not (a 33 px yellow pin on yellow grass): that photograph would be left out of a new film.

**Learnings**:
- Painting the whole box is worse than painting the pin: it blurs the houses around it. So is a wide margin on a large pin.
- A step that takes something out has to look at the result. The words' step (`untext.py`) still does not.
- A label's words can go and its line stay: Monroe's `9d53864c` has a white line from the top of the frame to a roof. One of 41; put right by hand, the prompt not changed.

**Next steps**: the 18 pictures enlarged again and the films that show a pin cut again (about 16, no money).

## 2026-12-31 02:00 UTC — phase1578: a part of a larger community says whose sales its figures are

**Objective**: owner, 「好」 to 「有自己的成交就用自己的，没有就标明是大社区的数据」. Where no sale is filed under a community's own name, rule 3 of `lib/fmls-stats/facts.ts` reads the larger place its name starts with ("Windward" for "Windward - New Port Bay"). Its card and page printed that place's figures as its own.
**Actions**:
- `wholeOf(name, fmlsNames)` in `facts.ts`: the larger place, spelled as the community's own name spells it; null where the sales are its own, its sections', a name written down by hand, or where only a plat number or a stray "the" is left over ("Brook Glen U-5b").
- `withSold` (`lib/basic-cards/card.ts`) puts it on the profile as `salesOf` (new optional field, shared type and zod). The card's line reads "Sold for $350K to $513K across Windward".
- App: "What homes across Windward sold for" over the price, "across Windward" at the head of Homes. Five patterns in four languages. In the app with its next update.
- Rule 3 no longer takes a group named as the community's own city: ten sales an agent filed under "Dunwoody" are not what "Dunwoody Commons" is part of. 49 communities (42 with a card), 1 to 33 sales each; they show the city's own median price once their row is gone and their profile built.
**Decisions**: the line under the figures says it, not the label of each figure, which has a quarter of the card's width and has said "median price" on every card since phase1110.5. No community changes from borrowed to its own: rule 3 is only reached when nothing is filed under its own name.
**Issues**: read off the rows of 2026-12-30: 1,134 communities have no sale under their own name; 165 are the same place in another spelling, 969 are labelled, 903 of those with a card, less the 42 above.
**Remaining**: `salesOf` is put on as a basic card is read, not stored. A film made later for such a place reads the stored profile and would not say it; the profile builder needs the feed's names for that.
**Learnings**: `biome check --write` from `apps/web` over `packages/shared` rewrites that package in another width. Format it by hand.

## 2026-12-31 01:56 UTC — phase1577.1: OTA of the Search map's one mark for every level and of names where there is room, to 1.3.0 and 1.2.0

**Objective**: the owner's 「ota」, to the question whether the map drawn as one (phase1577) and A1 (phase1573) should go to phones now.

**Actions**: the app halves of phase1573 and phase1577, 11 files, one patch for both bases, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `6bb137ba-5e98-4cf3-8202-1678e050e85d` | `caf07817-9ba8-44dd-92aa-27c9a2cfbd77` |
| 36 | 1.2.0 (`18e8bc6a`) | `f426b762-b42f-44ba-a004-ceb0b6268e90` | `75e934c3-f379-40d0-bc93-07ef60113dbf` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/map-marks-ota-2026-12-30/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept, but those of phases 1468, 1473 and 1566 that named a mark this one replaces now ask for what took its place).

**Decisions**: the bases have none of Android's part, so it was taken out of the patch (`MarkPhoto`, `androidMap`, `androidLift`, `STATIC_MARK_TRACKS`); the rest of these files is main's.

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,781 and 1,774), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. The 1.3.0 code looked at in a simulator: the opening frame, the city zoom with a tap on a filmed city and on one with no film, the street zoom. **Not seen**: the 1.2.0 bundle on a screen, a real phone, Send picks signed in as an agent.

## 2026-12-31 01:41 UTC — phase1577: a metro area, a city and a community are one mark in three sizes on the map, with a film or without

**Objective**: owner, asked whether phase1573's names should go to phones: 「你在考虑下area和city 还有那些基本卡 所有的需要统一考虑」.

**What was there**: five ways of writing on one map. A filmed city or metro area was a white label in green capitals, lying over the photographs around it (Peachtree Corners' under Berkeley Lake's); a city with no film had near-black capitals, louder than the filmed ones; communities had phase1573's small letters; counts and counties two more. A typed search drew a community with no film as if it had one.

**Actions**:
- `lib/search/map-looks.ts` (new, tested): the table of sizes, and the geometry of a mark's box. Shape says whether there is a film (a photograph in a green ring, or a green dot), size says the level. A film's name is in ink, one without in grey, all in small letters; capitals are a county's only.
- `map-marks.tsx`: `PlaceMark` takes the place of `CommunityMark`, `BasicMark` and `PlaceNameMark`. Counts and asked-for points hang their names the same way.
- `map-places.ts`: `namesThatFit` places every name on the map in one pass: filmed areas and cities, counts, filmed communities, schools, places with no film, counties. A filmed city or area is always named, on the side that covers least. `countsBeside` (was `clearOfTicks`) moves the counts off a metro area's photograph. `offName`, `runsInto` and `underNearestCount` are gone.
- `search.tsx`: a tap goes to the mark under the finger, the larger first, then to a name, then to the nearest. A typed search draws a place by whether it has a film.

**Decisions**:
- No white label: it was phase1468's way to be read over photographs, and he had turned down white boxes behind names (2026-09-14).
- The grey name of a city with neither film nor card is no longer drawn: two were left (Big Canoe, Fripp Island).
- A city with no film whose dot would touch a film's photograph waits until the buyer goes in (East Point at the city zoom). Its name used to be written there all the same.

**Issues**: a count's box made smaller cut its number ("30" read as "3"); seen on Send picks' map, and the dot now has its own width.

**Checked**: typecheck, lint, unreachable files; mobile 1,837 tests, web 3,714, shared. On the iPhone simulator, signed out: the country, the state, the opening frame, the city and street zooms, Seattle, the south side, three typed searches, Send picks' map on a throwaway page. Taps on a city's photograph, on two city names and on a city's and an area's dot each brought up the right card.

**Not checked**: Android, where only the boxes' arithmetic is tested. Send picks signed in as an agent.

**Remaining**: Apple's own label for a city can lie under ours (Riverdale); the map library has no way to turn it off. At the state zoom two counts beside Greater Atlanta's photograph touch.

**Next steps**: not on phones. It goes with phase1573 on his 「ota」.

## 2026-12-31 01:27 UTC — phase1575: a metro area's cities as a row of photographs, drawn two ways (`/demos/area-cities-row-v1`); nothing in the app changed

**Objective**: owner: 「metro area 住在哪一片 下面的city可以用图片一排 点击可以跳转去city card？ 给我demo」.

**Actions**: `apps/web/public/demos/area-cities-row-v1/index.html`: the page's Where to live section in a phone that can be pressed, for Greater Atlanta and Greater Seattle, live places and figures. A: 86 pt squares, the form of a city page's Communities row. B: 118 × 158 portraits, the name and price on the photograph. Beside them, what phones show today. A photograph opens the city's card; a swipe there goes to the next city of the same part.

**Learnings**:
- A tag with a film behind it already opens the city's card (`openPlace` in `AreaSections.tsx`), but alone: it hands over no list, so there is no next city to swipe to.
- `areaParts` gives a `slug` only to an active city, so the four of Atlanta's 28 that have a basic card and no film (East Point, Avondale Estates, Fayetteville, Peachtree City) are grey and cannot be pressed. Of Greater Seattle's 23 cities 9 have a card, and none in the South Sound part.
- The part's own picture is its first city's `hero_storage_path`: for four of Atlanta's five parts an imported street under trees. The drawing uses the first picture of the city's film, or a basic card's cover.
- Seattle's cities have a median price on their cards and none on the area page: `cityPriceById` has no sales there. The drawing takes the card's figure.
- Redmond's film opens with a figure written over the picture: when built, the row takes the film's first photograph, not a frame of the film.

**Decisions**: A is recommended. Height of the section at 390 wide, today / A / B: Atlanta 1,112 / 1,238 / 1,379 pt, Seattle 881 / 1,175 / 1,315. A city with no card stays as a line of grey names, with no other picture in its place.

**Not checked**: `pnpm check` was not run: a static page and this entry only.

**Next steps**: his letter; then `areaParts` (a photograph a city, basic cards included, the card's price), `WhereSection`, and an OTA on his word.

## 2026-12-31 01:23 UTC — phase1564: every community page with facts stands under the three heads

**Objective**: the end of the sorting of facts already made (entries of 2026-12-30, phase1564 and phase1564.1).

**Actions**: `facts:tiers --missing --level=community` over 931 communities, none failed; then `community:profile <678 slugs> --apply` from a checkout level with main.

**Resolution**: all 1,277 community pages that hold facts carry a head on every fact. 1,095 were sorted by the two passes of this run; the other 182 by the pipeline alone, as it wrote their pages. Facts of communities now: 4,425 Perks, 3,671 Good to know, 973 Heads up. Two pages read back from production's API with their heads. 106 metro areas and 251 cities were done before.

**Issues**: the job that was to write the pages again was stopped at its two hours, in a second pass over facts another session's batch (started before phase1564 was on main) was still finding. That pass was not needed: those facts are sorted when their pages are written. The pages were then written with the same command, run by hand.

**Remaining**: 327 communities of that batch have facts with no head and no facts on a page yet; the step that writes their pages sorts them, and the weekly job looks again.

## 2026-12-31 01:12 UTC — phase1574: one sale is enough for a community's own figures

**Objective**: owner, shown that Crabapple Parc's card had Roswell's $660K as its "median price" because it had four sales in two years and five were asked for: 「只要有交易 就用真实的数据 4、5个也是真实的」.

**Actions**: `lib/fmls-stats/facts.ts`: price, year built, size, lot, bedrooms, dues and what is shared are read from one closed sale on, for a community; a city's price likewise. `MIN_SALES` and `MIN_DUES` are gone. With nothing sold it is today's list prices, as before, then the city's price.

**Decisions**:
- Two things still ask for five, because they are no figure from a sale: which schools the listings name (an agent types them), and "$0/mo" for the HOA fee, which is read from listings that leave the fee out (`glance.ts`).
- `elsewhere.ts` keeps five in a film's prompt: a film does not change for this.

**Counted before**: of 16,508 communities with a basic card 8,946 had under five sales, 853 of them one; of the KW list's 270, 128. 15 films' communities too.

**Issues**: 889 basic communities carry another's sales, a part the whole's (`windward-place`: Windward's 159), by the third name rule in `facts.ts`; six on the KW list, all the same place under another spelling. Not touched; put to the owner.

**Next steps**: `community:facts --apply` after the merge.

## 2026-12-31 01:08 UTC — phase1573: a name on the map is written where there is room for it (A1 of `/demos/map-names-v1`), on Search and on Send picks

**Objective**: owner, on phase1571's page: 「a1」. A: under its photograph, else right of it, left, above, else not until the buyer goes in. 1: small letters of 13 pt.

**Actions** (`apps/mobile`):
- `lib/search/map-places.ts`: `namesThatFit` gives each name a side and the room it takes, where it gave a yes. Names are reckoned by their letters (measured in the phone's face over the 870 different names that are live) and in lines, up to three. Films' names first, then schools', then green points': a lower one never moves a higher one, and a small dot under another's name is not drawn. The one whose card is up has its name always; what is in its way gives its own up. New `nameOver`: whose name lies on a point of the map.
- `components/search/map-marks.tsx`: `CommunityMark` takes the side in place of `labelled`; the box, the anchor and the name's place all come from the same numbers the rule uses.
- `app/(tabs)/search.tsx`: one `names` for the whole map, in place of three reckonings. A tap on a name is for the place it names: written beside its photograph, it can end nearer to another.
- `components/agent/picks/PicksMap.tsx`: the same, at every zoom where the photographs are out.
- Schools' names in small letters too, on up to three lines and no longer cut at 22 letters; a green point's name on up to three.

**Decisions**:
- Six points of air between two names. "Wilburn House" over "Metropolis" read as one name; the air cost one name of the 136 written over the ten maps counted.
- Where a name must be written and every side has a photograph, the side that covers least of one.
- Names come out at the same zoom as before (`MARK_LABEL_DELTA`; owner, 2026-09-13: "no names until zoom in enough"). A city's name and a metro area's are untouched.

**Issues**: with two lines, a school's dot was drawn 8 pt below its school: Apple Maps sizes a mark by the first view that draws, and the dot was centred in a taller row. The mark is now the dot's size on an iPhone and the name hangs off it, as the photographs' has been since phase1468.

**Verification**: in a simulator, signed out, over the live answers. Alpharetta, Buckhead and Midtown at street zoom, Alpharetta nearer in, the metro zoom, six typed searches, and Send picks' map on a throwaway page: no two names over each other. Taps on the far end of "40 West 12th" and on "Wilburn House" brought up those two, and a tap on a photograph with no name brought its name out. Counted over the live places on a 390 × 760 map, videos in view / names written / lying over each other, at the first zoom: Alpharetta 21 / 19 / 0, Buckhead 27 / 24 / 0, Midtown 29 / 22 / 0, Suwanee 10 / 10 / 0. App 1,782 tests.

**Not seen**: an Android phone or emulator, whose marks are placed by the anchor this changes; Send picks' map signed in as an agent.

**Next steps**: an OTA on his word. The live bases are phase1568.2's, not phase1566.1's.

## 2026-12-31 01:02 UTC — phase1572: a Wikimedia picture is filed under a place only where it is of that place

**Objective**: older films named other schools' buildings for a community's own school: "Centennial High School (Roswell, Georgia)" stood as Roswell High School in six films, Cartersville's Woodland High as Stockbridge's, the Walker School and Lassiter's concert hall as Marietta High. Owner 2026-12-30: 「是管线里缺少的步骤吗 如果是记得在管线里改好」.

**Actions**: two ways in, both closed for a city's film, whose pictures a community's and a metro area's films take too:
- The `shots` step searches Commons for the picture a line wants and kept every file whose title named the CITY, filed under the line's first place. So Rome's city hall was "Broadview", Powder Springs' library "Seven Springs Museum", a house in Mobile, Alabama the genealogical society of McDonough. `storeFinds` (`tour-steps/city-shots.ts`) files on the line's place what names it, and the rest on the city's general views, under the city's name.
- `namesPlace` (`tour-steps/city-commons.ts`) took a name made of common words ("Roswell High School") wherever those words stood together beside the city's name. Another name before them is now another place; a school's name must stand together; a title that names another kind of building (a courthouse for the county museum, an exhibit in a museum for a park) is not the place. "HS" reads as High School; county, community, history and greenway are common words.
- `isOfPlace` (`lib/poi/commons.ts`): where the file and the place both have coordinates, taken within a mile, or within ten along a trail, a river, a lake or a road. Without them, the town a title puts right before the state must be the city's or the address's (`namesOtherTown`). The city's own views: within 10 miles, it was 60 (Monroe held the courthouse of Monroe County, 54 miles off).

Tried on all 1,648 Commons pictures in the library, nothing written. Of 754 filed under a named place, 391 are of it, 249 would now stand among the city's views and 114 nowhere. 47 that passed under yesterday's rules no longer do, one of them wrongly ("Lupton Hall, Oglethorpe University, Atlanta, Ga.": its address says Brookhaven).

`same` entry for `city.film.rules` v5: no part comes out otherwise but for the misnamed picture. A community's own step does not read Commons.

**Next steps**: the pictures already filed wrongly are refused or moved once no film shows them (the older films' corrections, under way).

## 2026-12-31 00:32 UTC — phase1571: names that run into each other on the Search map, four ways to place them and five faces drawn (`/demos/map-names-v1`); nothing in the app changed

**Objective**: owner, of the filmed communities' names lying over each other downtown (said in phase1566.1): 「有什么解决方案吗？地图上的名字、字体大小、风格，还有没有别的选项？看看别的 app 是怎么做的，给我 demo 一下」.

**Actions**: `apps/web/public/demos/map-names-v1/index.html`: real maps at the app's own sizes (Alpharetta, Buckhead, Suwanee; the zoom where names first come, and one nearer), what phones show today beside A (written where there is room: under, then right, left, above), B (under only, today's letters), C (only the one tapped), D (the crowded ones as one with a count), and five faces on A. Each map counts what it wrote and what lies over something.

**Learnings**:
- The cause is in `app/(tabs)/search.tsx`: past `MARK_LABEL_DELTA` every filmed community is `labelled`, room or not. `namesThatFit` is asked only for a typed search, for the points of phase1566 and on Send picks.
- Today's letters (12 pt capitals, 0.8 tracking) are 1.4 times as wide as 13 pt small letters over the names in these three places.
- Written without lying on anything, of those in view at the first zoom: Alpharetta 0 of 11 today, 9 with A, 3 with B; Buckhead 9 of 19 today, 19 with A, 14 with B; Suwanee 5 of 8 today, 8 with A, 6 with B. Small letters at 12, 13 or 14 pt write the same number with A.
- Google Maps, looked at over the same streets the same day: small letters at the left or the right of the icon, whichever is free, some icons with no name; capitals only for a district. The other apps on the page are from their own documents, linked there; Apple Maps itself was not looked at (the simulator would not get past its location question).

**Decisions**: A with 13 pt small letters is recommended. A white box behind the name is not among them (owner, 2026-09-14: "have white background doesn't look good"), nor a price (2026-12-21: 「显示名字 不要显示价格」). In A a tap does not move the other names; one that had no room comes out, and what it lies on gives way.

**Next steps**: his letter and number; then `map-marks.tsx` and `namesThatFit` (a side for each name), Send picks' map with it, and an OTA on his word.

## 2026-12-31 00:30 UTC — phase1570: Homes.com's mark is looked for on every picture, whatever brought it, and on what is put in a refused one's place

**Objective**: Holly Springs' new film, made on 2026-12-30, played a school's photograph with the competitor's mark in its corner. Owner 2026-12-17: 「如果是不要用 有竞争关系」.

**Actions**: the look (`stamp-mark.ts`) had four holes, each closed in the pipeline, for a community, a city and a metro area alike:
- Only Google's pictures were looked at. A listing, a community's site and a school's own site carry the mark too (Reserve at South River, Art Foundry, Sandtown Middle School). `stampedOf` (`lib/poi/stamped-photos.ts`) now reads every source but a person's own upload, eight files at once, and asks again for one that did not come.
- A picture was looked at only once it stood in a plan. `tagPoiPhoto` looks at each file it has in hand anyway, before the model is asked: marked, it is refused for every film and page and costs nothing.
- A community's plan offers the writer a wider pool than its first cut, and that pool was not looked at ("Found, not mended", 2026-W52). `planFilm` looks at it until nothing marked is left.
- A city's plan looked first and put another picture in a refused one's place afterwards, unlooked at: Holly Springs. `swapMarked` (`lib/review/city-swap.ts`) now swaps what was refused first and looks at what stands then, swapped-in ones included; what `refilled` puts in is looked at too. `swapRejectedPhotos` (the first picture the place held, whatever it was) is gone with its tests: the best usable one of the place takes the shot.
- The look itself passed over a faint mark on a bright ground: `AT_HOME`, a match in the mark's own place counts 0.03 more.

`same` entries for `plan.rules` v2, `city.film.rules` v5 and `area.film.rules` v8: no part comes out otherwise but for the marked picture.

**Checked**: every picture on show read (13,106, whatever brought it): five carry the mark, 0.288 to 0.82 in its own place, where no other scores above 0.255; one false alarm in all (stickers on a restaurant's door, 0.341). A trial copy of Red Oak Ridge's run planned with the new code: both marked photographs of Loganville Elementary refused at the wide look, seventeen shots as before; the trial's rows deleted. Typecheck, lint, 3,707 web tests and 1,777 mobile tests; one timing test (`rank.test.ts`, 400 ms) failed under the render load and passes alone.

**Issues**: a line whose place has no usable picture left now stops a city's plan ("lack their photo"), where before it played an unfit one.

**Next steps**: the films that play the five are being changed with the older films' pictures (Art Foundry, Cannon Gate, Lee's Crossing, Lakeside Preserve, Parkview Estates, Sandtown Falls, Briar Creek, Holly Springs). The fifth is in an agent's own Spotlight (Park Meadows), which is the agent's to change.
## 2026-12-31 00:22 UTC — phase1568.2: OTA of crime by the police that serve a community and of a metro area's Crime section, to 1.3.0 and 1.2.0

**Objective**: the owner's 「ota」, to the question whether the county figures and the metro-area section should go to phones now.

**Actions**: the app halves of phase1563 and phase1568 (with 1568.1, a county's name whole in its column), 12 files, one patch for both bases, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `f9d25ac4-5a3e-4532-bb1d-fafac4547cb1` | `6bb137ba-5e98-4cf3-8202-1678e050e85d` |
| 36 | 1.2.0 (`18e8bc6a`) | `4c00ddbb-dc95-49b9-81ae-b1d095145659` | `f426b762-b42f-44ba-a004-ceb0b6268e90` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/crime-ota-2026-12-30/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept, phase1566's among them).

**Issues**: on these bases a community's page is still drawn in `app/community/[slug].tsx` (main has `CommunityBody.tsx`), and `cityCrime`'s type is written out in `detail-dto.ts`: both mended by hand in the patch. The rehearsal stopped once because phase1566.1 had gone out in between; the patch was laid on that.

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,721 and 1,714), fingerprints as before, production's server only, the newest update live was the base expected, both tags made. The 1.3.0 code looked at in a simulator against production: both metro areas, Bridle Ridge (Forsyth County, 55), Windward, Holly Springs (0). **Not seen**: the 1.2.0 bundle on a screen, a real phone, the other four languages.

## 2026-12-31 00:06 UTC — phase1569: the lilac cast goes to the owner before any film is cut again for it

**Objective**: outdoor pictures enlarged before phase1565 carry a slight lilac cast. I had begun to cut the films on show again for it; the owner stopped that.
**Actions**: `apps/web/public/demos/lilac-review-v1/`: 22 shots as they play now beside the same shots corrected, the 8 strongest of all films on show and 14 taken by chance, with how many films stand at each strength and four answers to choose from. 65 films passed for the colour alone were taken back before any began: the render asks closed (`host_commands`, `ok: false`), their new boards closed, the boards of the films on show back on `show`. No film changed.
**Decisions**: RULING, owner 2026-12-31: 「因为同一个原因一次性重新跑超过20个需要给我review 不一定是真的问题」. More than twenty films made again for one cause go to him first, free of charge or not. My advice on the page is to cut nothing again: side by side the difference shows, alone most would not notice it.
**Issues**: 717 of the 971 films on show have a shot moved by 8 levels of grey or more, 242 by 16, 21 by 20. I had read "measurable" as "wrong".
**Learnings**: 557 library pictures are already enlarged again with their own greys, so a film cut again for another reason comes out right by itself.
**Next steps**: his answer (1 none, 2 the strongest 21, 3 the 242, 4 all 717).

## 2026-12-31 00:03 UTC — phase1566.1: OTA of the green points on the Search map, to 1.3.0 and 1.2.0

**Objective**: owner: 「ota」, to the question whether to send phase1566 to phones.

**Actions**: phase1566 alone, 10 files, on the newest update of each version.

| App version | Base | This update |
|---|---|---|
| 1.3.0 (44), `41f0fa0a` | `ota/1cdfbc13-d562-45fd-9a04-8d0e78a91d95` | `ota/f9d25ac4-5a3e-4532-bb1d-fafac4547cb1` |
| 1.2.0 (36), `18e8bc6a` | `ota/787d0062-252a-42a4-a90d-9d092b95bd47` | `ota/4c00ddbb-dc95-49b9-81ae-b1d095145659` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/basic-on-map-ota-2026-12-30/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept, phase1564's three heads among them).

**Issues**:
- While this was rehearsed on the old bases another session published phase1564 (the three heads). `run.sh` found another update live than the one it was built on and stopped before publishing. The patch was put on the new bases; the two share no file.
- The patch from main did not fit in one place, `map-marks.tsx`: main has Android's `STATIC_MARK_TRACKS` and `COMMUNITY_PHOTO`, the bases have neither. The point uses `false`, which is what that constant is on iOS.

**Resolution**: typecheck, 1,719 and 1,712 tests, fingerprint and the bundle's server checked before each publish. The patched 1.3.0 was walked in the simulator (Morrow's card, Alpharetta's streets, the country) before phase1564 came under it, not after. Not in it: phase1563 (crime by police).

**Learnings**: where filmed communities stand close (downtown Alpharetta) their names print over each other at street zoom. The update before this one does the same; not touched.

## 2026-12-30 23:56 UTC — phase1568: the crime figures come from the FBI's yearly files, sixty-seven more forces have one, and a metro area has a Crime section

**Objective**: owner, of the FBI's queue (ten requests, then two hours and more): 「这个如果是一个静态的数据，应该是有办法把它拿到的吧？」. He was right.

**Actions**: `scripts/admin/import-city-crime.ts` reads the files the FBI puts out for a whole year (Return A master file, Table 8, Tables 1 and 5), no key, about ten seconds for all 91 forces; `data/police-forces.json` (`ask` holds each force's name beside its ORI); `apps/web/lib/cities/city-crime.json` (11 cities → 55 cities and 23 counties). A metro area's page has a Crime section, drawn first on `/demos/area-crime-v1` (owner, shown it: 「可以」): the server sends the cities' rates without their names (`areaViolentCrime`, `lib/cities/links.ts`; `crime` on `AreaDetailDTO`), the app draws them (`areaCrime`, `CrimeSection` in `AreaSections.tsx`) after Getting around; two rows in the dictionary.

**Decisions**:
- Not several accounts (he asked): that goes round the FBI's limit, and nobody needs one for a file that is public.
- One measure for all: the year's reports over the population, as the FBI prints it. The API adds twelve monthly rates; the eleven cities already shown came within 6 of it and are now the file's: Alpharetta 220 → 219, Atlanta 737 → 732, Conyers 398 → 393, Decatur 131 → 127, Duluth 173 → 167; Georgia 305 → 297, U.S. 330 → 328. Washington is 284.
- A force is left out when a month was not reported, or when two or more months hold under a third of its usual month. The FBI marks such months as reported: Bartow County has no violent crime from June on, after 65 and 152 in the two years before.
- A metro area has no total: a dot a city, the state and the country marked, the highest and the lowest not named, no word of judgement.

**Issues**: thirteen forces have no figure for 2025: Banks and Clayton counties, Calhoun, Loganville, McDonough, Powder Springs, Riverdale, Union City (months missing), Bartow County, Sammamish, Shoreline, Woodinville (thin months), Fulton County's police (serves no counted population). Holly Springs is 0: it reports in every month (74 property crimes in the year), and had 2 and 1 violent crimes in the two years before.

**Learnings**: Table 8 has a city's whole population; the master file names three of its counties at most (Braselton lies in four).

**Next steps**: the metro-area section and the app half of phase1563 (a county's figure on a community's page) wait for an update to phones, on his word. Next year: `city:crime 2026` when the FBI has put the year out (summer 2027).

## 2026-12-30 23:53 UTC — phase1564.1: OTA of the three heads for facts, to 1.3.0 and 1.2.0; the comparison's first tab is Facts

**Objective**: the owner's 「O T A」, to the question whether the app half of phase1564 should go to phones now; and, of the comparison's tab still called Trade-off, 「这个改成facts吧」.

**Actions**: the tab is "Facts" at the three levels (the word is in the dictionary already; `Trade-off (compared)` stays there for the apps from before). The app half of phase1564 and the tab (13 files, one patch for both bases, nothing to mend) laid on the newest update of each runtime, never from main. The site's `app-compare.jpg` taken again: the old one was from when Trade-off was the figures' tab.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `1175ffcc-6973-4fdc-90ef-d7d60442bc22` | `1cdfbc13-d562-45fd-9a04-8d0e78a91d95` |
| 36 | 1.2.0 (`18e8bc6a`) | `ee17ebbd-27f4-4bce-b94b-3628f102d302` | `787d0062-252a-42a4-a90d-9d092b95bd47` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/fact-tiers-ota-2026-12-30/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept, and it stops if phase1563's crime by police came along: not released).

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,708 and 1,701), fingerprints as before, production's server only, the newest update live was the base expected, both tags on the remote. The 1.3.0 code looked at in a simulator against production: Windward's page, three communities and two metro areas compared. **Not seen**: the 1.2.0 bundle on a screen, a real phone.

**Next steps**: the rest of the communities are still being sorted; their pages are written again when it ends, with nothing for the phones to download.

## 2026-12-30 23:38 UTC — phase1567: a reviewer chooses the cover of a basic card

**Objective**: owner, of On show → Basic on `/review`: 「我现在没有办法看到哪一张是封面上的照片 … 可以保留所有照片同时让我可以选择哪一张当做封面 … 同时你要去显示出现在的封面是哪一张」.

**Actions**: `basic_card_photos.cover_at` / `cover_by` (migration `20261230234500`, pushed before the code, which reads it); `coverFirst` puts the chosen photograph first, so the card, Search, the map, the shared link and the Explore page follow; `changeBasicPhoto` and `POST /api/review/basic-photos/<id>` (`{cover: true}` beside `{out}`, answers with the cover after the tap); `BasicList` (a green frame and "Cover" on the one people see, "Make cover" on the others, "Take off" / "Put back" under each); words in English and Chinese; `scripts/admin/basic-card-photos.ts` keeps a chosen cover when a place is picked again.

**Decisions**: the last one chosen is the cover, so a choice is one write and needs no other row cleared. A photograph taken off loses its choice: put back, it does not jump to the front. A tap on a photograph used to take it off; it now makes it the cover, and taking off has its own word under the picture. The photographs do not change places while he works, the mark moves; the next time the page opens the cover is first.

**Issues**: auto mode refused a try of the writes on Morrow's rows in production, put back after. Not gone round: the write is tested on rows in memory, and the page was drawn from the real component with real photographs (four places, on a phone and a desktop) with the answers made up. Not opened signed in on production.

**Next steps**: his first choice on `/review` is the first write of this kind on the live table; see that the card follows.

## 2026-12-30 23:29 UTC — phase1566: places with no film are small green points on the Search map

**Objective**: owner, of the four ways drawn on `/demos/map-basic-v1` (phase1562): 「选 A。呃，你确定这个是可以包括 community、city，还有 metro area，对吗？」. The demo had drawn communities only; all three levels are in the app now.

**Actions**: server: `basicInBounds` and `basicCitiesAndAreas` (`apps/web/lib/basic-cards/search.ts`), `mapBasic` (`lib/listings/search.ts`), `GET /api/mobile/map/basic` (a view's communities, or every city and metro area without one). App: `lib/search/basic-marks.ts` (which points have room, which one a tap means), `BasicMark` in `map-marks.tsx`, `hooks/use-basic-names.ts`, `namesThatFit` (kinds of mark, and a place with no room for its name is not drawn), `app/(tabs)/search.tsx`. `lib/feed/refresh-media.ts` and its test.

**Decisions**:
- A read of their own. `/api/mobile/map` is untouched, so the films never wait for the points, and a failed read leaves the map as it was (seen: the simulator asked production, which did not have the endpoint yet).
- When each shows: communities from the homes' band (Δ ≤ 0.12), cities in the city and homes bands with their name, metro areas while the map shows counts. The counts are of films alone.
- Films first, everywhere: a point keeps 40 pt clear of a film's mark (30 at street zoom) and 44 of the next point (22), lies under the films, and loses an even tap to a film. The cards along the bottom are the films'; a point's card comes to the front when it is tapped, and the row is filled with them only where the view has no film.
- Never a photograph on the map: thirteen of them to one film, and many share a landmark's.

**Issues**: found on the way, on phones today through Search: a city with a basic card opened on an old general picture of the city, not on its cover. `refreshMedia` swaps a card for the feed pool's row of the same id, and about 52 cities have a row there with no film. A card with `stills` is now swapped only for a row that has a film.

**Resolution**: walked in the simulator at six zooms (country, Atlanta's south side, Alpharetta homes and street, Tucker with no film, Dallas) with a tap on a point of each level. `tsc`, lint, unreachable and the tests pass; `rank.test.ts` has a limit in milliseconds and failed once with the machine at a load of 480, and passed alone (325 of 400 ms). Not seen on a phone. Built in this session's own worktree: the eight were all claimed.

**Learnings**: a name's box decides which cities show: at Δ 0.26 Hapeville misses by less than a point beside College Park and falls back to its plain label.

**Next steps**: an update to phones waits for the owner's word. The Community Picks and Saved maps are not touched.

## 2026-12-30 23:24 UTC — phase1565: a picture taken out of doors keeps its greys when it is enlarged

**Objective**: roads, roofs and boardwalks came out lilac in many of the older films' new pictures (looked at frame by frame as they were cut again). Find the cause and stop it.

**Actions**: `scripts/render-worker/enhance.py` (`outdoors`), `worker.py` (`taken_outdoors`: the tagger's `aerial`, `landscape`, `storefront`, `signage`), `tests/test_enhance_outdoors.py`, and a check of it in `enhance.py --self-check`.

**Decisions**: the enlarger ends with a white balance meant for rooms, up to ±10% a channel, and gave it to every picture without a region of blue sky up top. A view from the air, a trail in a wood and a grey day have none. Its own note said a wrong guess "never" gives "a wrong-looking photo"; it does. The tagger has looked at every photo of a place before it is enlarged, so where it says outdoors the guess is not asked. Interiors, food, people and `other` are done as before: only what was wrong is changed. A home's photos (`listing_photos`) have no such word on the row and keep the guess; they are not enlarged for a film of a place.

**Issues**: of 13,106 pictures on show, 3,934 of the outdoor ones (36%) had been given it. On 150 of them, taken at random, it moved a mid grey by more than 8 levels towards lilac in 52 and by more than 12 in 33: about one picture in ten on show is visibly off.

**Resolution**: five of the worst enlarged again beside their originals: the greys are the originals'. The films on show keep the pictures they were cut with; which pictures still have it is read off the photo (`enhanced_meta.indoor` true on an outdoor kind). The older films waiting to be cut again get theirs corrected first; the rest is for the owner to order.

**Learnings**: a guess that only runs when nobody has said better should ask first whether somebody has.

**Next steps**: the count and the time of doing the films on show again, put to the owner.

## 2026-12-30 23:19 UTC — phase1563: a community's crime is the figure of the police that serve it

**Objective**: a community's page showed the violent-crime figure of the city in its ADDRESS. Counted on 2026-12-30: of 889 communities on show, 367 had a figure and 122 of those lie outside that city's limits (Marietta 30, Suwanee 25, Atlanta 20, Decatur 20, Alpharetta 13), where another force answers. Owner, of showing whichever police force has the place: 「可以按照你的来」.
**Actions**:
- `lib/communities/police.ts`: the rule (`forceAt`: the city's police inside the limits of a city that has them, else the county's) and the figure (`policeCrimeOf`). Kept once a community in `community_page_data`, kind `police` (migration `20261230233000`), by `community:police <slug…> | --missing` from the Census Bureau's map; the `explore` step runs it for a new community. 888 kept, the same as an independent count; one community in South Carolina has no force in the list.
- The answer has a new field, `policeCrime` (`level`, `place`). `cityCrime` stays for the app now on phones, which prints the address's city over whatever figure it is sent: it goes out only where that city's police are the force. So the 122 wrong figures leave the phones with this deploy, and a county's figure appears only with the next OTA.
- App: the Crime section and the comparison draw `policeCrime`, a county's as the county's ("The area the Forsyth County Sheriff's Office serves, not Bridle Ridge alone").
- `city:crime` reads its forces from `data/police-forces.json` (`ask`), counties and Washington too, ten at once, and waits as long as the FBI's service says.
**Decisions**: a small city with police of its own and under 10,000 residents still has no figure, and its county's does not stand in: that force does not serve it. Where a county has a police department and a sheriff (Gwinnett, Cobb, DeKalb, Henry, Clayton, Fulton) it is the police department. A city's page is unchanged.
**Issues**: `db push` also applied `20261230150000_community_fact_sections`, merged in phase1530 and waiting on the owner's word: an empty column, nothing written to it and nothing on a page changed; he has been told. The figures for the counties are not in the file yet: the FBI's public key gives ten requests and then a wait of over two hours.
**Learnings**: a place's mailing city is not its city. `db push` applies everything waiting, so read the list first.
**Next steps**: put the fetched figures in `city-crime.json` as they come (80 forces, `~/.config/percho/session-notes/city-crime-2026-12-30/`); the app's half waits for 「ota」.

## 2026-12-30 23:10 UTC — phase1564: a place's facts are under three heads, everywhere, and sorted by the pipeline itself

**Objective**: owner, of Good to know / Trade-off: 「听着有点吓人」; of the thirteen places tried (`/demos/fact-tiers-v1`, phase1558) 「看着不错」, 「做」, 「别漏了 有几个地方都得改」, and while it was built 「要推进管线里 不要每次都人工干预 新做的facts都要按照这个分类来」. Names Perks / Good to know / Heads up (加分项 / 值得知道 / 要留意), layout C, a school's score always in the middle.

**Actions**:
- Data: `tier` and `tier_rank` on `community_facts`, `city_facts`, `metro_area_facts` (migration `20261230148000`, merged first as `7eb16b2fc` and pushed alone; its comments say phase1561, the number it had then). `side` stays: the films and the apps in hand read it. A community's stored page carries both on each fact (`headOf`), a city's and a metro area's are read with the row.
- Pipeline: `lib/communities/fact-tiers.ts`, one small Codex run a place (about 2.4k tokens, nothing searched, no fact reworded), called by `askFactsOf` at all three levels. Track `facts.tier` v1. What it missed is sorted with nobody asking: by the next step that asks or words the place's facts (`sortUnsorted` in `wordRowsOf`: the film's `facts` step, `facts:ask`, `community:profile --apply`), and by the week's job (`build-community-facts --profiles` runs `facts:tiers --missing` first).
- App: `components/community/Facts.tsx` alone draws them, so the Explore pages of the three levels, the compare cards, the opened list and the Picks card changed with it. Perks and Good to know side by side, Heads up across under them where there is any; opened, Heads up comes second.
- Web: the client's page (`PlaceFacts.tsx`, words in five languages), both lists of `/review` (three columns, English and Chinese), the site (`PicksPhone`, the text of the buyers and agents pages, `app-place.jpg` taken again).
- Every place that had facts: 106 metro areas and 251 cities sorted, none failed; the communities are running (`facts:tiers --missing`), their stored pages after.

**Decisions**:
- A fact nobody sorted falls to Perks or Good to know by its old side, never to Heads up.
- Two rules the thirteen places taught the prompt: work that ends is not a heads up; what only people from elsewhere pay is not one either.
- The tab of Compare keeps its name, Trade-off (the owner named it on 2026-12-30).
- The words the older apps ask the dictionary for stay in it.

**Issues**:
- 14% of a metro area's facts and 10% of a city's are a heads up: railways, city taxes, no sewer, a limit on changing a house. Forty of the cities' read one by one: all last.
- `rank.test.ts` holds a page of 10,000 homes under 400 ms and fails when the Mac is rendering films (load over 300): 430 and 535 ms in the full run, passes alone.
- `community:facts-ask --batch` (phase1561) began before this was on main, so what it finds has no heads until `facts:tiers --missing` passes over it.

**Resolution**: looked at on a simulator with this branch and the real rows (Windward, Marietta, Greater Atlanta, Compare, Picks, in Chinese too), on `/p/<code>?preview=1`, and `/review`'s two lists on a local page, not signed in. Typecheck, lint, tests, unreachable files pass.

**Next steps**: the OTA on the owner's word: until it, phones draw the two heads as before. App Store screenshots show the old block.

## 2026-12-30 23:02 UTC — phase1561: Facts for the thousand most sold communities without a film, and every one on the KW list

**Objective**: owner, to the offer of researching the 1,000 most sold communities that have a basic card and no film, about 33% of the Codex week: 「做」, then 「包括kw名单上的所有」.

**Actions**: `community:facts-ask --batch` reads the slugs from stdin, passes over places asked before, asks for no sections and stops at 85% of the plan's week. Lists `facts-kw.txt` (274) and `facts-top.txt` (1,000) in `~/.config/percho/session-notes/basic-cards-facts-2026-12-30/`.

**Decisions**:
- By sales alone the first thousand held about 250 rows that are a part of a community and carry the whole's sales (`windward-place`: Windward's). A row counts only where the feed's names hold its own name, and once a community; the places left out were made up from further down the order. The last of the thousand has 13 sales in two years.
- Of the KW list's 583 communities: 266 had been asked, 274 are added, 16 are in the thousand, 27 have no row in our table, so nothing to hang facts on.
- No sections now: `community_facts.section` is not in the database (its migration waits for the owner's word), and each ask had spent 3k tokens on an answer that could not be kept.
- English only; the translation is owed.

**Next steps**: totals when it ends; the 27 names without a row; `facts:sections --missing` once the column is there.

## 2026-12-30 22:57 UTC — phase1562: basic cards on the Search map, four options drawn

**Objective**: the owner asked whether the map can show the places with a basic card without polluting the ones with a film, and for a few options to look at (「有没有办法在地图上也能显示基本卡同时呢 … 又不要污染了其他视频卡。你给我出几个方案看看。」).
**Actions**: `apps/web/public/demos/map-basic-v1/index.html` — five phones on real maps (today, A to D), moved together between Alpharetta (16 filmed, 69 basic in one view at street zoom) and Tucker (0 filmed, 46 basic). The places, covers and schools are the database's, one a community (same name within 3 miles). Nothing in the app or its API changed.
**Decisions**: what holds in every option — the filmed marks keep their size, place and colour and lie on top; the counts at the metro band count films only; a basic place never wears a photograph, since there are thirteen times as many of them and a third of those drawn share a cover with another community; one too close to a filmed mark waits for a closer zoom. A (recommended): small green points, a few from the homes band, most at street zoom, the card only after a tap, and the foot row filled with basic cards only where the view has no film. B: names only. C: a switch, off. D: only where the view has no film.
**Issues**: a grey point was the first idea and is taken: schools are grey points at street zoom.
**Resolution**: awaits his letter. Not built.
**Next steps**: on his letter, a separate read for the basic places of a view (the present map read must not get slower), then the marks, then an OTA.

## 2026-12-30 22:37 UTC — phase1560: the refresh of the homes for sale no longer stops on a photo with no address

**Objective**: get `com.percho.fmls-refresh` through its run again.

**Issues**: the 13:17 Pacific run ended with "Cannot read properties of undefined (reading 'startsWith')": the feed handed back a photo row without `MediaURL`. The job reads everything before it writes anything, so that run changed no home at all: none updated, withdrawn or brought in. The phase1556 entry says only the homes refused with 429 were missed; that was wrong.

**Actions**: `galleryFromMedia` passes over a photo with no address; the row's type says the address may be missing; a test.

**Next steps**: read the log after the 19:17 run.

## 2026-12-30 22:12 UTC — The Explore page of a place with no film shows the cover alone (phase1559)

**Objective**: owner, told that the photographs that are not the cover are on the Explore pages: 「可以留在存储里 但是不要留在explore里」.

**Actions**: `coverPhoto` in place of `stillPhotos` (`lib/basic-cards/stills.ts`, tested): a community's, a city's and a metro area's page is sent one photograph. `/review`'s Basic hint says the others stand by and are not shown. Server only: no OTA.

**Decisions**: no file and no row deleted. The others are what comes up when a reviewer takes a cover off.

**Learnings**: a page's sections take their photographs from the same list, so the Community section's row of pools and courts goes with them (it needs two), and Convenience keeps a photograph only where the cover is itself a landmark near by. The figures and lines of both stay.

**Resolution**: typecheck, lint, tests and the unreachable-file scan pass. Not looked at on a screen.

**Next steps**: none owed.

## 2026-12-30 22:08 UTC — phase1558: facts under three heads, tried on 13 places and drawn three ways (`/demos/fact-tiers-v1`); nothing in the app changed

**Objective**: owner, of a place's Facts: 「good to know and tradeoff 听着有点吓人 比如什么路要在2027年关闭 这是一个信息 但是不会过于影响生活 我们可以分成三个档位 明显好的 不好不坏的 需要注意的」, then of the proposal 「好先demo」. Part: facts, page layer, all three levels.

**Actions**: `apps/web/public/demos/fact-tiers-v1/index.html`. Ten communities (seven drawn at random from those with a page, a cover and four facts or more; Windward, Silverton and Breckinridge Station named), Marietta, Bellevue and Greater Atlanta: the 130 facts their pages print, sorted by one Codex run a place into **Perks**, **Good to know** and **Heads up**, each place twice. Nothing written to the database, no fact reworded. The page draws today's block beside three layouts (A one column; B two halves, the right one Heads up where there is any; C Perks and Good to know in halves with a Heads up strip under them only where there is any), the opened list, and where each fact was and went, in Chinese and English.

**Decisions**: Heads up takes both of two things: it lasts (still so in two years; the building work itself does not), and it weighs (could change the choice of place, about $1,000 or more, stops an ordinary use of the home, or is there daily with no way round). In doubt it is Good to know; an empty Heads up is a good answer and its head is not drawn. A school's score, high or low, is Good to know. That goes against his rule of phase1393 (under the state's figure, Trade-off) and is put to him on the page.

**Learnings**: of 61 lines under Trade-off, 14 are a Heads up, 45 Good to know, 2 a perk; of the 26 a page shows before a tap, 3 are a Heads up. The cause is the ask, which has two lists and no place for a plain fact, and puts "a change that is coming" near the top of the second. Eight of the 13 places have no Heads up. The two runs agree on 127 of 130. 2,700 tokens and about 8 seconds a run; about 1,300 places have facts, so about 3.5M tokens for all.

**Issues**: one fact is wrong under Heads up: Marietta's $1,500 tuition is paid only by those who live outside the district. Said on the page. All eight ws worktrees were claimed; the work was done in the session's own worktree.

**Resolution**: checked in headless Chrome at 390 pt, every place in both languages: no overflow, every fact in the list and in the table. Trial script, prompt and answers: `~/.config/percho/session-notes/fact-tiers-2026-12-30/`.

**Next steps**: his letter, the three names, and the school scores. Then: a column for the tier (migration), the sort for the places that have facts, the ask giving three lists for new places (a version row), and every screen that prints the two lists (Explore at three levels, compare, Community Picks in the app and on the web, /review). The films read the two old sides and are not touched.

## 2026-12-30 22:05 UTC — phase1557.1: OTA of the one-photograph card, to 1.3.0 and 1.2.0

**Objective**: the owner's 「ota」, to the question whether the empty progress line under a basic card's photograph should go now.

**Actions**: the app half of phase1557 (8 files, one patch for both bases) laid on the newest update of each runtime, never from main. `CommunityFace.tsx` mended to the bases' own lines (they have the city's rail and no card page).

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `637fa44d-5318-40fb-b04e-601ed9bae3df` | `1175ffcc-6973-4fdc-90ef-d7d60442bc22` |
| 36 | 1.2.0 (`18e8bc6a`) | `2c75f39b-6152-4466-8a3d-cff0fc936083` | `ee17ebbd-27f4-4bce-b94b-3628f102d302` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/basic-card-cover-ota-2026-12-30/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept, and it now stops if the slideshow is in the bundle).

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,708 and 1,701), fingerprints as before, production's server only, the newest update live was the base expected, both tags on the remote. The 1.3.0 code looked at in the simulator: a community, a city and a metro area. **Not seen**: the 1.2.0 bundle on a screen, a real phone.

**Storage** (his question): playing the photographs stored nothing, it only showed files already there. The basic cards' photographs are 19,972 files of their own, about 3.5 GB (181 KB each, from 200 drawn at random); the other 16,890 rows point at photographs the films already have. The ones that are not the cover are on the Explore pages.

**Next steps**: none owed.

## 2026-12-30 21:56 UTC — A basic card is one photograph, the best the place has (phase1557)

**Objective**: owner, having seen the basic card on his phone: 「基本卡 不要视频 就一张最好的照片当封面就行」. It takes back the card that plays its photographs like a film (his 「和视频完全一样的感觉」 on `/demos/basic-cards-v1`; phase1534, 1554).

**Actions**:
- `coverFirst` (`lib/basic-cards/photos.ts`, tested): which photograph is the cover. `readStills` puts it first, so the card, Search's row and map mark, the Explore page and a shared link open on the same one; `/review`'s Basic list shows it first and its hint says so.
- `coverCard` (`card.ts`) in place of `timedStills`: the card is sent one photograph, one label, one line, one credit. `stills` stays a list, because the phones out there read one.
- App: `CardStills`, `lib/feed/stills.ts` and "a tap goes on to the next" are deleted; the card draws its photograph as any photo card does, without the progress bar.

**Decisions**:
- The best = the highest `appeal` among the kinds few communities have (entrance, from the air, clubhouse, water, golf) that reach 7; else the highest among the common kinds; a landmark only where the community has none of its own. By `appeal` alone it was a pool, a gym or half a sign in too many of 24 communities looked at in the card's own crop; as stored (entrance always first), a sign cut in half came before a lake. The floor of 7 was tried on 14 of the 123 communities it changes: treetops gave way to courts, a green, a street. Read when asked for, not written: no row changed, no model call, and what the running batch adds follows it.
- 1,287 of the 8,078 communities with photographs of their own open on another one than before. Cities and metro areas keep their first, which was their highest already.
- The other photographs stay on the Explore page, where they are swiped by hand. The batch still looks for three to five for that reason.
- One line, the first the card had: what homes sold for; a city's first good fact; a metro area's size. The other lines are on the Explore page.

**Issues**: `biome check --write` run from the repo's root took the root's config and rewrote the web files in tabs; put back. Run it inside `apps/web`.

**Resolution**: typecheck, lint, tests and the unreachable-file scan pass. Four cards (two communities, a city, a metro area) looked at in the simulator on this branch's code and server, writes kept back: a still photograph, no bar, unchanged after ten seconds. Phones get the one photograph from the server at once; until an OTA they draw an empty progress line under it. **Not seen**: a real phone, `/review` signed in.

**Next steps**: the OTA, on the owner's word.

## 2026-12-30 21:45 UTC — phase1556: the photograph batch leaves the FMLS feed to the others

**Objective**: stop the basic cards' photograph batch from using up the feed's hour, which one token serves for everything (5,000 requests).

**Issues**: at 13:17 Pacific the refresh of the homes for sale began (273 requests a minute) beside the batch (2,400 an hour). By about 13:35 the hour was used up: 623 communities of the batch failed with "Bridge 429 after 5 attempts", the refresh failed on over 200 homes, and a buyer who looked an address up until 14:28 may not have got the house itself. The batch was stopped at 13:44.

**Actions**: `apps/web/lib/mls/feed-allowance.ts` (new, tested); `BridgeClient` keeps what the feed's last answer said is left of the hour; `scripts/admin/basic-card-photos.ts` asks it before each request.

**Decisions**: a batch stops for the hour once 2,500 are left, and rests from an hour before each refresh to an hour after it began, so the refresh starts on an hour the batch has not used. The refresh itself is as it was.

**Resolution**: the batch starts again by itself and passes over the places already made; the failed ones are among what it makes. Homes the refresh could not read are read again at 19:17.

**Next steps**: count what is still FAILED when the batch ends; look at a wall of the new photographs.

## 2026-12-30 21:42 UTC — phase1554.3: OTA of the basic card and the new comparison, to 1.3.0 and 1.2.0

**Objective**: the owner's 「ota」, to the question whether the card of a place with no film (phase1554) and the new comparison (phase1553) should go to phones together.

**Actions**: the app half of both phases (79 files, one patch for both bases) laid on the newest update of each runtime, never from main. Mended to the bases' own lines: `CommunityFace.tsx` (the bases have the city's rail and no card page), the tap routing in `feed.tsx`, imports in `saved.tsx` and `community/[slug].tsx`. The held card page and Android's part are not in it.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `90a40b68-a90c-418b-8966-90045391e29e` | `637fa44d-5318-40fb-b04e-601ed9bae3df` |
| 36 | 1.2.0 (`18e8bc6a`) | `93f00db0-d783-469f-b626-93cc17e57f33` | `2c75f39b-6152-4466-8a3d-cff0fc936083` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/basic-cards-ota-2026-12-30/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept).

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,715 and 1,708), fingerprints as before, production's server only, the newest update live was the base expected, both tags on the remote. The 1.3.0 code was looked at in the simulator: a community's card, and communities, cities and metro areas compared, one with a film beside one without. **Not seen**: the 1.2.0 bundle on a screen, a real phone, the card's buttons signed in, Search on this base (seen on main's code).

## 2026-12-30 19:51 UTC — The older films' wrong pictures: every change on a page for the owner (phase1555)

**Objective**: the wrong pictures, names, lines and number cards in films
already on show, laid before the owner one by one before any of it is touched
(owner, 2026-12-30: 「给我网页 review」).

**Actions**:
- `/demos/older-films-review-v1`: 255 films, 646 cards in ten parts. The old
  picture and the one to take its place side by side, the reason in a line, the
  words spoken over it; two or three buttons a card, and one line to copy back.
  First the part that needs his word: a film that tells of another place, the
  25 lines that change with their pictures, 4 number cards on the wrong school,
  13 replacements I am least sure of.
- 406 pictures to replace, 127 to take out, 153 names to put right. Every
  replacement was looked at beside the one it replaces; 85 of them are listing
  pictures the library does not hold yet, 254 are held already.
- No film, no run, no photograph was changed, and no money spent.

**Decisions**:
- A picture of a public place goes under that place's own name where the line
  is about it; it is replaced by the community's own where it is not. A label
  is the smallest change there is, so it was tried first (153 of 686).
- No film loses its other lines: they stay word for word, and only a sentence
  whose picture was its only ground is changed or goes.

**Issues found on the way**:
- **The listing agent's own caption** (`Media.ShortDescription`, on about half
  the pictures) names the place, and nothing reads it. Laid against 22,843
  pictures of 975 films on show it found 43 more films with a wrong name.
- **Overlook (Marietta)**: its own five facts, and three lines of its film, are
  of another Overlook ten miles west. The research took the namesake.
- **Echols Farm (Hiram)**: a line said what only its picture showed (a public
  garden elsewhere); no fact stands behind it.

**Next steps**:
- His answer comes back as one line of card numbers. The numbers, every
  decision and the 85 listing pictures are kept in
  `~/.config/percho/session-notes/kw-north-atlanta-list-2026-12-29/older-films-review/`
  (`items.json`: number to film and shot).
- Then the three gaps in the pipeline: store the agent's caption with the
  picture and let the place check (phase1518) read it; hold a community's own
  facts against the streets its homes stand on; hold a told line to its facts.

## 2026-12-30 19:24 UTC — A place with no film has a card in the app, a page and an answer in Search (phase1554)

**Objective**: the basic card of `/demos/basic-cards-v3` in the app (owner,
2026-12-30: 「新的Explore好了 可以接着做了」): every community, city and metro
area with no film is found by Search, plays its photographs as a film plays,
opens the redesigned Explore page, and offers to have a tour made.

**Actions**:
- Server: `lib/basic-cards/read.ts` + `GET /api/mobile/basic` (one place, or a
  city's communities with `?in=`), in the pool's own shape with `stills` where
  the film would be; timed lines, labels and credits as a film's.
- Search: `basic=1` (sent by this build only) adds those places after the
  filmed ones, each community once; metro areas are a new group, `areas`.
- Explore: the same detail readers and components (phase1540, 1551), with
  `basic: true` asked for by the app's routes and by `/watch/…`. The website's
  own `/city` and `/c` pages do not ask, and answer as they did.
- App: `CardStills`, `TourButtons`, `lib/feed/stills.ts`, `lib/place/tour-ask.ts`,
  `lib/place/basic-deck.ts`; Search's rows and map for a metro area; Saved asks
  once for a place the pool does not hold; the lines in four languages.
- A shared link of such a place opens on its first photograph, not on black.

**Decisions**:
- Not in the feed (owner: 「暂时不进feed」): the pool is unchanged.
- A film always wins: `stills` is not read beside a `videoUrl`, and a place's
  card is asked for by both roads at once.
- A community's shared things are said as a plain list, without "and": the
  phone translates lists word by word.
- A metro area found alone is shown from far out (0.55°), not at street level.

**Issues**:
- "From the air" came out as 「来自 the air」, taken for "From {x}"; the test of
  the card's lines now holds the two that another line's pattern takes.
- The phase was 1553 until another session's 1553 (comparing places) merged.

**Resolution**: seen in the simulator against a local server of this branch
with every write kept back: the three cards, the next photograph on a tap,
Explore at the three levels, a city's Communities, both buttons signed out,
Search for a metro area, a city and a community. NOT seen: the buttons signed
in, and a saved city with no film on the Saved tab (tests only).

**Next steps**: OTA on the owner's word. Photographs are still being picked
(3,202 communities, then 5,036 new ones); a place is found once it has one.
Communities near each other with no photograph of their own share their city's
landmark, which shows as the same picture several times on the map.

## 2026-12-30 18:50 UTC — Communities, cities and metro areas side by side, one screen (phase1553)

**Objective**: build the side-by-side drawn on `/demos/compare-v9`
(phase1548). Owner, 2026-12-30, of its four questions: 「按照你建议的…都会区也
是可以收藏」, and of the tabs: 「TradeOff 里边其实都是数据的罗列…把第一个部分换成
TradeOff…第二个 section 换一个名字」. So the Facts tab is **Trade-off**, and the
measures' tab is **Numbers**.

**Actions**:
- One screen for three routes, `components/compare/CompareScreen.tsx`; the
  rows are drawn by `CompareTabs.tsx`. A place is a lane, a measure is a row, a
  figure over a thin bar. What a tab says is a pure module a level:
  `lib/community|city|area/compare-rows.ts`, on `lib/compare/rows.ts`.
- Community: Trade-off · Numbers · Community · Homes. Photographs with their
  words in Community, violent crime of the community's city (stated, no lane
  marked), the month of owning with the mortgage in it (`PayCard`, the page's
  own calculator, down payment and rate typed or slid).
- City: Trade-off · Numbers · Life · Cost. New: what each city is (photographs
  its film shows, a kind a row), schools as a share of the state's top 10%,
  largest employer, works from home, the drives by place.
- Metro area: Trade-off (a topic at a time) · Numbers · Counties · Weather.
  New route `/compare-areas`, 2 to 3 of them.
- `lib/saved/pick.ts`: what on Saved can be compared, and with what. Metro
  areas are picked among themselves; their tile says "Metro area", as their
  card does, where it said "City".
- `photos[].shows` on the community and the city answers: what a photograph
  shows (`packages/shared/src/photo-kinds.ts`), from the tags already kept.
- `page_data.costs` of a metro area, and `costs` on its answer: income tax,
  property tax, insurance (`pnpm --filter @percho/web area:costs`,
  `lib/cities/area-costs.ts`). Written for Greater Atlanta (4.99%, 0.81%,
  $2,961) and Greater Seattle (none, 0.85%, $1,516). No migration.
- Gone with the old screens: `CompareVisuals.tsx`, both `compare-visuals.ts`,
  `ExploreCharts.tsx`, and what only they read in `explore.ts`, `city/page.ts`,
  the tokens and the dictionary.

**Decisions**:
- One basis a row for every lane: the middle sale where every city has one,
  else the Census value for all of them; the people in ZIP codes, else those
  inside the limits. A city in Georgia so stands beside one in Washington,
  whose sales are not on file.
- Green is the end worth having, and only past a gap that matters. People,
  growth, jobs, weather and crime are never marked.
- A row only one place has is left out, not drawn with dashes.
- Property tax is read by code (Census median bill over median value). The
  income tax and the insurance have no public door, so they are given by hand
  with their source; insurance is one study for the same $350,000 home in 2024.
- Georgia's Facts say insurance "averaged $2,869" (another study). While the
  area has a stored premium, that line is kept off the comparison's first tab
  and stays in the sheet of all facts.

**Issues**: I had told the owner metro areas could not be saved. They could
(phase1461); they could not be picked for a comparison.

**Resolution**: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm unreachable`
pass. Seen in the simulator on answers served from files: 2, 3 and 5 places,
Alpharetta beside Bothell, Atlanta beside Seattle, picking two metro areas on
Saved, and the city and area screens in Chinese.

**Next steps**: phones need an update (「ota」) for the screens; `photos[].shows`
and `costs` are served from this deploy, and an older app ignores both. A new
metro area needs `area:costs` before its comparison has the tax rows.
## 2026-12-30 18:50 UTC — phase1551.1: OTA of a city's and a metro area's Explore page in sections, to 1.3.0 and 1.2.0

**Objective**: the owner's 「Ota」, to the question whether the two pages should go to phones now.

**Actions**: phase1551's app half laid on the newest update of each runtime (phase1540.1's), never from main. One patch, 25 files, serves both bases. What was mended to the bases' own lines:
- The bases had no `CityBody.tsx` (it came with the card page, which is held). It is in them now, as main has it; `app/city/[slug].tsx` is main's without the Android status backing, which the bases lack.
- `ExploreSections.tsx` is main's without `lib/gesture/row-touch`. `CardPage.tsx` is not in the patch.
- `violentCrime` is on a city in these updates: the hold on a city's crime figure was lifted by the owner on 2026-12-30 (「放吧」). The script now refuses an update WITHOUT it, and one with crime on a metro area.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `3b20ea85-0351-4f77-a8c0-d68ba35b4c72` | `90a40b68-a90c-418b-8966-90045391e29e` |
| 36 | 1.2.0 (`18e8bc6a`) | `d5a02836-88eb-4cec-a770-282546719f5c` | `93f00db0-d783-469f-b626-93cc17e57f33` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/city-area-explore-2026-12-30/ota/` (`run.sh`, `patch.diff`; the earlier updates' "not lost" checks are kept, two of them pointed at the files the code moved to).

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,648 and 1,641), fingerprints as before, production's server only, the newest update live was the base expected, what production lists after is what was sent, both tags on the remote. The 1.3.0 bundle was looked at in the iPhone 17e simulator against production before publishing: Alpharetta, Greater Atlanta, and Windward, whose page shares the parts that changed. **Not seen**: the 1.2.0 bundle on a screen, a real phone, another language on screen.

**Next steps**: none owed. Still his to say: `city:crime` for the cities without a figure (free, about three hours).

## 2026-12-30 18:32 UTC — The city and metro area answers read side by side (phase1552)

**Objective**: phase1551 made `/api/mobile/city/<slug>` about 0.2 s slower
(median to first byte, Alpharetta 0.56 → 0.82 s, Atlanta 0.49 → 0.71 s,
Bothell 0.46 → 0.56 s). The owner's rule is that latency does not regress.
**Actions**: `lib/cities/detail.ts`, `lib/cities/area-detail.ts`,
`lib/cities/peers.ts`. Reviews, the cost of holding, prices, peers,
communities, facts and the found links were each awaited after the film and
after one another; they now start together before the film's reads and are
gathered after them. `fetchCityPeers` takes the prices as a promise, so its own
two reads do not wait. The area's facts, reviews and cities do the same.
**Decisions**: the same reads, no cache and nothing left out, so nothing can be
stale. The database sees the same number of queries, closer together.
**Resolution**: the five answers (three cities, two areas) from the branch are
the same as the live ones, field by field. `pnpm check` passes. Live after the
deploy, median of seven (before phase1551 → phase1551 → now): Alpharetta
0.56 → 0.82 → 0.52 s, Atlanta 0.49 → 0.71 → 0.46 s, Bothell
0.46 → 0.56 → 0.39 s. Areas, before phase1551 → now: Greater Atlanta
0.49 → 0.53 s, Greater Seattle 0.50 → 0.46 s, both within the spread of one run.
**Learnings**: a new read added to these two answers belongs in `reading`, not
in an `await` of its own.
**Next steps**: none here; the phones get phase1551 by OTA on the owner's word.

## 2026-12-30 18:27 UTC — phase1551: a city's and a metro area's Explore page in sections, with Work

**Objective**: the pages drawn on `/demos/explore-city-area-v2` built in the app. Owner's answers 2026-12-30: Crime on the city page 「放吧」; Work's sources 「可以」; Work beside the Facts 「可以」; What's next and one natural-hazard rating kept, 「放在后面」; every school and the state ranks behind a link at Schools' top right; then, of the metro area, 「不要 crime 了，都会区的 crime 不好定义，地方太大了，就只专只放这个工作的」.
**Actions**:
- City page: Facts, then Price (median sale price, the city on a line among its area's cities, the payment calculator without HOA), Communities, Life, Schools, Convenience, Work, Getting around, Crime, People, What's next, Natural hazards. `lib/city/sections.ts` (pure, tested), `components/city/CitySections.tsx`. The one sheet left is Schools'.
- Metro area page: Facts, then Where to live, Price, Work, Getting around, Weather. `lib/area/sections.ts`, `components/area/AreaSections.tsx`. Shared marks: `components/charts/SectionMarks.tsx`; the cards are the community page's own, exported from `ExploreSections.tsx`.
- Server: the city answer gains `peers`, `communities`, `work`, and `violentCrime` again (the hold constant is removed); the area answer gains `work`, a photo a part and a price a city.
- Work data: `lib/cities/work.ts`, kept in `page_data.work` by `city:work` and `area:work`. Residents' fields and work from home from the Census (ACS five-year, through Census Reporter), an area's jobs from the Bureau of Labor Statistics, employers and job centres copied from the place's own Facts by Codex; code drops any count or name the Facts do not contain. New prompt track `work.figures` v1 and part `work`.
- Removed with the tiles: `ExploreSheets.tsx`, the tile, the ranking badges, the history timeline, the drive bars, and the helpers only they read.
**Decisions**: a section with nothing behind it is absent. Schools' best is named from the same list its dots come from, not a publisher's. A stop's large figure is the mean of off-peak and rush, as the card prints it. Up to six counties are bars, more are dots on a line. A part with no city cover takes its city's film poster (Seattle).
**Issues**: the batch wrote all 91 places, but Greater Atlanta came back without its two job centres; three dry runs all gave them, so it was run again and has them. A single Codex run can leave a line out, so some city's employers may be missing the same way. The simulator bundle kept production's host until built with `--reset-cache`.
**Resolution**: `pnpm check` passes. Looked at in the simulator from this branch's server: Alpharetta, Bothell, part of Suwanee, both metro areas. Not looked at: a real phone, the other languages on screen.
**Gaps**: of the 91 places, 32 have no employers and 64 no job count in their Facts; the page leaves those lines out. Most cities have no stored crime figure and so no Crime section: `city:crime` fetches them (free, about three hours), not run.
**Next steps**: the owner's 「ota」. Phones have none of this until then.

## 2026-12-30 18:24 UTC — phase1550: a film's photographs are chosen first, and only the ones it shows are enlarged

**Objective**: owner, 2026-12-30, on my proposal of the morning: 「咱不是已经把惯性改成先选读再放大了吗？你还没改吗？」. Half of it was done (phase1474 had put reading before enlarging, so refused photographs were not enlarged); every usable photograph of a film's places still was, before the plan looked at them. Of 1,936 enlarged on the batch's boards, 490 were shown, and enlarging was what bounded the batch.
**Why it had waited**: the plan leaves out a photograph too small for the screen, and measured it as it lay: 1,024 px as taken, 2,048 px enlarged. One place in the code did so (`computeFinalShots`, with the clip length beside it).
**Actions**:
- `lib/poi/enlarged-size.ts`: `playedSize` says how large a photograph is when a film shows it — the enlarged file's own size where it is made, what `enhance.py` will make of it where it is not, as taken where enlarging failed or the enlarged file was turned down. A test reads the two limits out of `enhance.py`.
- `tour-steps/enlarged.ts`: `enlargeShown` asks for the photographs of the plan, waits for them (the wait of phase1510, now by photograph as well as by place) and names those that came out unfit: too small after all, or with words that would not come out. A new community film with one of those is planned again without it; a city's and a board's say so in the step's line.
- `tag` sends ahead only photographs with words or a map pin to take out, and those whose enlarging failed: what becomes of them is known only when it is done.
- `pnpm tour … --steps plan` waits for the film's photographs after the plan, so a board is looked at with the large files; `generate` asks again (a film planned on the admin's page) and refuses with `still_enlarging` while any is on its way, so no clip is cut from a small file.
- The admin's photo table queued every photograph it drew: of a tour's, only the ones in the cut now.
**Decisions**: no prompt and no rule of choice changed, so no version: a wording under `plan.rules` 2. It holds at the three levels, since the enlarging sits in the runner; a city's and an area's choice never read the enlarged size.
**Verified**: against all 76,582 photographs already enlarged, "too small" foreseen and "too small" made differ for 2 of the 75,943 no words were cut from. Twelve communities of the batch planned twice with nothing written, once as they stand and once as if nothing had been enlarged: the same photographs, order, moves and lengths, all twelve, and again for the eight whose wider choice needed no paid read. Three photographs no film shows asked for and enlarged for real: 16 seconds, the sizes foreseen. `pnpm check` clean.
**Remaining**: not yet run on a batch. Boards run 24 at once because that kept up with the enlarging; more may now.
**Next steps**: measure boards an hour on the next batch and set `--api-parallel` by it.

## 2026-12-30 18:24 UTC — The homes-site links on 69 older community pages (data only)

**Objective**: owner, 2026-12-30: 「可以做」, on the pages without Redfin, Trulia, Homes.com and Realtor.com that phase1519.1 left for his word.
**Actions**: `community:profile <slugs> --apply` for the pages that lacked them, after `ensurePlaceLinks` had found 22 cities and five counties (Habersham, Oconee, Banks, Fayette, Spalding) and stored them in `place_links`. The profiles were compared before and after: links added, nothing gone; two Dunwoody pages' shares of words moved by a point or two, since one more community counts.
**Resolution**: it was 80 pages, not the 60 I had said. 69 have the four links now, checked on the address the app reads (`/api/mobile/community/<id>`), not on the website's page. 11 do not: nine in the City of Mulberry and Big Canoe, for which no Redfin page was found (`place_links`, `redfin: null`), and Fripp Island, which is in South Carolina.

## 2026-12-30 18:11 UTC — phase1549: /review's On show counts the basic cards too

**Objective**: Owner, on the split of On show into Video and Basic: 「上线的数量应该包括基本卡」.
**Actions**: The On show tile is films on show plus places with a basic card, on every view of `/review` (`Tabs` in `QueueHead.tsx`; `countBasic` is now read beside the queue, three head counts of ~80 ms at once). A dash when the cards could not be counted, never the films alone. The line under the tiles says both kinds.
**Decisions**: The figures on To make (listed, researched, on show, share of FMLS sales) stay films alone: they say what is left to film. The app does not draw basic cards yet, so the number counts places that are ready, not yet seen by a buyer.

## 2026-12-30 18:08 UTC — phase1548: compare for metro areas and cities drawn, and the community compare gone over again (`/demos/compare-v9`); nothing in the app changed

**Objective**: owner, 2026-12-30: 「类似community层面的compare 现在设计一下area和city的compare 给我demo」 and 「同时再 review 一下小区这四个部分，因为最近我们的嗯小区 Explore 页面还有 Facts 等也有一些变化」.
**Actions**: `apps/web/public/demos/compare-v9/`: `index.html` (Chinese: what was found, what is asked), `app.html` + `app.js` (one screen for the three levels, `?level=community|city|area&tab=…&set=2|3|5|x&old=1&pics=0`), `data.js` (figures and facts as the live API gave them on 2026-12-30, with the outside figures below).
**Findings on the community compare as it stands** (`app/compare-communities.tsx`):
- Facts prints every line. It was drawn for three a side; Windward has 7 and 7 now. Proposed: three a side, "All 14" for the rest, as the Explore block does.
- Homes still says "A month to hold, before the mortgage" (Windward about $1,080) where the community's page has the whole month with the mortgage (about $6,000). Proposed: the page's calculator in lanes.
- Community ticks Windward's pool and tennis as "shared by the association"; the research and the page say they are a club's, paid for apart. Proposed: an "Extra fee" mark.
- Figures written otherwise than on the page (3,878 / 3,900 sq ft, 0.41 / 0.4 acre), rush drive alone, no sold range, no school rank, no Crime.
**Decisions**: one form at every level (v8's): photographs and names, four tabs, a lane a place, green only where one end is worth having. City: Facts, Trade-off, Life, Cost. Metro area: Facts by topic, Trade-off, Counties, Weather. A row is on one basis for every lane: the sold price where every city has it, else the Census value; ZIP codes, else the city limits. Crime is in the community drawing (the whole city's, no green) and left out of the city's until the owner answers on the city page.
**Issues**: photographs named by the pipeline are not always of what the name says: "Hillbrooke Courts" is a basketball pad and its first "Pool" is mostly the tennis courts; the demo's two were chosen by eye. A build of photographs side by side needs a kind read from the picture, not from the name. Atlanta's insurance has two figures from two studies ($2,961 for the metro area, $2,869 for the state in a stored fact); the drawing uses the first and leaves the fact off the area's face.
**Assumptions**: figures in the drawing that no table holds: trip to work, works from home and property tax (Census ACS 2020-2024), home insurance (Consumer Federation of America, 50 metro areas, 2024), largest employer, state income tax (from the stored facts). Washington has no sold prices and no school ranks here.
**Next steps**: the owner's answers on the page (photographs or words in Community; Crime; the tabs; saving a metro area, which Saved cannot do today, so there is no way into an area compare). Then store those figures, and build.

## 2026-12-30 18:01 UTC — phase1547.1: no child and no bather on a basic card, and a photograph taken off a card stays off

**Objective**: Trion's card had a splash pad with children in swimwear. A basic card is a placeholder made without a person's pass, so the check itself must keep strangers' children off it.
**Actions**: The check has a question of its own, `people` (a child, or anyone in a swimsuit or without a shirt, near enough to be made out), and `passes` refuses it (`lib/basic-cards/photos.ts`, `ASKED` 2). `card:photos --again` no longer deletes the rows a reviewer took off (`out_at`): they move to position 50 and up, and the landmark or the file is not picked again. All 735 Google photographs already stored were read once more: 64 flagged, 15 taken off by eye; the nine cities left with fewer than three, and Greater Spokane (a watermark, a cemetery stair), were picked again and looked at.
**Issues**: The first try put the rule into the long sentence of `bad`: the model passed the same photographs again. As a question of its own it holds. And `--again` had deleted the very marks that said "not this one".
**Learnings**: One rule, one question. A photograph of the community's own (FMLS) picked under `ASKED` 1 was not read again: the listings' photographs of a pool are almost always empty.
**Next steps**: The listings feed allows 5,000 requests an hour and is refused until 18:38 UTC; then `community:facts --apply` and the photographs of the communities left (3,202 of the first batch, 5,036 new rows).

## 2026-12-30 17:55 UTC — phase1547: rows for the communities and cities homes are sold in that had none: 5,036 and 60

**Objective**: owner, 2026-12-30, after seeing the photographs of phase1544: 「我觉得质量很不错 就这么做」. Every place with sales is to have a basic card (「覆盖率是最最重要的」).
**Actions**: `lib/basic-cards/missing-rows.ts` (which names get a row, and what each is called; tested) and `pnpm card:rows` (dry by default). Applied from the day's read of the sales: 5,036 communities with 19,415 sales, `source = fmls`. Cities with ten sales or more: 42 by `city:add`, 18 the Census Bureau lists no incorporated place for (Conley, Rydal, Augusta by its county's name) by the middle of their sales; all inactive. `card:photos --level city`: 60 made, none failed. `buildHomeFacts` now gives an entry to a community with one to four sales and nothing for sale: its count and names, no figure.
**Decisions**: a sale is a row's by `rowsByCommunity`, as in the weekly count. Left out: one sale (10,525 names), a row there already (585), several places of one name (183), a section or a pod of another (150), no place's name (127), a shortened or a double name (125), a city's name (76), a person's (52). Two sales, not five: he asked for every place with sales, and one sale is as often a misspelling. Vinings, Smoke Rise and Big Canoe have community rows and get no city row.
**Issues**: said to the owner first as 6,510, then 5,344; it is 5,036 with the sections, the people and the shortened names out.
**Learnings**: live reads of `communities` are by id, slug or an index; no request reads them all, so 21% more rows slow nothing. 585 names are of a row that stands more than 3 km from its sales, so the count gives that row none of them.
**Next steps**: once the feed answers again (18:38 UTC): `community:facts --apply`, then `card:photos --level community` for what was left of the first batch and for the new rows. The 5,198 rows with one to four sales are not in the price he agreed to.

## 2026-12-30 17:47 UTC — phase1546: /review's "On show" is in two kinds, Video and Basic; the photograph batch used up the feed's hour and is slowed

**Objective**: owner, 2026-12-30: 「admin review里 上线的分成 基本和视频两种 好管理」. And 「我觉得质量很不错 就这么做」 to the photographs and to rows for the places without one.
**Actions**: migration `20261230145000_basic_card_places.sql` (applied alone; `20261230150000` still waits for the owner): `basic_card_photos.out_at` / `out_by`, and the view `basic_card_places` (a place with photographs chosen and no film on show; service role only). `lib/review/basic-cards.ts` reads a page of twenty, narrowed by level and by a name or a city; `POST /api/review/basic-photos/<id>` takes a photograph off its card or puts it back; `BasicList`, `ShownKinds`, `NarrowBasic`; `?of=basic` in the address. `card:photos` asks the feed every 1.5 s, not every 0.3 s.
**Decisions**: a photograph taken off keeps its row, so it can be put back and is not found again as new. What draws the card in the app must leave out rows with `out_at`. The count on the "On show" tile stays the films'. The basic cards are not in the app yet.
**Issues**: the feed answers 5,000 requests an hour, not only 334 a minute. The batch asked about that many by 17:38 UTC, after 4,887 rows; 381 more were refused, and I stopped it. Until 18:38 every request was refused, the live address lookup's among them (`lib/lookup/fmls-home.ts`: the house itself is not shown). Nothing refused was stored; the same command takes them up again.
**Learnings**: 5,198 community rows have one to four sales in two years and nothing for sale, so `community_home_facts` has no row for them, and the batch, which reads who has sales there, passes them over. To be put to the owner with its price.
**Next steps**: the batch again after 18:38; the rows for places without one.

## 2026-12-30 17:40 UTC — phase1545: the city and metro area Explore drawing with a Work section (`/demos/explore-city-area-v2`); nothing in the app changed

**Objective**: the owner on `/demos/explore-city-area-v1` (phase1543): People stays, the payment calculator stays, why was Crime held, and 「在都会区和城市里应该有一个关于工作的 section … 再设计一下」.

**Actions**: `apps/web/public/demos/explore-city-area-v2/index.html` — the same page with a Work card on both phones. No code in `apps/` changed.

**Decisions**:
- **City Work** (between Convenience and Getting around): up to three figures (jobs in the city or people there by day, share working from home beside the state's, the average trip to work — moved here from Getting around's note), the largest employers as bars with their headcount, and what residents do as one bar of the three largest fields.
- **Metro area Work** (between Price and Getting around): payroll jobs, their change in a year, the unemployment rate; the six largest fields as bars; the job centres by name.
- **Where the figures come from, and what a build needs.** No Work figure is a field today — a city's employers and job count are sentences in its Facts. For the drawing: residents' fields and working from home are Census ACS 2020–2024 (tables C24050, B08301, read from Census Reporter because the Bureau's API answers nothing without a key now); an area's jobs, fields and unemployment are BLS series (`SMU<state><cbsa><field>01`, `LAUMT…03`), November 2026 — they agree with the stored facts (3.1 million; 2,144,200 and +0.9%). The employers were copied by hand from each city's Facts, and the job centres from the areas' Facts. A build needs: the two free reads stored per city and area, and one step that keeps the employers a city's research already found as figures (a word job, so on Codex).
- City unemployment is left off: the five-year Census figure is old and jumps on a small city (Senoia 1.4%).

**Issues**: none in the page. The Census Bureau's API redirects to a "Missing Key" page for keyless calls; Census Reporter's copy answered.

**Resolution**: on show; put to him — Crime on the city page (its history told to him in the reply), whether these sources and the employers step are right, Work beside the Facts that tell the same thing, and the list of what is left off.

**Next steps**: his answers, then the build.

---

## 2026-12-30 17:04 UTC — phase1544: the photographs of basic cards picked so far, on one page for the owner (`/demos/basic-card-photos-v3`)

**Objective**: the owner agreed to rows for the subdivisions and cities that have sales and no row, then: 「不过先给我看看现在挑的照片都是啥」. The rows wait until these have been seen.
**Actions**: `apps/web/public/demos/basic-card-photos-v3/`: 100 communities at random out of the 1,711 rows done when it was built, every one of the 106 cities and 105 metro areas, each photograph numbered in the order the card plays it, with its kind, or the landmark's name and how far it is. Read from `basic_card_photos`; nothing written.
**Learnings**: 1,468 of the 1,711 (85%) had photographs of their own. They are the communities that sell most, so the share will fall. Seen on the page: a listing's photographs of the town square pass as the community's own green (Bentley Ridge shows Marietta Square twice). The check asks whether a picture is good, not whether it is inside the community.
**Issues**: the 6,510 subdivisions without a row, said to the owner, is too many: the match did not take off "Unit 3" or "Ph 2" as `normalizeSubdivision` does. To be counted again with the rules in the code before any row is made.
**Next steps**: his marks; the count again; then the rows, their facts and photographs.

## 2026-12-30 17:01 UTC — phase1543: the Explore page of a city and of a metro area, drawn in the community page's form (`/demos/explore-city-area-v1`); nothing in the app changed

**Objective**: the owner, on the community page of phase1540 reaching his phone: 「不错 类似这个现在设计city和metro area的explore」. A design to look at, with real figures, before anything is built.

**Actions**: `apps/web/public/demos/explore-city-area-v1/index.html` — one page, two phones. The answers of the live API (`/api/mobile/city/<slug>`, `/api/mobile/area/<slug>`, the feed's cards and each city's filmed communities) for five cities (Alpharetta, Atlanta, Suwanee, Senoia, Bothell) and both metro areas are written into the page; styles, icons and the payment calculator are those of `/demos/fact-sections-v1`. No code in `apps/` changed.

**Decisions**:
- **City: eight cards under the unchanged Facts** — Price (the card's median price, where the city stands among its metro area's cities, the community page's payment calculator without an HOA, median rent), Communities (the city's filmed communities, photo + name + price), Life (the film's own places), Schools (one dot a school by level on a line from best to last, the highest named from the SAME list), Convenience (the stores, parks, library and hospital by name, no miles), Getting around (the route of the community page), Crime (the community page's card), People (residents, growth, income and degree against the state). A card with no data is absent (Bothell: no Communities, no Crime).
- **Metro area: today's four tiles opened out, nothing added** (his 「注意不要为了加方块而加」 stands) — Where to live (the parts, each with a picture, its sentence and its cities with their prices), Price and Getting around (the card's figure, then one dot a county on a line with the two ends named; plain bars when there are six counties or fewer), Weather (twelve months of highs and lows as a band, wet days under it). No calculator: an area has no one tax rate.
- **The route's minutes are the card's.** The card's "55 min to Atlanta" is the mean of off-peak and rush (`glance.ts`); the route drew "45 min, 65 rush" at first and the two did not agree. Each stop now shows the mean large and "45–65" under it.
- **One source inside Schools.** The dots are `allSchools` (the state's test measure, as a share); the first draft named the best school from the researched list (another site's rank) and Senoia read "top 10%" over "#161". The named schools now come from the dots' list.
- Left off the page and listed for him by city under the phone: the history timeline, the planned projects, all rankings but one, the county forecast, the hazard ratings, the monthly bills before mortgage, the list of every school, another site's school ranks, store miles and links.

**Issues**: a metro area with 19 counties made Price a list of 19 bars (the page came to ~2,200 pt); drawn as a line of dots it is ~1,900. A city's page is ~2,600 pt against the community's ~1,850 — said to him.

**Resolution**: the page is on show; four questions put to him — Crime on the city page (the city's own tile is held since 2026-12-28 「先不做这块」, while a community's page has shown the city's figure since phase1540), whether People stays, whether the calculator belongs on a city, and whether anything left off should return. Nothing is built before his word.

**Learnings**: draw from the live answer before settling a form — both mismatches above (minutes, school ranks) were only visible with real figures on the page.

**Next steps**: his answers; then the city and area pages built the way phase1540 was (sections module + tests, words in `lang-words`), on main, and to phones only on his 「ota」.

---

## 2026-12-30 16:40 UTC — phase1542: `card:photos` finds and keeps the photographs of basic cards; the batch for every place with sales begins

**Objective**: the owner, told what phase1541 found and that all of it is about $34: 「开始」. Photographs for 8,229 communities, 107 cities and 105 metro areas, stored and shown nowhere yet.

**Actions**:
- `apps/web/lib/basic-cards/photos.ts` (pure, tested): which galleries are opened first, the two asks, what is believed, the order on the card, the landmarks near by.
- `scripts/admin/basic-card-photos.ts` (`pnpm --filter @percho/web card:photos --level community|city|area`): the I/O. A place with its photographs is passed over, so a stopped run is started again by the same command.
- Migration `20261230140000_basic_card_photos.sql`: the table `basic_card_photos`, service role only. The community's own photographs are copied to `listing-photos/basic-cards/…`; a library landmark is a pointer to its `poi_photos` row.
- `BridgeClient.findProperties` takes an order.

**Decisions**: stricter than the trial: a photograph with a map pin is not used, nor one from Wikimedia (39 of the 1,498 landmarks were; 1,322 are left). Google's answers are held to eight miles of a city and 45 of a metro area's core. The asks have a number of their own (`ASKED`, on every row) and no track: they choose what stands in on a card with no film, no part of a film or a page.

**Issues**: the migration of phase1530 (`community_facts.section`) is on main, not in the database, and waits for the owner's word. A plain `db:push` would take it along, so this table alone is pushed, from a folder without that file; its time is set before that one's, so a plain push still works for it afterwards.

**Results**: dry on 20 other communities: 26 s, $0.035, 14 with their own and six on landmarks alone; Hogansville, Waco, Nashville and New York answered from near by.

**Next steps**: rows for the 16 place names with sales and no city row; the list of subdivisions with no community row, for the owner; the totals here when the batch ends; then a plan for the app's card.

## 2026-12-30 16:39 UTC — phase1540.1: OTA of a community's Explore page in seven sections, to 1.3.0 and 1.2.0

**Objective**: the owner's 「上手机 ota」, to a report that named the page and said no update had been sent.

**Actions**: phase1540's app half laid on the newest update of each runtime (phase1532.1's), never from main. One patch serves both bases; four things were mended to the bases' own lines:
- The bases have no `CommunityBody.tsx` (it came with the card page, which is held): the page's own file, `app/community/[slug].tsx`, was changed by hand instead — `place` with its city, `photos`, `crime`, the foot's `beside`, the scroll's keyboard lines, no `open`.
- The bases have no `lib/gesture/row-touch`: the slider and the photo rows do not ask for it there. Nothing turns a page under them on these bases.
- **The bases have no `violentCrime` on a city** (the city's own tile is held): `cityCrime` has its shape written out in `detail-dto.ts` there instead of borrowing the city's. The script refuses a bundle with the city's line in it.
- `CardPage.tsx`'s one line is not in the patch.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `2cfa639f-b2a7-4b14-b475-172cf76c00ef` | `3b20ea85-0351-4f77-a8c0-d68ba35b4c72` |
| 36 | 1.2.0 (`18e8bc6a`) | `ebf1db31-3dcb-4b5e-ad1d-539734118bf8` | `d5a02836-88eb-4cec-a770-282546719f5c` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/explore-sections-2026-12-30/ota/` (`run.sh`, `patch-44.diff`; the earlier updates' "not lost" checks are all kept in it).

**Checks**: a rehearsal on each runtime first; typecheck and tests on each base (1,643 and 1,636), fingerprints as before, production's server only, the newest update live was the base expected, what production lists after is what was sent, both tags on the remote. Both patched bundles looked at in the iPhone 17e simulator before publishing (Windward, top to foot, Crime drawn). The 1.2.0 bundle was looked at in the 1.3.0 app: there is no 1.2.0 app for the simulator here. **Not seen on a real phone.**

**Decisions**: the reference checkout was brought to main the same turn (`cb3ef007d`), on the same word, for his Metro.

**Next steps**: none owed. Still his to say: crime counts and property crime (the FBI import), the tags after facts.

## 2026-12-30 16:04 UTC — phase1541: a photograph for every basic card, tried again on the same 20 communities by the owner's order (`/demos/basic-card-photos-v2`); nothing written to the database

**Objective**: the owner on phase1539: show him what "no suitable photograph" meant; the photograph is only the way in, so keep it cheap, start with the likeliest; the unusual kinds first (gate, a wide view over many homes, clubhouse), the common ones after, a landmark outside the community where there is nothing; and coverage matters most: every place with sales has the card, at all three levels.

**Actions**: a static page, `apps/web/public/demos/basic-card-photos-v2/`. The trial's scripts are in `~/.config/percho/session-notes/basic-cards-facts-2026-12-30/`, not in the repo. Order: (1) up to five FMLS galleries, read as a sheet of 30 thumbnails in one call, stopping once three kinds are found; (2) one call that looks at the few chosen; (3) landmark photographs already in the library; (4) Google landmarks for cities and metro areas.

**Results**: 20 of 20 have photographs: 14 their own, 6 landmarks only; a community with fewer than three is made up to three with landmarks. 73 sheets for $0.030 and 14 checks for $0.007: about $0.002 a community, against $0.017 when each photograph was read by itself.

**Correction to phase1539**: it said 13 of the 20 had no listing photograph of the community. It had looked only at photographs the feed labels, and 88% of them (30,621 of about 34,600) carry no label. Streamwood Glen's and Traditions' entrance signs were among those.

**Coverage, counted**: 8,229 communities with a sale and no film (96% within 3 miles of a stored landmark photograph); 91 cities with a row and no film (`roswell-ga-preview` is a preview row, not a city) and 16 place names with sales and no row; 105 metro areas. All of it is about $34. Of 144,874 residential sales in the window, 119,074 are counted to a community we hold and about 9,800 name no subdivision; at least 16,000 name one we have no row for.

**Issues**: photographs saved by their place in a list were read stale after a re-pick (labels did not match the pictures); they are named by listing and order now. A sheet's check misses some map pins (Lake Wellbrook's second). Google's text search for Waco returned places far away: a batch must hold the search to the city.

**Next steps**: the owner's word on the batch; where the chosen photographs are kept; rows for the 16 places and the missing subdivisions; then a plan for the app's card, on the seven-section Explore page (phase1540).

## 2026-12-30 15:54 UTC — phase1540: a community's Explore page is seven sections, each said where it stands, with a payment calculator in Price

**Objective**: the owner, after six drawings (`/demos/explore-content-v1` … `v6`) and the tags (`fact-tags-v1`): 「先不变facts这块 其他的开始做吧」. Build the settled page in the app: Facts as it is, then Price, Homes, Community, Schools, Convenience, Getting around and Crime, every one in the same form and nothing that needs a tap to be read; the monthly figure is what a buyer pays, mortgage in it, as a calculator they can set; no For sale now, no Market; upkeep is not counted; Sources and "Something wrong on this page?" on one line.

**Actions**:
- `apps/mobile/lib/community/sections.ts` (new, tested): what each section says, shaped from the profile, the page's photos and the tour's stops. A section with nothing to say is absent, never empty. `payment.ts` (new, tested): the month's cost from price, down payment and rate, with the community's own tax rate and dues; no upkeep.
- `components/community/ExploreSections.tsx`, `PaymentCalculator.tsx`, `Slider.tsx`, `SectionGlyph.tsx` (new). `ExploreBody.tsx` is now Facts → the sections → You may also like → Tools; the six tiles and their bottom sheets are gone, and with them the `open` parameter of the page and of `CommunityBody`.
- Removed with the tiles: every community sheet in `ExploreSheets.tsx` (it keeps `HoldingCost` and the parts the city and area pages use), the tile and finding code in `explore.ts`, and `home-facts.ts`.
- `CreditsFoot` takes `beside`, and a community's page gives it "Something wrong on this page?": the two are one line.
- `apps/web/lib/communities/detail.ts` sends `cityCrime`, the city's stored violent-crime rate with the state's and the country's, when the city has one.
- 50 rows in `lang-words/places.ts`; the page reads in all five languages.

**Decisions**:
- **Crime is the city's rate, said as the city's.** A neighbourhood has no figure of its own; the card says "all of Alpharetta, 2025", shows the three rates as bars with their numbers and ends "Whole city, not Windward alone · source: FBI". No word judges it. Only the 11 Georgia cities in `city-crime.json` have one, so the section is absent elsewhere. Counts and property crime, which he asked for, are not stored: they need the FBI import run for each city (`scripts/admin/import-city-crime.ts`). **The city page's own crime tile is still held** (`VIOLENT_CRIME_FIGURE_ON_HOLD`), untouched here.
- **The floods and the fire station are no longer a section.** They remain in Facts where a fact says them, and under Tools (FEMA flood map, crime map).
- **The slider's pan is the gesture handler's, not the responder system's** as `search/RangeSlider.tsx` is. On a pushed page iOS takes a drag to the right for the way back and a responder loses the touch ten points in (seen in the simulator: left worked, right moved a tenth of the way). The pan is on the row, the thumb only drawn; a drag up or down from it is still the page's scroll. On a feed card's page the row says a finger is on it (`useRowTouch`) as the photo rows do.
- **A gesture's callbacks do not share a variable.** `let from` written in `onStart` read 0 in `onUpdate`: each callback is given its own copy of what it closes over. It is a ref now. Worth knowing before the next gesture written with `runOnJS(true)`.
- Without a sold range the calculator's slider runs from half to one and a half times the price said.
- The city and area pages are as they were: their tiles, their sheets, their stacked foot. Rule 11.6: this form is the community's only; nothing here is a rule the other levels share.
- Dictionary rows of the old tiles and sheets were left in place; other screens may read them and a row costs nothing.

**Issues**: "$695K – $1.9M" stood over "$694K lowest sold": the amount rounds and the slider's end was floored. Both round now. A seven-figure price lost its last digit in its box, which does not grow by itself; its width follows the figure.

**Resolution**: `pnpm check` green (mobile 164 files / 1,700 tests, web 348 / 3,599, none unreachable). On the iPhone 17e simulator, this branch's bundle against production, Windward: every section but Crime drawn (production did not send `cityCrime` before this merge), three sliders dragged both ways, a price typed, the page scrolled from a slider row, the foot on one line. **Not tried by hand**: a slider on a feed card's page, Android, a phone in another language, a community without a profile.

**Next steps**: after the deploy, read `cityCrime` in the live answer and look at the Crime card. Phones get this with the app's next update: no OTA without his word. Still his to say: the tags after facts, and with them the `community_facts.section` migration and the 888-community batch.

## 2026-12-30 15:42 UTC — phase1539: which listing photographs a basic card could show, tried on 20 communities drawn at random (`/demos/basic-card-photos-v1`); nothing written to the database

**Objective**: the owner's 「按照你的建议开始做」 and 「开始」 (2026-12-30): the photo trial for basic cards ([phase1537]), and Facts for the cities and metro areas without a film and 50 random communities (running; its result gets an entry of its own).

**Actions**: 50 communities drawn at random (seeded) from the 8,221 with a sale in two years, no film and no facts; the first 20 read. The film pipeline's own code: `pickAcrossListings` for the feed's community photographs, `callVision` for the reading, `initialVerdict` + `aroundNotThePlace` for keep or drop. 247 photographs, $0.33, about 40 seconds. Scripts and photographs in `~/.config/percho/session-notes/basic-cards-facts-2026-12-30/`; no row and no file in Storage. The page shows what was picked, for him to mark, and the places that have nothing.

**Found**:
- 7 of 20 have a card's worth (2 to 5 photographs), 13 do not: five have no photograph of the community in any listing, the rest only roofs and trees from above, or things that cannot be shown to be the community's.
- A pool labelled for the community is often a home's own (`PoolPrivateYN` is not always filled), or a city park's. `community_home_facts.amenity_share` tells them apart for nothing: an amenity's picture is used only where the community's sales name that amenity.
- `amenity_share` is all 0 under five sales because it is not counted there, not because there is nothing. Counting two homes' photographs instead did not work: two houses each have a pool. So under five sales an amenity's picture is not used.
- Free count over the table: 3,852 of the communities without a film have a pool, courts, clubhouse, golf, gym, playground or lake named by their sales. In the trial 7 of the 8 with a named amenity could be made.

**Decisions**: kinds the reader calls "other" are left out (an airport terminal at night came as a community's). The amenity rule is in the trial's script only; it goes into the code when basic cards are built.

**Next steps**: his marks on the page; whether a place with no usable photograph gets a card at all; price for the batch (about $0.027 a community read) put to him.

## 2026-12-30 15:22 UTC — phase1538: a city's places are asked for with what its own work said of them; 98 empty sentences written

**Objective**: the owner, of the 313 places on the 89 city pages with no sentence, to my advice to fill only the well-known ones: 「补吧」. Supermarkets, shopping centres, apartments and stations stay empty.

**Actions**:
- The cause: `city-around.ts` handed the sentence step only the lines of a `known` list it had just looked up, and `film:review live` runs it with `--notes`, which skips that look-up. Every place was asked for with "(nothing)" known, and the ask says to answer nothing then. Pike Place Market, Gas Works Park and Marymoor Park were in the research and in the films all along.
- `lib/cities/said.ts` (new, tested): what the city's last five runs said of each place: the research's three lists and the film's sentence that names it. `city-around.ts` always reads it now, so a new city gets it too.
- A park or a thing to do that nothing is said of is written from what its photographs show (the tagger's descriptions, already stored): Kerry Park's skyline, Groveland Park's pier.
- `pnpm city:around <slug> --again [--try]`: sentences only, asked again for the page's empty ones that something is now known of. Run on the 73 cities with any. On the Codex plan, nothing paid, translated by the same run.

**Decisions**:
- The ask is untouched: he turned down a looser one on 2026-12-28 (「没有很强的说服力」). A `same` row on `around.notes`.
- A name counts for the place called exactly that, or, where one begins with the other, for the place `resolve` put it at. Names alone gave Lake Hills Greenbelt what was said of the Lake Hills homes; `resolve` alone gave a café the farmers market beside it.
- A web look-up of each place (the `place.facts` ask) was tried and taken out: minutes a city, and Kerry Park came out as somewhere to read about a gift of 1927.
- Eleven of the sentences were put back to empty after reading all of them: places a buyer cannot use (a film studio, two residents' pools) and lines that say nothing ("Catch a bus" of a courthouse, "a blue armchair" of a library). Marina Park, one of the eleven, was asked for again and came out good.

**Other levels**: a community's step already reads its research (`tour-steps/around.ts`), but not the photographs. A metro area's page has no such sentences.

**Checks**: typecheck, lint, unreachable files, tests (web 3,599, mobile 1,690). Live, all 89 city pages: 313 places without a sentence before, 216 after (outdoors 48 → 1, things to do 56 → 20); every sentence there is found in zh, ko, es and vi, looked up as the phone does.

**Issues**: Carrollton Greenbelt (18 miles of path) is still empty: each time the writer said "bike" and the second reader took it out as said by nobody. Restaurants the research does not name are left empty, as advised.

**Next steps**: none owed.

## 2026-12-30 15:20 UTC — phase1537: the basic card as the owner settled it (`/demos/basic-cards-v3`), and what Facts for every such place would take of the Codex week; nothing in the app is changed

**Objective**: the owner's answer to `/demos/basic-cards-v2` (phase1534): 「放在卡里面 / 去掉那些小字 / button可以说 ask us to make a video tour / make it yourself 之类的 / 可以用google但是只找地标照片 / 暂时不进feed / 跑全部的facts需要用多少codex」. Draw the card as settled, and answer the last line from what was measured.

**Actions**: `apps/web/public/demos/basic-cards-v3/index.html` (one page; its photographs are v1's and v2's by their full paths). Nothing in `apps/mobile`, no migration, no database write, no model call.
- The two buttons are in the card, over the foot of the photograph, the subtitle and the round buttons above them. "No video tour of … yet" and "Agents: your photos or videos, your name on the tour" are gone from the card and from the Explore page. The photograph's credit stays where a film has it (my reading of 「那些小字」 is the two lines round the buttons; said on the page).
- Buttons: "Ask us to make a video tour" / "Make it yourself"; a city and a metro area have the first alone. The "now" Search phone keeps today's words, since it draws today's app.
- The page states: Google photographs for landmarks only; not dealt in the feed for now.

**Found** (how much Codex Facts take; `~/.config/percho/codex-ledger.jsonl`, the logs' "week N%" lines, `readCodexLimits()` at 15:17 UTC):
- A community's Facts: the ask 29.6k tokens and 163 s, its check 11.0k and 42 s over 1,217 asks since facts v1 (37.2k a community with the asks that had nothing to check), translation about 3.5k (390 calls over 563 communities in the redo of 2026-12-27), the section about 3.3k: **about 44k tokens a community**. A city about 55k and a metro area about 75k before translation (`facts-ask.ts`).
- 1% of the week is 1.07–1.30M ledger tokens on the plan as it is now (three stretches of the research and board loops' readings against the ledger; 28.4M tokens since the window opened at 03:32 UTC today read 23%). Taken as 1.2M: a week is about 120M tokens.
- So: the 8,229 communities with a sale in two years and no film ≈ 360M tokens ≈ three weeks of the whole plan; the 6,119 with five sales or more ≈ 270M ≈ 2.2 weeks; all 22,727 without a film ≈ 1,000M ≈ more than eight weeks; 92 cities ≈ 5M (4%); 105 metro areas ≈ 8M (7%).

**Decisions**: nothing run. The numbers are put to him with what else lives on the same week (films' narration, translation, boards) and a smaller first lot proposed; which places are asked is his.

**Issues**: none.

**Resolution**: page checked in headless Chrome at 1100 and 500 px (7 phones, no script error, no missing image, no clipped text; the "Asked ✓" state looked at).

**Next steps**: his word on Facts (which places, if any); the trial of 20 communities' photographs, the list shown to him, nothing written.

## 2026-12-30 15:11 UTC — phase1535: no facts under the sections; a tag after each fact, drawn three ways (`/demos/fact-tags-v1`)

**Objective**: the owner on `/demos/fact-sections-v1`: 「每个部分加facts有点乱 先不加 然后给每个facts后加个tag如何？」. The facts stay in the Facts block; each carries a small tag saying which section's subject it is about.

**Actions**: `apps/web/public/demos/fact-tags-v1/index.html`, made from the shown page: the twelve tried communities, their real page data, the sections with no facts under them; the Facts block drawn four ways to choose from — A a word tag after the line, B the section's icon after the line, C the tag on a line of its own, and none — each with its height collapsed and opened. The tag is the section the trial gave the fact (phase1530). No app code, nothing written.

**Decisions**: what he took back is where the facts are printed, not the sorting: the tags are the same `facts.section` answer, so the step on main stands and its column and batch are still what the tags need.

**Issues**: a word tag rarely fits on its fact's line — a fact is up to 44 characters and fills the row — so A and C make the opened list 25–45% taller (Windward: 498 pt without, 696 with A, 722 with C); the icon costs nothing but has to be learned. Nearly half the tags read "Community". Said on the page with my leaning (A).

**Resolution**: checked in headless Chrome at 390 pt, locally and live: twelve communities, four drawings each, no facts under any section, no overflow, the opened list carries a tag on every fact that has a section, no errors. Not checked on a phone.

**Next steps**: his letter; then the database column and the run over the 888 communities (his word), and the plan for the page in the app.

## 2026-12-30 15:06 UTC — phase1534: the basic card drawn again on the owner's six points, full-bleed and playing like a film (`/demos/basic-cards-v2`); nothing in the app is changed

**Objective**: the owner's answer to `/demos/basic-cards-v1` (phase1527): 「卡要占满 和视频完全一样的感觉 / 也可以进入explore页面 / 也可以看city community home等button / feed卡下面显示两个按钮 如果想要video tour / 搜索里应该变成搜得到的逻辑 / 照片fmls里挑可以放在片头的 或者找点好看的你想想 不要wiki上质量不行 / 你demo」. Draw that.

**Actions**: `apps/web/public/demos/basic-cards-v2/` (one page, 13 photographs; it also shows five of v1's by their full paths). Nothing in `apps/mobile`, no migration, no database write.
- **The card**: the photographs fill the card and play as a film does: each is held 4.4 s with a slow push in, the film's progress line runs under them, the place label names the photograph, one line of fact sits over each in the subtitle face. Back, heart and share at the top; no mute. The same round buttons as a filmed card: "Homes" on a community, "Communities" on a city, "Cities" on a metro area once it has cities (Dallas–Fort Worth has none, so its card has Explore alone, and the page says so).
- **The two buttons**, two readings drawn for him to choose: A under the card on the page (the card 541 → 456 pt), B inside the card over the foot of the photograph. A city and a metro area have "Ask us to make one" only, as now.
- **The Explore page** of Hamilton Commons, scrollable: photograph at the top, the two buttons under the name, then Price, Homes, Community, Schools and For sale now, all from rows that exist (`community_home_facts`, the profile, the listings' schools, Roswell's home value series). The page says what waits for research (Facts).
- **Search**: now beside after. After, a place with a basic card is an ordinary result (`1 for "hamilton commons"`, a result row, a solid mark on the map) and the two buttons are on its card, not in Search.
- **Photographs**: Hamilton Commons's own listing photographs as in v1; Peachtree City's from 133 FMLS listings (golf cart on the lake bridge, the lake, a path bridge, a golf green) in place of v1's Wikimedia ones; Dallas–Fort Worth's from Google place photographs, the film pipeline's own source, credited as a film credits them (4 text searches and 24 photo downloads, about $0.3). The page shows what is used beside what is not (a room, a floor plan, a photograph with words burned in, a mural).

**Decisions**:
- The photographs on the page were chosen by eye. A batch would choose with the photo-reading step the films use, since a listing's "Community" label can be of another place (Palisades at Sawnee Village, phase641); the page proposes 20 communities first, the list of photographs shown to him, nothing written.
- FMLS photographs are landscape and 1024 px wide; filling a portrait card crops and enlarges them. The page shows them as they are and says a real card would enlarge them as a film does.
- Unsplash turned scripts away with a browser check and I did not work round it; it would also be a new service. Not proposed.
- Whether a basic card is dealt in the feed by itself is asked, drawn as "no" (reached from Search, a link and the Homes / Communities / Cities buttons).

**Issues**: a click anywhere on a card emptied the phone (the "Asked" handler matched the phone's own `data-ask` attribute); found when the page was driven by script, renamed to `data-btn`. One chip on the Explore page ("Lots about 0.4 acre") had no row behind it and was taken out.

**Resolution**: checked in headless Chrome at 1100 and 500 px: 9 phones, no script error, no missing image, no clipped text; second photographs, the "Asked ✓" state and the scrolled Explore page looked at.

**Next steps**: his three answers (buttons A or B; Google photographs for places outside FMLS; whether basic cards enter the feed), then the trial of 20 communities' photographs.

## 2026-12-30 15:05 UTC — phase1532.1: OTA of the "Cities" button's own drawing, to 1.3.0 and 1.2.0

**Objective**: the owner's 「b」, to a question that named the drawing and this update.

**Actions**: phase1532's two files, laid on the newest update of each runtime (phase1529.1's), never from main. `CommunityFace.tsx` mended to the bases' own lines.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `672a5750-c4be-4657-99f9-b436a3c0591b` | `2cfa639f-b2a7-4b14-b475-172cf76c00ef` |
| 36 | 1.2.0 (`18e8bc6a`) | `727e3b36-da04-4708-9cd4-4605f51103c1` | `ebf1db31-3dcb-4b5e-ad1d-539734118bf8` |

**The two on the right are the bases for the next OTA.** Script and patch: `~/.config/percho/session-notes/area-card-2026-12-28/ota4/`.

**Checks**: typecheck and tests on each base (1,633 and 1,626), fingerprints as before, production's server only, what production lists after is what was sent, both tags pushed. Both bundles looked at in simulators before publishing: the new drawing on Greater Atlanta's "Cities", the two houses on Suwanee's "Communities". **Not seen on a real phone.**

**Next steps**: none owed.

## 2026-12-30 15:04 UTC — phase1533: the twelve tried communities' Explore pages, their facts under the sections, shown (`/demos/fact-sections-v1`)

**Objective**: the owner, of the fact-section trial (phase1530): 「给我看看实测的效果」.

**Actions**: `apps/web/public/demos/fact-sections-v1/index.html`. A picker of the twelve communities the trial ran on; the phone below is that community's Explore page in the settled drawing (seven sections, form A), built from what its page holds today — price range, value series, sold homes' sizes, dues, amenities, school ranks, drive times, the film's photographs inside and outside it — and its facts placed by the trial's answer: the Facts block keeps the first two of each side, the others go under their section, three a section at most, the rest behind "All". Under the phone, a table of every fact and where it went. No app code; nothing written to the database.
- The monthly payment is without upkeep (his 「不算」): mortgage, tax, insurance, HOA. The tax rate is the page's own property-tax estimate over the area's typical value.
- Crime is drawn only for the seven communities whose city has a stored figure, and only what is stored: the violent rate beside Georgia's and the country's. No counts, no property crime — they are not in `city-crime.json`.

**Decisions**: real figures rather than Windward's with other facts pasted in, so what he judges is what a buyer would get. The photographs are read from the app's own photo addresses, not copied in.

**Issues**: of the 141 facts, 48 stay on top, 72 go under a section, 21 are behind "All" only because their section already has three (Community mostly). Four communities' Community sections fill to three while their Schools and Crime carry none — as the v6 page said they would.

**Resolution**: checked in headless Chrome at 390 pt, locally and live: twelve communities, each with six or seven sections, no overflow, no broken image, a payment for each, the table's rows equal to the community's facts, no errors. Not checked on a phone.

**Next steps**: his word on the database column and the run over the 888 communities; then the plan for the page in the app.

## 2026-12-30 15:01 UTC — phase1532: the "Cities" button has a drawing of its own, a tower with a mast between two lower buildings

**Objective**: the owner's pick off `/demos/cities-icon-v1` (phase1531): 「b」. It had the two houses of a city's "Communities".

**Actions**: `ActionGlyph` has "cities"; the card's round button takes its drawing by its word (`DECK_GLYPH`, `CommunityFace.tsx`). "Communities" and "Homes" keep theirs. The page after a film is not touched: a metro area has none.

**Checks**: typecheck, lint, tests (1,690 and 3,594), unreachable files.

**Next steps**: the OTA (its own entry).

## 2026-12-30 14:58 UTC — phase1531: four drawings for the "Cities" button, for the owner to choose (`/demos/cities-icon-v1`); nothing in the app is changed

**Objective**: the owner: 「cities的图标换一个」. The button on a metro area's card has the two houses of a city's "Communities" (`ActionGlyph`, "homes").

**Actions**: `apps/web/public/demos/cities-icon-v1/` — today's and four others at the app's size and place on Greater Atlanta's card: A three buildings, B a tower with a mast, C one tall and one low with windows (advised), D two map pins. Drawn as the app's own are: 24 square, one line of 1.9.

**Learnings**: three plain towers read as a bar chart at 24 points and a pointed tower as a church; windows and a flat roof mended both.

**Next steps**: his letter; then a new name in `ActionGlyph`, and an OTA on his word (the glyphs are drawn, not in a font, so an update can carry it).

## 2026-12-30 14:51 UTC — phase1530.2: a fact's section is written after the fact, so a section that cannot be written costs no community its facts

**Objective**: phase1530 put `section` on the rows a community's ask upserts. Until `community_facts.section` exists in the database, that upsert fails — after the ask and its check are paid for — and the community is left unasked. The column is not there yet: the `db push` was refused to me by the session's automatic check and waits for the owner's word.
**Actions**: `facts-ask.ts` — the facts are kept as before, without `section`; the sections are then written by `keepSections`, and a failure there is a warning: the facts stay, the `facts.section` stamp is not written, `facts:sections --missing` asks again.
**Resolution**: `pnpm check` passes. Main is safe to run with or without the column.
**Next steps**: on the owner's word — `echo | pnpm db:push` (migration `20261230150000_community_fact_sections.sql`, one additive column), then `pnpm --filter @percho/web facts:sections --missing` for the 888 communities.

## 2026-12-30 14:51 UTC — phase1529.1: OTA of a metro area's "Cities" and a city's "Communities", to 1.3.0 and 1.2.0

**Objective**: the owner: 「那也改communities。ota」. Phases 1523 and 1529 on phones.

**Actions**: their `apps/mobile` and `packages/shared` changes, 13 files, laid on the newest update of each runtime (phase1526.1's), never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `a0f634d1-19d5-43ef-99ee-2c7db6ebfbd0` | `672a5750-c4be-4657-99f9-b436a3c0591b` |
| 36 | 1.2.0 (`18e8bc6a`) | `7a2a7b8c-516e-4342-b5e5-be6652294017` | `727e3b36-da04-4708-9cd4-4605f51103c1` |

**The two on the right are the bases for the next OTA.** One patch fits both; script and patch: `~/.config/percho/session-notes/area-card-2026-12-28/ota3/` (every "not lost" check kept; the fingerprint, types, tests and update list run beside each other, so a run is under half a minute).

**Checks**: typecheck and tests on each base (1,633 and 1,626), fingerprints as before, production's server only in both bundles, what production lists after is what was sent, both tags pushed. BOTH bundles were looked at in simulators before publishing: Greater Atlanta's "Cities" → Atlanta's card, "Communities" whole on Atlanta's and Suwanee's. **Not seen on a real phone.**

**Next steps**: none owed.

## 2026-12-30 14:49 UTC — phase1530.1: a comment of phase1528's put back as it was

**Objective**: phase1530's merge changed one line that was not its own: `apps/web/lib/lang/served.ts` said "(phase1528)" and came out "(phase1530)".
**Actions**: the line as phase1528 wrote it. A comment only; nothing runs otherwise.
**Issues**: my landing script wrote the phase number it was given into every file that held the number I had written the work under — and another session's phase1528 had landed in between, with that number in its own file.
**Learnings**: a placeholder for a phase number is a word no file can hold (`__N__`), never a number another phase may take.

## 2026-12-30 14:49 UTC — phase1530: each of a community's facts is given the section of the Explore page it goes under (`facts.section` v1)

**Objective**: the owner on `/demos/explore-content-v6`, 2026-12-30: 「按照你的建议 / 分段 跑codex拿到每一条的类别 / 先不加 / 不算」 — the seven sections in the form recommended (all A), the Facts spread under the sections, no For sale now or Market for now, upkeep not counted in the monthly payment. This phase is the second line: say, for every fact, which section it is about. The page itself is not built here.

**Actions**
- `apps/web/lib/communities/fact-sections.ts` (new): `sectionPrompt` — one run a community, nothing searched, no fact reworded; each fact its page prints gets `price`, `homes`, `community`, `schools`, `convenience`, `getting_around`, `crime` or `none`. `sectionsIn` reads the answer, `sortFacts` writes it on the rows, `keepSections` on rows already kept.
- Migration `20261230150000_community_fact_sections.sql` (additive): `community_facts.section`, null until asked. `database.types.ts` by hand, three lines.
- `facts-ask.ts`: a community's ask sorts its own answer before it is kept and stamps `facts.section` with `facts`; a sorting that fails leaves the facts kept without a section and without that stamp.
- `scripts/admin/fact-sections.ts` (`pnpm --filter @percho/web facts:sections <slug…> [--dry] | --missing`) for the communities asked before.
- Content map: track `facts.section` v1 (`versions.ts`, key `b37c960`, sample in `prompts-today.ts`, file named in `versions.test.ts`), part `facts.sections` (`parts.ts`, community only, self-stamped).

**Decisions**
- A part of its own, not a wording of `facts`: no fact is found, checked or worded otherwise by it, so no community is behind on `facts` for it.
- Tried first, nothing written (§11.4): eight communities, then the same eight and four more after one change. First run put "Piedmont Park's pool costs $5 per visit" under Price; the rule now says what a place outside the community charges at the door goes with that place, and Price is what living here costs. Between the two runs one other fact moved (Seven Oaks, "The HOA has shared the dam repair bill": price, then community) — a fact on the line between two sections can fall either way.
- Of the 141 facts of the twelve: community 67, getting around 34, convenience 18, homes 12, price 10; schools, crime and none 0. Schools and crime have no facts because the facts' own rules keep schools' ranks and crime out of them.
- One level only (§11.6): a metro area's facts have had their groups from the ask since phase1399; a city's page has no sections to go under.

**Issues**: `npx biome format` run from the repo root uses no project settings and re-wrapped four files at 80 columns; put back, and the formatter is run from `apps/web` (or with `--config-path=../../scripts`).

**Resolution**: `pnpm check` passes (3,593 web tests, 1,690 mobile, none unreachable). After the merge: `db push`, then `facts:sections --missing` for the 888 communities with facts (6,175 facts; about six seconds a community on the Codex plan, no dollars; the week's allowance stood at 23% used before it) — its outcome is in the entry above this one once run.

**Next steps**: the Explore page in the app by the settled drawing (seven sections, form A, facts under their sections, payment without upkeep) — a plan is put to the owner first; it needs the crime figure's hold lifted (`VIOLENT_CRIME_FIGURE_ON_HOLD`), the page's API to carry `section`, and the five languages for the new lines.

## 2026-12-30 14:46 UTC — phase1529: the round button on a city's card says "Communities"

**Objective**: the owner, told the city card's word is "Community" only for want of room (his own fix of 2026-12-06, phase723) while a metro area's is "Cities": 「那也改communities。ota」. Layer: one word on the app's cards.

**Actions**: the buttons' column on a card is 84 wide, was 72 (`ACTIONS_WIDTH`, `ACTIONS_RIGHT` in `CommunityFace.tsx`), grown to both sides of the same middle: the discs, and the subtitle's width beside the lowest, are where they were. `placeButtonLabel` is gone: the button says `placeLinkLabel`, as the page headers do. The plural was in the app's five languages already.

**Seen** in a simulator, production data: "Communities" and "Comunidades" (Spanish, the longest) whole on Suwanee's card; "Cities" / "Ciudades" on Greater Atlanta's; Lansfaire's subtitle as before. **Checks**: typecheck, lint, tests (1,690 and 3,589), unreachable files.

**Next steps**: the OTA, with phase1523 (its own entry).

## 2026-12-30 14:45 UTC — phase1528: the app's words in a language are read in less than half the time (`/api/mobile/lang/<lang>`)

**Objective**: told that the answer takes 10 s, and 18 s when four languages are asked for together, of the 20 s the app waits, the owner: 「latency很重要 不要regress」.

**Found**: not from one change but from the table's growth. `request_timings`: half of the requests under 1.1 s on 2026-12-22, 6.6 s on 12-29, 11.0 s on 12-30 (longest 19.0 s). `translations` is read a page of 1,000 after another, each page skipping all the rows before it: 7 s for 49,000 rows. Phase1524 added about 145 rows and a read of the areas (0.2 s, beside the others).

**Actions**: `lib/lang/served.ts`: the rows are read in eight parts by the first digit of their hash, beside each other (`translationsIn`). Each part skips at most its own rows, so the database does less in all, too.

**Decisions**: eight parts, not sixteen: 1.1 s and 1.0 s alone, 3.5 s and 3.8 s with four languages at once, and half as many requests in a burst. No longer CDN time: a stale copy would hide the read, not shorten it.

**Verified**: the whole answer built on this Mac in 2.2–3.9 s, the same as the live one word for word in all four languages (47,000 lines, 975 films). Live, past the CDN: 3.5 s and 4.7 s to the first byte (9.6 s before), 8.1 s for the first request after the deployment; four languages together 8.4–8.9 s (17–18 s before). From the CDN 0.2 s.

**Learnings**: the database is no longer what takes the time. The rest is the function's own work, about 1 s of processor time on this Mac and three times that on the server: reading 49,000 rows and every film's shot list, breaking the Chinese.

**Open**: the answer is 3.7 MB gzipped (8.4 MB), and about half of its lines are on no page any more: lines that were written again keep their old translation. The phone uses the copy it kept until the new one is there.

## 2026-12-30 14:44 UTC — phase1527: a basic card for a community, a city and a metro area with no film, drawn (`/demos/basic-cards-v1`); nothing in the app is changed

**Objective**: the owner: 「对没有视频的community city metro area 能不能有基本卡 先展示照片和research的信息？尽量cover 搜索需求 然后在卡片上可以显示ask or make等选项 给我demo看看」.

**Found** (read-only, the database and the FMLS feed):
- Searches, 2026-12-01 to 12-30, one per typing run (`search_log`, the team's own tests included): about 500. 244 found a place with a film; 95 named a place we know with none (82 communities, 13 cities); 92 matched nothing (misspellings and addresses for the most part); 69 found a home or a school.
- Communities: 23,611 rows, 884 on show. Of the 22,727 without a film, 8,684 have `community_home_facts` (8,229 with a sale in the two-year window, 6,119 with five or more, 6,757 with a home for sale); 23,607 have a computed `profile`; 10 have Facts; about 14,500 have neither sales nor photographs.
- Cities: 92 rows not on show, 76 with a stored research answer (`city_tour_runs.step_results.agent_research`), none with Facts, figures or photographs.
- Metro areas: 105 rows with a name, a CBSA code and a population only. `pnpm area:figures <slug> --dry` gives the median price and the commute for any of them today; the two weather figures need the airport station of each (`AREA_WEATHER_STATION` lists two).

**Actions**: one static page, `apps/web/public/demos/basic-cards-v1/index.html`, with fifteen pictures beside it. No app code.
- The card: the name block and the figures of a filmed card unchanged; where the film is, photographs above (they change by themselves) and what is known below; "Ask us to make one" / "Make it yourself" at the foot. A city and a metro area have the first button alone, as in Search.
- Three real places: Hamilton Commons, Roswell (searched three times; seven sales and one home for sale in FMLS; five photographs from its listings' galleries, unaltered, each with its listing office), Peachtree City (median of 87 FMLS sales in twelve months, ACS people, the drive by OSRM, three lines shortened from its stored research, three photographs from Wikimedia Commons with author and licence), Dallas–Fort Worth (the four figures by the script's dry run plus NOAA normals at DFW airport, three rows by county, four Commons photographs).
- Two forms of the card's lower part (I the photographs filling the card with a line over each, II photographs above and four rows below), three places for the buttons (A at the foot, B a pill on the photograph that opens a sheet, C a slide after the last photograph), and Search before and after: the card of a place with no film gets a photograph and its figures and opens the basic card; his order of 2026-12-30 (says there is none, the two choices, what is near last) is kept.
- A table of how many cards each level can have and from what, and five questions.

**Decisions** (mine, each put to him on the page): form II, because the feed's listing photographs are landscape and 1,024 px wide and a portrait crop keeps 45% of one at 2.4 times its size; buttons at the foot, because he has said what is behind a tap is not used; a basic card is reached from Search and from links and is not dealt in the feed; no card for the 14,500 communities with neither sales nor photographs; communities first (82 of the 95 searches).

**Issues**:
- Whether a listing gallery's photographs may be shown as stills outside a film has been his to rule since 2026-12-02 (`LISTING_MATERIAL` in `lib/communities/photos.ts`); the page asks again.
- Photographs chosen by the feed's `ImageOf` label can be of somewhere else (Palisades at Sawnee Village, phase641: 27 of 27). The page proposes a trial of 20 communities with nothing written before any batch, and a price only after it.
- Wikimedia Commons is thin for a small city: three usable photographs for Peachtree City. Its search answered "too busy" and then 429; the photographs were found through the Wikipedia articles' image lists.
- The map on the two Search phones is a drawing; its marks are not placed truly (said on the page). The Explore page of a place with no film is not drawn.
- `pnpm check` not run: this worktree has no `node_modules` and the change is static files under `public/`; the unreachable-file scan passes.

**Resolution**: loaded in headless Chrome at 1,100 and 500 px: eleven phones, no script error, no missing picture, no text cut, nothing wider than the page; the sheet, the last slide and the Asked state driven by script.

**Next steps**: his five answers (form, place of the buttons, FMLS photographs, Commons photographs, not in the feed). Then the trial of 20 communities' photographs, and the build: a server answer for a known place with no film, the card, the Search row.

## 2026-12-30 14:43 UTC — phase1526.1: OTA of the one hint look and the way back, to 1.3.0 and 1.2.0

**Objective**: the owner: 「按照你建议的做 做完ota」.

**Actions**: phase1526's `apps/mobile` and `packages/shared` changes, 22 files, laid on the newest update of each runtime, never from main. One patch served both. By hand: `TutorialOverlay.tsx` (older on the base, deleted outright), and three places in `feed.tsx`, `HomesMap.tsx` and `state/tutorial.ts` where main has the page in the card or Android's map.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `8b66a131-38c8-4f6d-b6c5-62c3981c8f8b` | `a0f634d1-19d5-43ef-99ee-2c7db6ebfbd0` |
| 36 | 1.2.0 (`18e8bc6a`) | `1e399e03-37a8-43eb-94a8-72d3ca517bc2` | `7a2a7b8c-516e-4342-b5e5-be6652294017` |

**The two on the right are the bases for the next OTA.**

**Not in it**: phase1523's "Cities" button and phase1524's six dictionary rows, which are on main and were not part of this order.

**Verified**: fingerprints match, types clean, 1,633 and 1,626 tests, bundles hold the production server only, both groups are what the update server hands a phone of that version, both tagged on origin. The 1.3.0 base with the patch was walked in a simulator: a new phone gets both lines; a phone that already knew the way on gets the way back once, on its second film, and not again. 1.2.0 was not walked, nor a real phone.

**Files**: `~/.config/percho/session-notes/one-hint-2026-12-30/ota/` (`run.sh`, `patch.diff`, logs).

## 2026-12-30 14:37 UTC — phase1526: one look for every hint in the app, a hint for the way back, and the Agent tab without its dark page

**Objective**: the owner on `/demos/hints-v1` (phase1521): 「按照你建议的做 做完ota」 — build A, a white pill on pictures and a green one on white pages and maps. The OTA is phase1526.1.

**Actions** (`apps/mobile`, `packages/shared`)
- `components/Hint.tsx` (new): the one pill, 17 pt, solid, its arrow moving the way the finger goes. Used by the four below.
- **Feed**. `lib/feed/swipe-hint.ts` (new) says which line is owed: "Swipe for the next place" 4 s into the first film, then "Swipe right to go back" 2 s into the next, once. As a line comes up the card gives way (`nudge` in `use-swipe-card.ts`, 38 pt then 22) and shows the edge of the card it means. The way on ends at the first swipe on; the way back at any swipe or after 5 s, and is not said to someone who has swiped back already, nor over a home. A line fades with its card, under the finger. `backDone` is new in `state/tutorial.ts`, so a phone that knows the way on is told the way back once.
- **Agent tab**: the dark three-step page is gone. "Start here →" stands beside the ＋ until its first tap; not shown to an agent who ended the old walk-through or has made picks or a Spotlight.
- **A home's photos**: "Drag to browse" in place of "Touch to browse at your own pace". **The homes map** in an agent's client flow: "Tap a green dot to zoom in" in the same pill.
- Removed, nothing uses them: `TutorialOverlay.tsx`, `AgentTutorial.tsx`, `lib/agent/tutorial.ts`, `lib/feed/tutorial.ts` and their tests, the tab bar's dimming, `barSpot`.
- Words: one new row and one changed, in four languages.

**Decisions**: the pill's foot stands at 53% of the card, not at 57% as drawn. A city's and a metro area's film print their figures from about 54% down, and the first card of a new phone is one of those: at 57% the solid pill covered "6.5 million". Read off nine films' first 15 seconds. A figure of several rows can begin higher (up to 33%) and would still be covered while a line is up.

**Issues**: `ws claim` found no idle workspace; done in this session's own worktree. Another session merged a phase1523 while this was being built; renumbered to 1526.

**Verified**: `pnpm check` passes. In a simulator (iPhone 17, a stand-in server, nothing written to production): both feed lines come, nudge and leave as said, swiping as one comes up works, the way back leaves by itself after 5 s and does not return; in Spanish, the longest, both fit; "Drag to browse" on a home; "Start here" goes at the first tap on ＋. Not looked at: the homes map, a real phone, a small screen.

**Next steps**: the OTA.

## 2026-12-30 14:31 UTC — phase1525: the Explore drawing with a Convenience section, "Price" for a name, and the Facts tried under the sections (`/demos/explore-content-v6`)

**Objective**: the owner on v5: 「Price 就好 / 加一个convenience 部分」, and while it was being drawn 「facts如果太长有咩有可能每个部分下面放几个？」.

**Actions**: `apps/web/public/demos/explore-content-v6/` — `index.html` made from v5's, and five 360 px photographs (`park`, `halcyon`, `coffee`, `avalon`, `wholefoods`) copied from the app's own photo API (the community film's photographs of those places). No app code.
- Section 1 is named **Price**; its content is v5's.
- **Convenience** (new, between Schools and Getting around; "miles from Windward"): the places outside the community a household uses. A: the film's photographs of five of them, the distance in the corner, name and kind under each, and one line for the grocery and the hospital that have no photograph. B, for a community without photographs: five rows — park, shops and dining, groceries, coffee, hospital — the nearest of each with its distance. No word of judgement ("convenient") anywhere.
- **Facts under the sections**: a switch over the phone. On (as the page opens): the Facts block on top keeps its four, and each section carries, under a hairline, up to three of the others that are about it, with the block's own + and − marks. Windward's ten others fall as Price 2, Homes 1, Community 7 (three shown, four stay behind "All"), and none for Schools, Convenience, Getting around or Crime.
- Seven sections (all form A): 1,850 pt with the Facts on top only, 2,050 with them spread.

**Decisions**: Convenience is read as daily places nearby — he took the two nearest-place chips out of Getting around one message earlier, and this gives them a section of their own; the page says that is my reading. Three facts a section at most is my number. The sorting of Windward's facts into sections was done by hand for the drawing.

**Issues**: `community_facts` has a side and a place in the list and no topic, so spreading the Facts for real needs a new step that says which section each fact belongs to — a text job (Codex plan, CLAUDE.md §11.5), to be tried on a few places first (§11.4). Facts are mostly about amenities and fees, so they gather under Community and Price and leave the other sections bare; said on the page. Distances are miles as stored, not minutes by car. `pnpm check` not run (no `node_modules` in this worktree; static files only); the unreachable-file scan passes.

**Resolution**: checked in headless Chrome at 390 pt, locally and on the live page: seven titles, fourteen drawings, none overflowing, no broken image, the calculator's typed and dragged results as in v5, the Facts switch moves six lines in and out, no errors. Not checked on a phone.

**Next steps**: his seven letters; his word on the Facts under the sections (then the topic step, tried on a few places); For sale now / Market still unanswered. Nothing is built in the app before that.

## 2026-12-30 14:26 UTC — phase1524: a metro area's page is put into the other languages, and a line with a curly quote is found

**Objective**: the owner, told that the two metro areas' pages had no translation: 「好 并且看看管线是不是漏了 修」. Translate them, look through everything the app draws for what else comes out in English, and mend the steps.

**Found** by reading what the live API sends (2 areas, 45 cities, 70 communities, the feed, the finder) through the phone's own `tx`:
1. **Curly quotes.** `tx` puts a line in straight quotes before it looks it up; `fetchLangServed` sent it under the English as stored. 1,285 of 47,128 Chinese lines (the same in the other three) were translated, sent and never found: about a tenth of the facts on cities' and communities' pages, some sentences under places. Phase1520's check compared stored English with stored English and missed it; its "0 missing" was too strong.
2. An area's page: 142 lines (facts, parts, what each part is known for), none translated, none ever asked for.
3. The two areas' films have their subtitles in all four languages since they were cut; `filmsWithWords` listed communities and cities only, so they were never sent.
4. Steps that write a page's text and did not have it translated: `facts` in a tour run (city, area), `facts:ask --area`, an area put on show (`film:review live --area`), `place:lines`.
5. A row of graduation rates in words ("Washington state"), three source names that are our own words, the three figures of a community without a profile.
6. A line refused because its Chinese or Korean had a Latin word the English lacks was left in English without a word on the console.

Not gaps: a Spotlight has no subtitles; an agent's, a resident's and a listing's own words stay as written; a source's name stays; `tagline`, `summary`, `blurb`, `verdict` and a ranking's `detail` are sent and not drawn.

**Actions**
- `lib/lang/served.ts`: `wordsServed` keys each line by `plain` (exported from `lang-tx.ts`); area films are in `filmsWithWords`. No app update is needed for either.
- `lib/lang/lines.ts`: `areaLines`; `cityLines` lists the graduation rows that say more than a name.
- `translate-app.ts`: `--lines <slug…> --area`, an area's page with its cut (`--film`), active areas in the look over everything, stamps; a refused line is named. `translate-new.ts`: `translateLines(…, 'area')`, `translateEveryPage`. Callers as in 4. A `same` row on `translation`; `parts.ts` names `facts` for a city and an area.
- `lang-words/places.ts`: six rows (5) — these are in the app, so they come with its next update.
- Data: 145 lines in four languages on the Codex plan (7 answers, 30,000 tokens). By hand: Tacoma's line in Chinese and Korean (the check refused "Puget Sound" for "the Sound"), and "free pre-K at age 4" in Chinese (幼儿班, not 学前班).

**Decisions**: a part's name is translated ("North, along GA-400" says where it is), a place's own name is not. The keys are straightened on the server and not in the stored rows: `source_sha` is of the English as written, and the picks page looks lines up by it.

**Learnings**: check a translation the way the phone reads it (`parseServed` + `tx`), not by comparing sources in the table.

**Verified**: types, lint, unreachable, web 3,589 and mobile 1,694 tests. A look over everything on show asks for nothing: 975 films, 16,104 page lines, 8,251 sentences on places.

## 2026-12-30 14:24 UTC — phase1523: a metro area's card has a "Cities" button; its cities are every one in its counties, not only the ones its film names

**Objective**: the owner: 「metro area要有一个cities的按钮吧」. An area's page had "Browse cities ›" (phase1470); its card in the feed had Explore alone, where a city's has "Community" over it. Layer: the app's screens and the page's list; no film, fact or figure made again.

**Cause**: `placeWithin` answered nothing for a metro area ("not a place with a deck of its own", phase1461, before it had one), and the card's unit did not say which cities are the area's.

**Actions**
- The card's round button, "Cities", over Explore: `placeWithin` / `placeButtonLabel` (`apps/mobile/lib/feed/place-deck.ts`), `openPlace` (`feed.tsx`). Drawn only when one of the area's cities is in the pool. The word was in the app's five languages already.
- Which cities: `areaCitySlugs` (`apps/web/lib/cities/area-detail.ts`), sent on the card's unit and on the page as `citySlugs`, nearest the area's centre first; the page's "Browse cities" reads the same list. The page's own reading of its parts (`apps/mobile/lib/area/page.ts`) is gone.
- `page_data.card.counties`: the names of the area's counties, kept by `pnpm area:figures` (the table has their codes, a city's row a name). Run for both areas; `--dry` first, the four figures as they were.

**Decision, mine**: the page's deck held only the cities research names in the area's parts: 24 of the 61 filmed in Greater Atlanta (no Suwanee, Dunwoody, Milton, Sugar Hill), 9 of 13 in Greater Seattle (no Sammamish, Bothell, Woodinville, Mercer Island). A button that says "Cities" has to hold them all, so a city is an area's by its county, as the Census Bureau draws the area. "Where to live" on the page still names the parts' cities as researched. Outside by that rule: Gainesville, Flowery Branch, Oakwood, Braselton, Hoschton, Jefferson, Pendergrass, Macon, Rome and the like.

**Seen** in a simulator against a local server with production's data: both areas' cards with the button; Atlanta → Decatur on a swipe; Greater Seattle's page → "Browse cities" → Seattle; Suwanee's "Community" → Lansfaire, as before. **Checks**: `pnpm check` green.

**Not done**: no OTA: phones have the server's list and no button until one is sent, on the owner's word. A phone's page keeps the parts' order until then.

**Next steps**: a new area needs `pnpm area:figures <slug>` before it is put on show, as before; its counties' names come with it.

## 2026-12-30 14:19 UTC — phase1522: the Explore drawing with price and payment as one section, a Community section, no nearby chips (`/demos/explore-content-v5`)

**Objective**: the owner on v4: 「不要trader joe那两个 / price和monthly 可以合并吗？/ 加一个Community 部分 放amenities？/ 还有别的吗？」. A fifth drawing that does the three and answers the fourth.

**Actions**: `apps/web/public/demos/explore-content-v5/index.html`, made from v4's file (its five photographs are read from `/demos/explore-content-v4/`). No app code.
- **Price & payment** (Prices + Monthly payment, one card). A: sold range, "asking now about $1M", the value strip, then the payment and its three inputs, each a slider and a number box; the price slider runs over the community's own sold range and says so at its ends. B: range with its marks, the payment, three number boxes, no sliders. Same arithmetic as v4 (`buildCost`'s).
- **Homes** is the homes alone: size, bedrooms, lot, and chips for kind, years built, basement, main-level bedroom. The amenity photographs left it.
- **Community** (new), "HOA $80 a month" in its header. A: the film's photographs of the lake, playground, pool, courts and trails, each marked HOA or Club from the researched dues (`profile.dues.included` / `separate`), and one line saying which is which. B, for a community without photographs: the same as two rows of chips.
- **Getting around** without the two nearest-place chips (Trader Joe's, Union Hill Park).
- Schools and Crime as in v4.
- The page answers 「还有别的吗」 in a table: add **For sale now** (the listings exist); **Market** (how fast homes sell, sale against asking) is possible but is a new per-community computation; nearby stores, who lives here and natural hazards are not proposed.

**Decisions**: the two sections merge because the price slider IS the price section — its ends are the lowest and highest sale. What the HOA covers came back to the page here: it was lost when the sections' "All" went in v3, and "pool" on a page whose pool is a separate club is the kind of thing a buyer finds out late.

**Issues**: the merged card is tall — 576 pt in form A, 480 in B; six sections (all A) are 1,610 pt against v4's 1,560. `pnpm check` not run (this worktree has no `node_modules`; the change is one static file); the unreachable-file scan passes.

**Resolution**: checked in headless Chrome at 390 pt, locally and on the live page: six titles, twelve drawings, none overflowing, no number box cut, "Trader" in no card, typed and dragged inputs give the same payments as v4 (10% down → ≈ $7,360 with the PMI note; $250,000 down → 27.8%, ≈ $6,270; $1.2M at 6.5% → ≈ $8,520), no errors. Not checked on a phone.

**Next steps**: his letters for the six sections and his word on For sale now / Market. Nothing is built in the app before that.

## 2026-12-30 14:16 UTC — phase1521: one hint for the whole app — the feed's made easier to see, a hint for going back, the Agent tab's dark walk-through replaced (`/demos/hints-v1`); nothing in the app is changed

**Objective**: the owner, on the feed after phase1514: 「你去掉了feed页面之前那种heavy模式 只有滑动提示 稍微再醒目一点 并且要有往回滑的提示 agent页面还有别的页面还有些保留之前的风格 统一也改 给demo先」.

**Found**: the dark page (`TutorialOverlay`) has one caller left, the Agent tab's three steps, on main and in the newest update of both runtimes (`ota/8b66a131…`, `ota/1e399e03…`). Two more hints are not dark but each has a look of its own: a home card's photos ("Touch to browse at your own pace") and the homes map in an agent's client flow ("Tap a green dot to move in closer.").

**Actions**: one static page, `apps/web/public/demos/hints-v1/index.html`; its films and figures are `/demos/swipe-up-explore-v1`'s, so that folder stays.
- The feed can be swiped, three ways: now / A (white, green words) / B (green, white words). Forward: 17 pt for 15, solid, the arrow moving, and the card gives way 38 pt twice as the hint comes, showing the next card's edge. Back, new: on the second film after 2 s, "Swipe right to go back →", the card gives way the other way; gone at a swipe or after 5 s; once; never for someone who went back by themselves.
- The Agent tab, now against new: "Start here →" beside the ＋, the page in use under it, gone at the first tap on the ＋. Not for an agent who finished the old walk-through or has made a list or a Spotlight.
- The two others in the same shape. "Drag to browse" and "Tap a green dot to zoom in" are new wording.

**Decisions**: A recommended: the films are full of trees and green sinks into them. On a white page both are green, so the Agent tab has one drawing. "What you've made" and "Your clients" are not taught again: the first is two buttons with words, the second has its own sentence while the list is empty. Labels that stay on a control ("Tap to open the map", "Tap to record") are left alone.

**Issues**: a phone cannot tell who read the old walk-through's "Swipe right to go back" from who skipped it, so everyone would see the back hint once. The home photos and the map on the page are stand-ins, said there.

**Resolution**: driven by touch in headless Chrome at 390 pt: each hint comes and goes as written, the card moves 38 pt each way and returns to 0, no script error, no missing picture, nothing wider than the page. Not tried in Safari on a phone. `pnpm check` not run (one static file, no dependencies in this worktree); the unreachable-file scan is.

**Next steps**: his letter and changes; then the build (`SwipeHint`, `AgentTutorial`, `HomePhotoFace`, `HomesMap`, five rows of `lang-words`), which can go by OTA.

## 2026-12-30 14:07 UTC — phase1516.1: the Explore drawing's sections renamed, its calculator takes typed numbers, its value line is smooth (`/demos/explore-content-v4`)

**Objective**: the owner on `/demos/explore-content-v4`: 「挺好」, then three things: 「title再想想 不要太局限 比如home size 那块说Homes就好 重新给每个部分命名」; 「monthly 允许数字输入 百分比 total 利率等等」; 「不用写132 sales in 2 years 还有那条曲线不够顺滑」.

**Actions**: the one page, `apps/web/public/demos/explore-content-v4/index.html`.
- Names: Sold for → **Prices**, Home size → **Homes**, Monthly cost → **Monthly payment**, Schools as it was, Commute → **Getting around**, Reported crime → **Crime**. A table on the page gives each with one or two others he may prefer. With the wider name, Getting around also carries the nearest grocery and park (`nearest`).
- "132 sales in 2 years" and "the homes sold in 2 years" are gone from the two headers.
- The calculator: every figure the buyer sets is a box to type in — the price in dollars, the down payment as a percentage or as an amount (the two follow each other), the rate. 3A keeps its sliders under the boxes; 3B is the three rows of boxes alone (338 pt against 416). A box is left as typed while it is typed in and written out in full ("250,000") when it is left.
- The value line (the strip in Prices A, the chart in B) is a curve through the yearly points instead of straight stretches.

**Decisions**: "Crime", not "Safety": Safety is a conclusion and the section gives counts (his 2026-12-29 word); said on the page. The buttons form of the calculator (three prices, four down payments) is dropped for the boxes: a typed number covers it.

**Issues**: he gave no letters; the page still opens on the A of each, 1,560 pt for the six (the calculator 416). Open as before: upkeep in the total, a 15-year choice, rent.

**Resolution**: headless Chrome at 390 pt, numbers typed through the browser's own text input: 10 in the percentage gives $90,000 and ≈ $7,360 with the mortgage-insurance line; 250000 in the amount gives 27.8% and ≈ $6,270, and reads "250,000" once left; a price of 1200000 at 6.5% gives ≈ $8,520 (checked by hand: 6,068 + 1,020 + 350 + 1,000 + 80). Twelve drawings, nothing overflowing, no box cutting its number, no errors. Not tried on a phone's keyboard.

**Next steps**: his letters and the names; then the build.

## 2026-12-30 14:04 UTC — phase1520.1: a sentence the app's dictionary took for a name is translated ("探索 the wetland on boardwalks")

**Found** checking phase1520 on the live answers: five sentences of four cities had no translation and none was asked for. The dictionary's pattern for a button, "Explore {x}", takes any words after it for a name, so `txKnown` said the app knew the line; the phone drew "探索 the wetland on boardwalks and gravel trails." The same with "From {x}", "About {n} …", "Up to {n} …", "Ask …", "… at rush hour".

**Actions**
- `appSays` (`lib/lang/lines.ts`), what `app:translate` now leaves out: a line the app knows AND says whole, with no English word but a name's left in its Chinese. The dictionary and the phone are unchanged: the phone looks at what the server sent before its patterns, so no update of the app is needed.
- Everything on show looked over: 203 lines, 92 notes on places and 111 lines of facts, of communities as well as cities; all read as a list, none of them the app's own. 8 answers, 38k tokens on the Codex plan.

**Learnings**: `txKnown` answers whether ANYTHING in a line is known. For "is this line done?" use `appSays`.

## 2026-12-30 13:56 UTC — phase1520: the sentence under a place on a city's page is in the other four languages, as on a community's

**Objective**: the owner's 「好的」 to putting the city pages' sentences into Chinese, Korean, Spanish and Vietnamese (found in phase1515: the library's line in his own screenshot was English on a Chinese phone). Layer: the page's translations; no English line, film or prompt touched.

**Cause**: `app:translate` read a community's places (`fetchCommunityAround`) and never a city's. A city's sentence was translated only where a community's page held the same place, so the cities with no communities (Washington's) had none.

**Actions**
- `translate-app.ts`: a city's places are read with its page (`fetchCityAround`), by `--film`, `--lines … --city` and the run over everything alike.
- `film:review live`, for a city, ends by asking for its page's lines: a city's places can be read only once it is on show, so the translation that comes with its cut goes without them. `city:around`, run by hand, asks for what it wrote.
- `newestKey`: a `same` row with no key says the wording did not change, so the key is that of the newest row that has one. Its first use after a row WITH a key (this phase's, on `translation`) failed `versions.test.ts`.
- Run: Mercer Island first (23 lines, read through), then all 89 cities on show: 1,102 notes and 5 page lines, 38 answers, 167k tokens on the Codex plan. Asked again: 0 left.
- A school's grades in Chinese are set by hand (`model` "by hand", which `app:translate` never replaces), every range `gradesLine` can make from K or pre-K, 52 rows: 学前班（K）, 幼儿班（Pre-K）. The model had called K 幼儿园 and pre-K 学前班, which reads the wrong way round.

**Other levels**: a community's places were done already. A metro area's page is NOT translated at all: 86 sentences of Greater Seattle's and 78 of Greater Atlanta's, none in Chinese (`cutOf` still says an area has no page). Put to the owner.

**Seen, not touched**: in lines the research wrote, K is 幼儿园 in 27 and 学前班 in 15, pre-K 学前班 in 29. One rule for the prompt would settle it; that is a new wording and wants its own trial.

## 2026-12-30 13:11 UTC — phase1517.1: OTA of one feed for everyone, to 1.3.0 and 1.2.0

**Objective**: the owner: 「ota」, to phase1517, which phase1514.1's OTA had gone out without.

**Actions**: phase1517's `apps/mobile` and `packages/shared` changes, 7 files, laid on the newest update of each runtime, never from main.

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `fbb93f7f-1071-4b05-a74e-cfdb1575ad5c` | `8b66a131-38c8-4f6d-b6c5-62c3981c8f8b` |
| 36 | 1.2.0 (`18e8bc6a`) | `70ba74cf-77a4-47e1-ab0b-9d8a988ec37d` | `1e399e03-37a8-43eb-94a8-72d3ca517bc2` |

**The two on the right are the bases for the next OTA.**

**Resolution**: typecheck and tests on each base (1,637 and 1,630), fingerprints as before, the bundles speak to the production server only, both tags pushed. The same change was walked on the simulator on main's code (phase1517), not on these two bases, and not on a real phone.

**Next steps**: none owed. A new install's first open still runs the store build's own code until there is a new one.

## 2026-12-30 10:03 UTC — phase1519.2: three films of the batch put right after the reviewers' last word: two lines and an old picture

**Objective**: the two reviewing agents' closing reports named doubts that were not in the log. Each was looked at; what was wrong was put right at once, as the owner asked for this batch (「有问题再重新渲染」).

**Actions** (all three on show again by 10:01 UTC, stream and page read online)
- **Riverstone Plantation v2**: the film opened on "There's no fee to join the homeowners association" and left out the annual dues, which the same fact names. It now ends "just the annual dues". All 10,404 lines of the 975 films on show were searched for such a half (no fee, included, optional, covered): no other.
- **Rhodes Glen v5**: "You can walk … to dinner in downtown Lawrenceville" was the builder's page ("less than a mile"). By road the places shown are 1.4 to 1.6 miles away; the line now says about a mile and a half, and the fact is off the community's page (`dropBoardFacts`, as /review does it).
- **Maple Street Townhomes v4**: the junior high's picture still had the middle school's name over the door (the same building, before the schools changed places). Swapped for one with its own name.
- Doubted and right: Shadowbrook's trails (67% of its own sales name them); "EST. 1817" on Suwanee's city hall, which the photograph's own file reads too, so the enlarging changed nothing.
- What the agents found only dull or loosely matched is listed beside the batch's notes (`review/small-notes.md`) for the owner's review online.

**Learnings**
- **A picture marked on a told film has every line of it written again**, not the swapped section's alone: `runRetell` follows `plan --keep-board` (phase1373.1). The entry below says of the older films "no photograph or voice bought"; that holds only if their lines are kept. All 179 communities on that list are told films whose lines the owner passed on 2026-12-28, so the redo should leave the lines and skip the retell wherever each line keeps a picture. Not built; it goes with his word on the list. 42 lines in 40 of those films have only wrong pictures over them and need another picture of the place, or go.
- One line of a film can be put right without touching the rest: open the next board (`cutBack`), change the segment's words on its run, pass it. Two films took two minutes, one voice call each.

**Next steps**: as in the entry below, each on the owner's word.

## 2026-12-30 09:44 UTC — phase1519.1: the batch from Vivian's list is on show: 21 cities and 132 communities; what it leaves for the owner's word

**Objective**: every community and city KW North Atlanta sold in, July to December (owner, 2026-12-29: 「百分之百的覆盖」). Ordered so far: the 21 cities, then the 149 communities of market size. The 296 small ones are not ordered.

**Resolution**: all 21 cities on show (Austell, Berkeley Lake, Bethlehem, Carrollton, Cedartown, Clarkston, Cleveland, Dunwoody, Forsyth, Hampton, Hiram, Holly Springs, Jonesboro, Macon, Newnan, Oakwood, Pendergrass, Riverdale, Senoia, Union City, Warner Robins) and 132 communities. First on show 05:17, last 09:26 UTC. Each was opened on production: the film streams, the page answers, the film is on the page. Of the list, communities went from 134 to 266 of 583 (23.0% to 45.6%; 50.4% of the sales) and cities from 49 to 70 of 70. Films on show in all: 975.
- **17 held, with no usable photograph of their own in FMLS** (nothing rendered): Waverly at Buice Lake, Grandview at Lanier, Chastain Heights, River Pointe (Monroe), Salem Woods, Nottingham Gate, Park Ridge, Harmony Manor, Preserve at Mountain Creek, Oak Grove Glen, Hillbrooke Preserve, Creekview, Grandview Terrace, Sherwood Square, Windsor Downs, Salem Hills, Hickory Bluff.
- **Reviewing** (「你单独开一个agent做审核 如果没问题直接渲染上线」): agents judged 153 first boards, passed 72 at first sight and sent 81 back; 201 pictures marked, 93 of them `Not this place`. Passed at version 1: 62, 2: 52, 3: 24, 4 to 9: 15. No act is written as a person's. The owner reviews online afterwards.
- **Spend** since 2026-12-29 20:00 UTC: Gemini $25.41, Google Maps $126.34 at list price before its free calls, 1,087 voice calls (a few dollars); all writing on the Codex plan. The price told before the batch was about $440.

**Actions on data, by hand** (old rows beside the batch's notes, `review/*-old.json`): photographs of other towns, rental complexes, banners and house sights refused or given back, each looked at; ten communities' cities put right by the city limits; eleven city script lines; fourteen films of the batch cut again after they were on show (a mark on a film on show leaves it playing until its new cut replaces it).

**Older films: found while this batch was checked, not touched.** One list, `older-films-wrong-pictures.json` in the notes: 315 pictures in 191 films (179 communities, 12 cities), each looked at or proved by its own page or file.
- 287 pictures in 181 films are of something else: another place (a high school in Maryland or Calgary as Roswell's, one Roswell banner as four parks, Nashville's skyline as Avignon), a rental complex's or a public park's pool and courts as the community's own, one home's pool or rooms as its clubhouse, nine made by a machine or a rendering, five with Homes.com's mark.
- 28 in 22 films are right under their line and wrong in their label.
- Twelve lines follow a wrong picture and are not true, among them a pool at Avondale Park, a "neighborhood pool" in Ridgewood Heights (two back yards), pickleball at Mt. Tabor Ridge (the park's), a clubhouse at Barrett Chase (a school from the air), a yoga studio at Governors Preserve (a model home's basement elsewhere).
- Seven number cards stand on the wrong school in Johns Creek, Norcross, Tucker and Milton (phase1498's fault, mended for new films).
- A first question put to 134 of the rest found a dozen more, so the list is not whole: 4,793 more pictures that older films show as the community's own have not been asked whose they are by the question used now.
- 60 older community pages lack the Redfin, Trulia, Homes.com and Realtor.com links (phase1499).

**Learnings**:
- A refused photograph stays in every film already showing it, and nothing lists them; the read is by the films' own `photo_ids`.
- A swap takes another picture of the same place. When the place itself holds only wrong ones, the board comes back with the next wrong one until its library is put right.
- Lines written over wrong pictures state what the picture shows. The only cheap test is the share of the community's own sales that name the thing (`community_home_facts.amenity_share`): under 15%, and the picture was wrong 99 times of 178.
- The witnesses, in the order they paid: the page's own address, the file's own name, the site's words for the picture, then a model.

**Next steps**, each on the owner's word: cut the 195 older films again (no photograph or voice bought, about a cent for a new line); ask the question of the other 4,793 pictures (about $8); the 60 pages' links; choose pictures before enlarging them (a quarter of what is enlarged is ever shown, and enlarging bounds a batch); the 296 small communities; four names of the list no source knows (Plymouth, Milstone Parc, States, Ashely Glen).

## 2026-12-30 09:37 UTC — phase1519: a file's own name is read: another community's picture, a machine's drawing, a stock photograph

**Objective**: the last check of the batch from Vivian's list. Vinings Overlook's second picture, on show, was a row of brick townhomes that `tag.elsewhere` had called the community's own. The file is `park-place-smyrna.png`, off an agency's home page: another community. Sent back; the next take from the same page was `Cambridge-Morgan-Falls-.png`, a third one. Owner's standing order: 「是管线里缺少的步骤吗 如果是记得在管线里改好」.

**Actions** (picture layer; no film made again by it):
- `lib/poi/picture-file.ts`, new: the names of the files an address serves, read through an image proxy and before a size put after the file; the one name with a word in it (none for `IMG_5975.jpg`, a hash, a listing's photograph); and `isMadeUp`, a file that calls itself a machine's, an architect's rendering or a stock library's.
- `tag.elsewhere` v3: a page's picture whose file is named in words is asked about with that name, and `other` (another community's, a rental complex's) is an answer. Every other picture is asked word for word as in version 2.
- A made-up picture is not taken from a page (`collectPagePhotos`: communities, cities, schools), and one already in the library is not planned (`shots.ts`, `photo-pool.ts`). `same` entries under `plan.rules`, `city.film.rules` and `area.film.rules`.

**Measured first, nothing written**: 225 site pictures that films on show play as the community itself, asked both ways ($0.8).

| | version 2 | version 3 | with `isMadeUp` |
|---|---|---|---|
| of 91 known to be another's | 66 | 77 | 84 |
| of 134 taken as its own | 15 | 21 | 21 |

The six more were looked at: Garden Hills' "clubhouse" is the Cherokee Town Club, Stratford's homes are The Haven, two are one house, two cannot be settled (Southbrooke's pool on Northbrooke's page, the Lakeview clubhouse on Hamilton Mill's). A first wording told every page's picture that it came from a page, name or none, and wrongly sent away two whose files are hashes; so the wording changes only where there is a name.

**Decisions**: a stock library's photograph stays out even where it shows the place (`Chattahoochee-National-Forest-shutterstock_…`): it is licensed to that site. Of 23,035 site pictures in the library about sixty not yet refused are made up or stock. The phrase "stock photo" is not in the rule (Bellevue's photographer calls his own files that), nor is "firefly", a floor plan's name.

**Resolution**: `pnpm check` green. Vinings Overlook's version 5 is on show without either picture.

**Learnings**: of the 134 taken as right, a dozen more are not the community's when looked at (Cumming City Center's amphitheater as Hillshire's and as Arden on Lanier's green, a living room as Vickery's clubhouse). They were on show before this batch; they join the list that waits for the owner's word. An in-town neighborhood named for its own square or park loses that picture to "town" or "public" (Downtown Alpharetta, East Atlanta Village, Mozley Park: 3 of the 134), in version 2 as in 3; not changed here.

## 2026-12-30 08:44 UTC — phase1518: a place is shown by its own pictures: no rental complex as the neighborhood's pool, no banner or tile of a city's site as a park

**Objective**: of the batch from Vivian's list (21 cities, 133 communities), the reviewing agents had marked 67 pictures `Not this place` by 08:03 UTC. Half were a listing's own (phase1508). The rest came from Google (18), the cities' own sites (13) and Wikimedia (3), and the same faults came back from board to board. Owner: 「是管线里缺少的步骤吗 如果是记得在管线里改好」.

**Actions** (picture layer; no prompt, no film made again by it):
- `lib/poi/own-places.ts`: `onlyBorrowsTheName` replaces `borrowsTheName`. A Google place that carries the community's name is not the community's own when it is an apartment complex, or a restaurant, bar, shop or hotel of a narrower type, unless the name is exactly the community's; nor when its name lacks a word of the community's and holds another subdivision's noun or no word for a facility. Read where the places are found and again where a film is planned (`shots.ts`), so places linked before are caught too.
- `tour-steps/city-sites.ts`: every highlight's page is read before anything is stored. `placesOwn` keeps a picture whose file is named after the place, and, when the page is about the place (its address, title or heading names it), one that stands on no other page read: not the site's front page, not another place's. `withoutTiles` (`ingest-page-photos.ts`) first takes out pictures that are links to another page of the same site. A page given for a place it never names goes to the city's general views.
- `tour-steps/city-commons.ts`: a place named only by common words ("Grayson Park", "Dallas Public Library") needs those words together in the file's title, beside the city; "public" says nothing; "3rd street" is "Third Street".
- `lib/poi/same-image.ts`: pictures a site hands out by number (`/ImageRepository/Document?documentID=4503`, `/_next/image?url=…`) are told apart by that number. Read without it, every one was a copy of the first and a page gave one picture of each shape.
- `tour-steps/plan.ts` (`stampCut`): a plan approves and lets go of photographs only while the row is still what it read. Two of the day's 141 refusals had been undone by a plan that was running when they were made.
- Version table: a `same` entry under `plan.rules` v2 and `city.film.rules` v5. No place is behind for it.
- Data, not code: 215 city-site pictures and 4 of Wikimedia's in the library refused as of another place, each looked at, none ever judged by a person; the old rows are kept in `site-pictures-old.json` and `commons-pictures-old.json` beside the batch's notes. Five films of this batch that still showed one (Macon, Spalding Woods, Autumn Chace, Raleigh Square, Ravenwood) are cut again with another; they play as they are until then.

**Measured first, nothing written** (the batch's own pages and pictures):

| where a picture came from | looked at | found |
|---|---|---|
| Google places filed as a community's own | 732, of 1,972 communities | 83 are not: 42 rental complexes, 19 businesses, 20 with only part of the name, 2 the old rule had |
| on two or more places' pages of a city's site | 44 different usable pictures | all 44 the site's banner, slider, logo or poster |
| inside a link to another page of the same site | 39 usable | 35 of somewhere else |
| on a page that never names the place | 64 usable, about 22 of 143 pages | about 50 of somewhere else: councillors, the front page's news |
| on the front page too, of the 190 that pass the rest | 1 | so the front page is safe to judge by |
| Wikimedia on listed places | 745 | 24 turned away: 11 already refused, 4 more wrong, 9 right ones lost |

Of 433 usable city-site pictures on places the rules keep 191 and leave out 242, of which 22 were the place's or could not be shown to be another's.

**Decisions**: links that lead out of the site stay (the Ocmulgee Mounds' good pictures lead to nps.gov). A picture is judged by its address, not its bytes: the same found, and the front page need not be downloaded. The site's own words for a picture (its `alt`) are often the best witness there is ("Trail at Island Ford", filed as Morgan Falls) and are not read yet. The pictures on communities' own sites and schools' sites are read as before.

**Issues**: older films still show such pictures and were left alone: 44 with a city site's (one Roswell banner stands for Leita Thompson Park, Big Creek Park, the East Roswell center or Roswell Area Park in 14 of them) and about 20 with a rental complex's, a business's or another subdivision's as their own. They wait for the owner's word. The library was put right only for the places near this batch's films.

**Resolution**: `pnpm check` green: typecheck, lint, unreachable files, web and mobile tests; new tests for each rule. The city-site step was run whole on Lawrenceville, Union City and Macon with every write turned away: Macon's parks took only their own pages' pictures, and the front page of Union City's building plan gave its park nothing (17 pictures left out).

**Next steps**: the same refusals for the other cities' places before the next batch. Read the `alt` text as evidence.

## 2026-12-30 08:34 UTC — phase1514.1: OTA of the content-first opening, to 1.3.0 and 1.2.0

**Objective**: the owner, to "cut a store build, and OTA parts 2-4?": 「O T A」. No store build is ordered.

**Actions**: phase1514 whole (36 files of `apps/mobile` and `packages/shared`) as a narrow patch on the newest update of each runtime, never from main. Ported by `git apply --3way` of the phase's diff onto the 1.3.0 base; six files were mended by hand to the base's shape, which has no in-card page: `app/(tabs)/feed.tsx` (no `DRAWER_TAP_TARGET`, no pressable under the card, `hintOwed` reads `deck[activeIndex]`), `lib/feed/tutorial.ts` and its test, `state/tutorial.ts` (header only, no `pullDone`), `lang-words/cards.ts`, `lib/feed/opening.test.ts` (phase1513's tests came with it, the base had the code without them). The base's `FeedTutorial.tsx` differed from main's and was deleted outright. The two bases are the same in all 36 files, so one patch served both. Script and patch: `~/.config/percho/session-notes/content-first-2026-12-30/ota/` (`run.sh`, modelled on the phase1513.1 one with every "not lost" check kept, and a check that main's in-card page did not come along).

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `8096ac22-cb1c-45bd-bf27-db54ccb033ea` | `fbb93f7f-1071-4b05-a74e-cfdb1575ad5c` |
| 36 | 1.2.0 (`18e8bc6a`) | `29a193c2-729e-48b6-ba55-a5e5835a41d2` | `70ba74cf-77a4-47e1-ab0b-9d8a988ec37d` |

**The two on the right are the bases for the next OTA.**

**Resolution**: a rehearsal (`DRY=1`) on each base, then the publish: typecheck and tests on each (1,641 and 1,634), fingerprints as before, the newest update on each runtime read right before (the expected base) and right after (the new group), the bundles speak to the production server only, both tags pushed (`ota/fbb93f7f…` → `68d3538ad`, `ota/70ba74cf…` → `f73d7c2f7`).

**Issues**: not seen on a phone or a simulator, on main or on either base: typecheck, tests and the export are what stand behind it. An OTA shows from the second cold start (`fallbackToCacheTimeout` 0), so the very first open of a NEW install still runs the store build's own code and shows the old "Welcome to Percho" page once; from its second open, and on every phone that already has the app, the page is gone. Only a new store build takes it from a first open. A phone left on the welcome page before the update opens on the feed after it (`roleRoute` no longer sends anyone there). Phase1517 (one feed for everyone) is on main and not in this OTA: an agent on a phone is still asked the agent's question.

**Rollback**: `eas update:rollback --channel production`, per runtime, back to the groups on the left.

**Next steps**: the owner looks at it on his phone (close the app, open it again). A store build is his word. Read the funnel again in a week: new phone → first film → three films → heart → signed in, against 11 of 17 who watched a film before.

## 2026-12-30 08:27 UTC — phase1517: one feed for everyone; an agent is asked what a buyer is

**Objective**: the owner, told that an agent's feed opened on "Where do most of your clients buy?": 「有必要去区分它是 agent 或者是 buyer 吗？… 如果它用 feed，那我们可以假设它就是要 move 的人或者要买房子的人 … 这样比较统一 … buyer 用 feed 和搜索，agent 的话大概率只用搜索」, and 「好的，做吧」 to the three changes below.

**Actions**: `lib/feed/opening.ts`, `generate-feed.ts`, `content.ts`, `app/(tabs)/feed.tsx`, `components/cards/QuestionFace.tsx`, two rows of `lang-words/cards.ts`, tests.
1. `q-agent-area` is retired: asked of nobody.
2. The deal no longer knows an agent: `agent` is out of `GenerateFeedInput`, `openingPath`, `asksTradeoff` and `isAskedOf`, and so are `withoutBuyerQuestions` (phase1513), `agentNow` and the effect that dealt the tail again when an account turned out to be an agent's. Three films, then why, then a film and the budget for someone buying, then the trade-offs, for everyone.
3. An agent's card of "What brings you here?" has no "I'm a real estate agent" row (`useIsAgent`).

**Decisions**:
- Who someone is still sets two things outside the feed: where the app opens and what is in the bar (phase1500).
- An answer an agent gave to `q-agent-area` no longer orders their feed: no page shows it any more, so they could not have changed it. An "agent" answer to why, from before phase821, reads as not said.
- Not added: a question about where they want to be. He took those out on 2026-12-07 (「用户很多的动作已经说明需求了」), and likes, searches and conditions order the feed already. Said to him; he did not ask for it again.
- Takes back his 「经纪人不问价位」 (2026-12-20, `/demos/question-review-v2`).

**Resolution**: simulator, both: an agent's feed opens on a film, the fourth card is why with three rows, Buying brings the budget after one more film; a buyer's has the fourth row. Not on phones: it goes with phase1514, which waits for the owner's word on a release.

**Learnings**: an agent's likes and budget also order the communities in Search's list, as a buyer's do. One agent choosing for several clients changes them by hand in My picks; keeping them apart by client is for when agents are seen to do it.

## 2026-12-30 08:27 UTC — phase1516: the Explore page with a payment calculator and richer sections (`/demos/explore-content-v4`); nothing in the app is changed

**Objective**: the owner on `/demos/explore-content-v3`: 「Monthly cost 这一块儿可以去类似 Redfin、Zillow 给一个计算器的形式，让他去自己选择不同的输入，最后给他一个动态的 monthly cost。但是其他的除了房子的 down payment 或者是利率什么的，其他部分都提供好。另外，整体感觉还是内容平了一些，大片大片的文字和数字，有没有可能再去丰富一点？你再设计一下。」

**Actions**: one static page and five small pictures, `apps/web/public/demos/explore-content-v4/`. Each of the six sections drawn two ways, each with an icon in its header; a tap chooses, a phone below puts the chosen six together.
- Monthly cost is a working calculator: the buyer moves the home price (between the community's lowest and highest sale, starting at the middle), the down payment (5–50%, starting at 20%) and the interest rate (starting at the week's Freddie Mac average, 7.21%); the total and its bar follow. Tax (county rate 1.02%), insurance (0.35%), HOA ($80) and upkeep (1%) are filled in, by the listing page's formula (`buildCost`). 3A: three sliders. 3B: buttons (three prices, four down payments, the rate stepped by a quarter point). Under 20% down a line says mortgage insurance is not in the figure.
- Sold for: the span with its marks and a strip with the ZIP's value line since 2016 ("+60% since 2020", the figures the page already holds in `homeValue.series`) / the ten-year chart against the metro area.
- Home size: three figures with icons and a row of the community's own photographs by name (Pool, Lake, Tennis, Trails, Playground — the film's photos, each already named) / the same with icon chips, for a place with no photographs.
- Schools: three rings, the fuller the higher, with the state rank under each ("#3 of 1,220", from `ranks`) / three rows led by the rank.
- Commute: a line of five stops with icons, usual minutes and rush hour / four bars with icons.
- Reported crime: two blocks with a count each and three bars beside Georgia and the U.S. / violent and property each with its own bars. Grey and black only.

**Decisions**: my picks are the A of each; together 1,460 pt against about 550 today and 870 for my picks in v3 — the calculator alone is 374. Said on the page as measured. The B's are not all shorter.

**Issues**: a style clash found in the check: the chosen button's class `on` was also the earlier sheets' button class and drew the chosen chip as a tall green bar; it has its own class now. Still open from before and listed on the page: upkeep in the total or not, a 15-year choice, rent (no like-for-like figure), what left with "All", the photo's height, the crime counts being rate times population.

**Resolution**: headless Chrome at 390 pt: twelve drawings, nothing overflowing or clipped, both calculators give ≈ $6,750 at the start, ≈ $7,360 at 10% down (and show the mortgage-insurance line), a real click on a button changes the figure and the phone, no picture missing, no script error. Not checked in Safari on a phone — the sliders most of all want that. `pnpm check` not run (static files; the unreachable-file scan passes).

**Next steps**: his letters; then the build.

## 2026-12-30 08:20 UTC — phase1515: Washington's public schools join `k12_schools`, so the schools of the cities around Seattle say their grades

**Objective**: the owner, on Mercer Island High School's card with nothing under its name: 「有些地方没有一句话描述吗？」, then of the three things put to him 「好，导入。其他的先不做。」 — the schools only. Layer: the page's places; no prompt asked.

**Found** (read only, 89 city pages): schools without a line 22 of 313 in Georgia, 67 of 67 in the 13 cities of Washington; other places 154 of 1,869 and 72 of 330. A school's line is its grades from `k12_schools` (phase1430), and that held Georgia's 2,270 and no other state's.

**Actions**
- `import-ga-schools.ts --state WA`: the same two federal files (NCES CCD directory and EDGE coordinates, 2023-24, public domain), no scores: GOSA is Georgia's. A city filed in capitals is put in its own case (594 of Washington's 2,091).
- `schoolOnList` (`school-note.ts`), out of `city-around`: the name as written, else without "School", "Senior High" for "High", "HS" for "High School". By the old rule 30 of the 67 matched; Washington's districts write names each their own way. More than one, or none: no line.
- `schoolSearch` asks for `state = GA`, as the map's school pins do. It takes the first ten names in the alphabet, so two thousand schools of another state would have pushed Georgia's out. This had to be live BEFORE the import.
- `around.notes` v1 gets a `same` row: the ask did not change.

**Other readers of the table**: `cityScoredSchools`, `build-city-schools` and `upsert-community-profile` rank by Milestones and pass over a school with none; `get_k12_nearest_schools` is by distance. None changes for Georgia.

**Left, on his word**: the 36 of the 72 other places whose research holds something their sentence was never given (`city-around` reads research's `known[].highlight`, not its facts: Pike Place Market, Gas Works Park), and the 36 with nothing.

**Seen, not touched**: `app:translate` reads a community's places and not a city's (`aroundLines` is called for communities only), so a city's sentence shows in English on a Chinese phone unless a community's page holds the same place.

**After the merge** (`261f78caa` live first, checked by the deployment's commit; then, by 2026-12-30 08:26 UTC)
- 2,091 schools of Washington written, 2,090 with a point. Georgia's 2,270 rows read before and after: the same to the letter. Five searches (three names, a Georgia ZIP, a Mercer Island ZIP) answer as they did before.
- 65 schools linked to the 13 cities have their line, 61 that held `''` and 4 never asked, written once by the same `schoolOnList` and `gradesLine`; nothing that held a sentence was touched. On the pages: 62 of 67, all five of Mercer Island's.
- Seven left empty: two private schools (Heritage Christian Academy, Woodinville Montessori), and five the list names or places otherwise (Coe is "Frantz Coe", Beacon Hill is "Beacon Hill International", Maplewood Parent Cooperative is "Coop", Lynndale is filed under Edmonds, Mountlake Terrace High under "MTLK TERRACE"). Not mended by hand.

**Learnings**: the list is of the 2023-24 school year; a district that moves a grade since then is said wrong until a newer file is imported.

## 2026-12-30 08:18 UTC — phase1514: a new phone opens on a film; the questions, the guide and sign-in come when they are of use (`/demos/content-first-v1`, built)

**Objective**: build the four parts of `/demos/content-first-v1` in the app. Owner, 2026-12-29: 「按照你说的做」, told on the page which of his words it takes back: 2026-12-10 「第一次下载的user 必须选择agent或者buyer 不能skip」 (the whole sentence; 「如果是agent 必须要注册 不能skip」 stands), 2026-12-20's two question cards before the first film (`app-subtraction-v1`), and 2026-12-12's walk-through (「一次一个」, three steps).

**Actions** (all `apps/mobile` unless said):
- **1 · first open.** `lib/agent/role-ask.ts`: a phone that said nothing owes nothing (`roleRoute` → null for stage `none`); `app/welcome.tsx` deleted; the list of phase506's accounts (`legacy`) left the rule, the store and `RoleGate` with it. `state/role-ask.ts` has `startAgent(from)`: the one thing "I'm a real estate agent" does, from its three rows — sets the stage to `agent`, and `RoleGate` puts the account's page over wherever the row was. The `role_pick` event now carries `from` (`question` / `you` / `sign-in`); no `buyer` pick is sent any more, since nobody is asked.
- **2 · the guide.** `components/feed/FeedTutorial.tsx` deleted, with the steps in `lib/feed/tutorial.ts` (the file keeps the page's geometry for the Agent tab's walk-through). `components/feed/SwipeHint.tsx`: "← Swipe for the next place" over the film at 57% of the card, 4 s after the film starts playing, gone at the first swipe on from a film and never shown again (`useTutorialStore`'s `stepsDone`, so a phone that went through the old walk-through never sees it). The film is no longer held (`held` in `feed.tsx`).
- **3 · the questions.** `lib/feed/generate-feed.ts`: the opening's places are cards 4 and 6 (`OPENING_AT = [3, 5]`), trade-offs from card 11, every fourth. `lib/feed/opening.ts`: the budget is asked only of someone who said Buying — until now someone who had not said was asked it too. `lib/feed/content.ts`: "What brings you here?" on one line, no line under it, and a fourth row that is not an answer (`link`: "I'm a real estate agent" / "Branded community video tours for your clients", an arrow where the tick would be). `QuestionFace` draws it, `QuestionHeader` sets a one-line question at 32 on one line, `tap-slot.ts` has its target, `QuestionGlyph` a briefcase.
- **4 · the agent's other two rows, and sign-in.** `components/AgentRow.tsx`, under the You tab's sign-in box (signed out only) and at the foot of sign-in. `app/auth.tsx`: opens on "Create account" on a phone no account has been signed in on (`state/auth.ts` `returning`, one flag in AsyncStorage, no token), titled "Save Seven Oaks" / "Create an account to keep it on any device." when a heart opened it (`state/saved.ts` `pendingSaveName`; the feed's hearts hand the name over); Apple and Google say "Continue with"; the email form stays above them (his 2026-11-14 order). The agent's Back on that page takes the tap back and leaves the page — there is no question to go back to.
- Words: five rows added to `packages/shared/src/lang-words/` (the hint, the row's support line, "Continue with Google", "Save {s}", its line), and the rows only the welcome page and the walk-through used taken out.
- Tests: `role-ask.test.ts`, `opening.test.ts`, `place-score.test.ts`, `question-effect.test.ts`, `tutorial.test.ts`, `tx.test.ts` (a question's `link` is in the dictionary).

**Decisions**:
- The agent's row on the question card is its own field (`link`), not a fourth option: every reader of `options` (My picks, the You tab's answers, the score) would otherwise have had to learn that one of them is not an answer.
- Taking the tap back (Back on the agent's account page) deals the tail again as a buyer's and drops the agent's question from it (`feed.tsx`, `wasAgent`): a mis-tap on a buyer's card is one tap from undone, and the question card comes back a film later.
- No usage event for the hint: the first swipe is already a `swipe` event. The Dashboard's "tutorials done / skipped" will read zero for new phones.
- The one-line question is 32, not the page's 34: I could not see it on a phone, and 34 leaves about 30 points to spare in English on a 393-point screen.
- Rebased over phase1513 (another session's, merged while this was being built): its `withoutBuyerQuestions` is kept in the `isAgent` effect, and its test of the agent's question now expects it at card 4, where every opening question is — the owner's word to that session the same hour, relayed by it: whoever opens the feed sees the feed first.

**Issues**:
- **Not seen on a phone or a simulator.** `pnpm check`: typecheck, lint, the app's 1,698 tests, the shared package's and the unreachable scan pass. One web test fails in the full run, `rank.test.ts` "ranks a page in well under a second" (3.0 s against a 0.4 s budget): the Mac's load average was 176 with a film batch running; alone it takes 0.39 s and passes, and nothing here touches what it measures.
- `TutorialOverlay`'s `arrows` and `doing` have no caller now (the Agent tab's walk-through uses neither); left in place, noted in its header.
- A phone signed out today that has had an account opens sign-in on "Create account" once (the flag starts with this build); "Already have an account? Sign in" is at the foot.
- The pool was full (ws1–ws8 claimed): built in the session's own worktree, dependencies installed there.

**Resolution**: on main with this entry. **Nothing published**: no OTA, no build. Part 1 reaches a newly installed phone only with a new App Store build — a fresh install's first open runs the build's own bundle, and an OTA arrives at the second.

**Learnings**: before this, of 17 new phones that answered "buyer" from 2026-12-21 (team phones among them), 11 watched a film and 6 none. That is the figure to read again once a build with this is out: new phone → first film → three films → heart → signed in.

**Next steps**: his look on the phone (Metro, from main); then his word on a store build for 1.3.x or 1.4.0, and on an OTA of parts 2–4 to 1.3.0 / 1.2.0 (bases: 44 = `ota/8096ac22-cb1c-45bd-bf27-db54ccb033ea`, 36 = `ota/29a193c2-729e-48b6-ba55-a5e5835a41d2`). Offered, not ordered: a line on percho.co's Agents page, "open the app, tap You, tap I'm a real estate agent".

## 2026-12-30 08:08 UTC — phase1513.1: OTA of an agent's app opening on Search, to 1.3.0 and 1.2.0

**Objective**: the owner: 「A 这一打开 App 就落在 Search 这个页界面上，也要 OT，也要 OTA。」

**Actions**: a narrow patch of 8 files on the newest update of each runtime, never from main: phase1500's landing and bar (`app/index.tsx`, `app/agent/join.tsx`, `RoleGate.tsx`, `TabBar.tsx`, `use-bar-tabs.ts`) and phase1513's two mends (`recommend.ts`, `opening.ts`, `feed.tsx`).

| build | version | was | now |
|---|---|---|---|
| 44 | 1.3.0 (`41f0fa0a`) | `3a64d33f-a388-47a9-92ad-1b2bedf227c4` | `8096ac22-cb1c-45bd-bf27-db54ccb033ea` |
| 36 | 1.2.0 (`18e8bc6a`) | `57fa83d9-24b4-4431-a1a0-c6f5959d027d` | `29a193c2-729e-48b6-ba55-a5e5835a41d2` |

**The two on the right are the bases for the next OTA.**

**Resolution**: typecheck and tests on each base (1,639 and 1,632), fingerprints as before, the bundles speak to the production server only, both tags pushed. Both bases' code walked on the simulator: an agent lands on Search with Search · Feed · Saved · Agent · You, and their Feed opens on their question; a buyer lands on Feed with their bar as it was.

**Issues**: not seen on a real phone. An OTA shows from the second cold start (`fallbackToCacheTimeout` 0), so the very first open of a new install still runs the store build's own code: no landing on Search, and the slow first deal. Only a new store build changes that.

**Next steps**: none owed. Phase1511's design (a new phone opens on a film) touches the same `RoleGate`, if it is built.

## 2026-12-30 08:00 UTC — phase1513: a first feed is dealt in a moment; an agent's own question stays in their deck

**Objective**: the owner: 「A 这一打开 App 就落在 Search 这个页界面上，也要 OT，也要 OTA。」 — the part of phase1500 left out of phase1506.1's OTA. Trying it on the simulator before sending it showed two faults to mend first.

**Actions**: `packages/shared/src/recommend.ts` (`spread`), `apps/mobile/lib/feed/opening.ts` (`withoutBuyerQuestions`), `apps/mobile/app/(tabs)/feed.tsx`; `lib/feed/spread.test.ts` new, `lib/feed/opening.test.ts` three more.

**Issues**:
- The first feed of anyone with no likes yet froze the app. `spread`, the order dealt to them, measured every place left against every place dealt, again for every card: cubic, and there are 836 communities now. On the simulator tapping Feed held an agent's app over 45 s and a buyer's launch stayed on the launch drawing over 37 s. **It is on phones today**, and was before phase1500; an account with likes takes the other path (`interleave`), so the owner's own phone never showed it. I had seen it in phase1500's walk and put it down to a loaded Mac; that was wrong.
- An agent's one question ("Where do most of your clients buy?") was gone from their feed. The effect that takes a buyer's questions out once an account is known to be an agent (phase821, from before agents had a question of their own) used to run while the deck was still empty. Opening on Search, the feed mounts with the pool in hand, is dealt at once, and the effect took the question out with the rest.

**Resolution**: `spread` keeps each place's distance to the nearest one dealt and only compares it with the newest: 8,072 ms → 33 ms over the live pool, the order the same for all 836 and for 20 random samples of 150. The test counts the prices read, not the time. The filter keeps `AGENT_QUESTION_ID`. On the simulator, both seen: an agent's Feed opens at once on their question and then the tutorial; a buyer's launch shows its first question within 8 s. Not timed on a real phone.

**Learnings**: walk a new install (no likes, no history) as well as an account with a history; the two take different code, and the pool only grows.

**Next steps**: the OTA of the landing with these two, to 1.3.0 and 1.2.0.

## 2026-12-30 07:54 UTC — phase1512.1: the Explore page's Monthly cost is the whole month, the mortgage in it (`/demos/explore-content-v3`, section 3 drawn again)

**Objective**: the owner, while phase1512 was being merged: 「你这里边提到一个 monthly cost，这个没道理啊。对于买房的或者租房的人，他们最想看到的不是你这个 property tax，而是他最终要花多少钱，对吧？mortgage 在内，或者是 rental 费在内，你再想想。」 The card said "≈ $950 before the mortgage": tax, utilities and HOA. That is not what a month costs.

**Actions**: section 3 of `apps/web/public/demos/explore-content-v3/index.html` drawn again, three ways: a bar in four parts under "≈ $6,750 a month" / a bill of five rows and a total / buy and rent as two rows. A table under the phone says how the figure is made. No app code.

**Decisions** (proposed):
- The figure is for buying the community's middle home sold ($900K at Windward): 20% down, a 30-year loan at the week's Freddie Mac rate (7.21%, week of 2026-12-24, read from the live `/api/mobile/rates`), property tax at the county's rate (1.02%), insurance 0.35% and upkeep 1% a year, the HOA fee — the listing page's own formula (`apps/mobile/lib/listing/cost.ts`, `buildCost`), so a community and a home in it agree. Mortgage $4,890 + tax $765 + insurance $260 + HOA $80 + upkeep $750 ≈ $6,750; without upkeep ≈ $6,000, and the page asks.
- Today's tax row ($635) is 1.02% of the ZIP's typical value ($747K, `homeValue.holding`), not of the community's middle price; the new figure uses the community's.
- Utilities (about $230) leave the figure, as on the listing page.

**Issues**: rent. No like-for-like figure is in hand. Zillow's rent index for ZIP 30005 is $1,915 (November 2026; all home types, the single-family file is not published by ZIP — 404), mostly apartments, and beside a $900K house it would mislead. FMLS carries "Residential Lease" listings (`lookup/fmls-home.ts` filters them out); nothing pulls them. The third drawing shows the two rows with the ZIP figure labelled as what it is, and the page says a true rent row needs the lease listings first — his call.

**Resolution**: the same headless check as phase1512 (eighteen drawings, nothing overflowing or clipped, a click changes the phone, no errors). The six of my picks now come to about 870 pt.

**Next steps**: his letters; upkeep in or out; rent or not.

## 2026-12-30 07:52 UTC — phase1512: the Explore page's six sections, each drawn three ways for the owner to choose (`/demos/explore-content-v3`); nothing in the app is changed

**Objective**: the owner on `/demos/explore-content-v2` (phase1509): 「刚才不是说了吗？用户不太可能会去点右上角那个 All，所以你尽量把信息以一个简洁的方式呈现在第一个页面里，然后每一个 section 都设计上两到三种不同的呈现方式给我看，我来决定。」 v2 still leaned on an "All" for each card; that was the miss.

**Actions**: one static page, `apps/web/public/demos/explore-content-v3/index.html`. No "All" on a section (Facts keeps its own): what a card says is all on it, and what "All" used to hold in the header's right corner is now the card's qualifier in grey ("132 sales in 2 years", "by car on a weekday", "all of Alpharetta, 2025"). Each of the six is drawn three ways, at the card's true width, with its height printed; a tap chooses one and a phone below puts the six chosen together and adds up their height. The forms: a line with marks / three figures side by side / a sentence with the figures in bold (Sold for, Home size); a bar in parts / a bill of three rows and a total / a ring (Monthly cost); three rows / three figures / three bars (Schools); bars with rush hour / four figures / a ruler of minutes (Commute); two counts with bars beside Georgia and the U.S. / two rows of figures / a sentence by the thousand residents (Reported crime). No app code.

**Decisions**: my picks are the short ones that still carry a picture where one helps: 1A 2B 3A 4B 5B 6B, 820 pt for the six against about 550 today and 1,020 in v2. They are marked on the page and are his to change. Without "All", the flood zone, the hospital and fire station distances and what the HOA covers are no longer on the page (the links stay under Tools); the page says so and asks which he wants back as a line.

**Issues**: carried from v2 and said again on the page, unanswered: the photo's height (the switch is still there); one source for the HOA fee and a city's people (the card's, unless he says no); property crime and the city's figure on a community page. The crime counts are still the rates times the population. The city page is not drawn.

**Resolution**: headless Chrome at 390 pt: eighteen drawings, none overflowing or clipping its text, a real click on a choice changes the phone, no picture missing, no script error. Not checked in Safari on a phone. `pnpm check` not run (one static file; the unreachable-file scan passes).

**Learnings**: he had said it in the message before (「buyer 不会去点每一个数字 … 不要把重要的信息隐藏起来」) and I kept an "All" on every card because he had praised Facts' one. Praise for a form is not an order to repeat its parts; when he says a buyer will not tap, nothing may depend on a tap. And when a form is a matter of taste, draw the choices instead of one pick.

**Next steps**: his six letters, then the build in the app.

## 2026-12-30 07:51 UTC — phase1511: a new phone opens on a film — the design page (`/demos/content-first-v1`); nothing in the app is changed

**Objective**: the owner, after five drawings of the first card (phases 1481–1507): 「我现在觉得这第一个卡片就有点太多余了，上来以后直接给看内容」, and that the sign-in, sign-up and choices put in front 「增加了很多的 friction，可能反而降低了真实的转化率」; do Redfin, Zillow and Homes.com let someone in with no account. My answer was yes to both; then 「就按照这个思路给我一个 demo」.
**Actions**: `apps/web/public/demos/content-first-v1/index.html`, from `/demos/first-open-v5`'s drawing code; the film card is drawn after `/demos/swipe-up-explore-v1/app.css`, and its still is that demo's `seven-oaks-poster.jpg`, named by its full path. Four numbered parts, each as it is now beside what is proposed: (1) a new phone opens on the first film, playing: no welcome page, no question, no sign-in; (2) the walk-through no longer stands over a held film: one small line on the playing film ("← Swipe for the next place"), gone at the first swipe; (3) "What brings you here?" comes after the third film, as phase1504's K (one line, four rows of one height, the agent's row among them, no line addressed to buyers), under the header every later question card has; budget a film later, for those who said Buying; (4) the agent's two other ways in, each a whole row: the You tab signed out, and the foot of the sign-in page, which opens on "Create account" for a phone that never signed in. A strip over the feed is drawn too, marked as not advised: there is no place for it that does not cover the film.
**What was read first** (`mobile_events`, read only; our own phones among them): of 22 phones first seen since 2026-12-21, 17 chose buyer; 11 of those watched a film, 6 never did. `lib/feed/tutorial.ts` already records that of 22 phones that ended the walk-through 9 skipped it. `held = … || showTutorial` in `feed.tsx`: the film waits while the walk-through is up. `LISTINGS_IN_APP` is false, so the answer to "What brings you here?" decides little today but whether the budget is asked; `opening.ts` already has the path for "not said".
**Decisions**: the feed, not Search, is where a new phone lands: those three sites land on a search because listings are their product; ours is the film. The page names what it takes back: 2026-12-10 「第一次下载的user 必须选择agent或者buyer 不能skip」 (the whole of it; 「如果是agent 必须要注册 不能skip」 stands), the opening questions before the first film (his 「全部按照推荐的做」 on `/demos/app-subtraction-v1`, 2026-12-20), and the walk-through's form (2026-12-12 「一次一个」, three steps since phase1084). Numbers, not letters: one proposal a part, 「都做」 or the number to change.
**Issues**: `pnpm check` not run, as in phase1481 (the session's own worktree, the pool full, no `node_modules`; a static page and this entry). The other sites' behaviour is from public pages and reviews, not walked on a phone.
**Next steps**: his word. Then one app phase: `lib/agent/role-ask.ts` and `RoleGate` (a new phone owes no `/welcome`), the opening questions' place in the deck (`lib/feed/opening.ts`, `generate-feed.ts`), the agent's row and what it opens, the walk-through as a hint that does not hold the film (`FeedTutorial`, `feed.tsx`'s `held`), `app/auth.tsx`'s opening mode and its agent row, the You tab's row, the new lines in `packages/shared/src/lang-words/`, tests. It reaches new phones only with a store build (`fallbackToCacheTimeout` 0). After it ships: new phone → first film → three films → a heart → signed in, against today's 11 of 17.

## 2026-12-30 07:50 UTC — phase1510: a tour waits for its photographs as long as the line of them moves

**Objective**: tours of the KW list gave up on photographs that were only waiting their turn, and were planned without the community's own.

**What was wrong**: a tour's wait for enlarged photographs ended when none of ITS photographs had been done for an hour (phase1474). Since phase1495 the line is worked a place at a time, so a place at its end sees none of its own done until every place before it is. With 51 tours running at once the line was longer than an hour: between 07:36 and 07:43 UTC nine of them gave up (Vinings Overlook, Apalachee Plantation, Weatherstone, A Quiet Place in the Woods, Lakemoore Colony, Planters Ridge, Forrest Crossing, Eagle Glen, Liberty Estates). `plan` drops a photograph that is still small, so three failed with "no shot from the community itself", which reads as a community without footage and is not, and the others went on with what was left.

**Fix**: `apps/web/lib/poi/tour-steps/enlarged.ts`, `waitForEnlarged`: the hour is counted from the last thing that moved, one of the tour's own photographs or the first in line for all of them (the worker's own order: `tagged_at`, then `id`). It gives up only on a line that has stood still for an hour, which is one with no worker at it; a database that does not answer is not taken for that. One query more at the start and one an hour. `settleEnhancements` in `run-community-tour.ts` calls it. The rule is one for communities, cities and metro areas: they all wait there.

**The running batch** has the old rule loaded. By hand, not in the repo: a keeper moves one photograph of any place that has waited 48 minutes to the front of the line (its `tagged_at`, put back afterwards), so its tour's hour begins again; the places that had given up are planned again once their photographs are done, and their thin boards are kept from the reviewers until then.

**Checks**: 4 new tests (a turn that comes after two and a half hours; a line that stands still; no answer for an hour). Typecheck, lint, unreachable 0; web 3,550 passed; mobile 1,698 passed.

**Learnings**: two rules that are each right broke each other: a line worked in order, and a wait that watched only its own place in it. When the order of a queue changes, every wait on that queue is part of the change.

## 2026-12-30 07:33 UTC — phase1506.1: OTA — search answered on the map, an answer for every search; 1.3.0 (44) and 1.2.0 (36), narrow

**Owner**: asked whether to send the search part of phase1500 and phase1506 to the two store versions, 「ota」.

**Sent**: one patch of 21 files on phase1473's tags. 44 → `3a64d33f-a388-47a9-92ad-1b2bedf227c4`, 36 → `57fa83d9-24b4-4431-a1a0-c6f5959d027d`. `search.tsx` is main's without the Android lines the bases do not have.

**Next bases: 44 `ota/3a64d33f-a388-47a9-92ad-1b2bedf227c4`, 36 `ota/57fa83d9-24b4-4431-a1a0-c6f5959d027d`.** An OTA on an older tag takes this off phones. Script and patch: `~/.config/percho/session-notes/agent-first-screen-2026-12-30/ota/` (`run.sh`, `patch.diff`); the simulator's stand-in server is beside it, in `sim/`.

**Not in it**: an agent's landing on Search and the bar's new order (`app/index.tsx`, `TabBar`, `use-bar-tabs`, `RoleGate`, `join`): what he was asked about was search, and the landing on a first open needs a store build. An agent's Search tab does open on the map: that is the Search page's own.

**Checks**: rehearsed on both first. Before each: the patch seen applied, the landing and Android's part not in it, every earlier update not lost, no drawer, the fingerprint, tsc, tests (1639, 1632), the newest update live being its base, the bundle holding production's server only; after, what production lists for each runtime is the update sent. 36's patched code was driven in a simulator against a stand-in server before publishing: the feed first and the bar as it was, the Search map with Greater Atlanta, a community with no tour, a school. 44's was not. **Not seen on his phone.**

**Correction** to phase1500's entry: the box's × leaves the map, full size, over what was found; it does not go back to where it was before the search.

## 2026-12-30 07:32 UTC — phase1509: the Explore page, each section one thing in the form of Facts (`/demos/explore-content-v2`); nothing in the app is changed

**Objective**: the owner on `/demos/explore-content-v1` (phase1503): the six are right (「这六格可以」), their form is not. Facts reads as a small card, chosen with care, with the choice to see all of it (「给人一种有 control 的感觉，并且是精心挑选过的」); the rest should come in that form or a simpler one. A buyer will not tap every figure, so nothing that matters is hidden (「不要把重要的信息 … 隐藏起来」); shown vividly, not overwhelming, what matters on the first screen; no left-right grid (「左右左右的这个形式不好，还是每一个 section 讲一件事情」). And: 「卡片和页面的数据来源要统一」.

**Actions**: one static page, `apps/web/public/demos/explore-content-v2/index.html`. The same six, each a bordered card with its title and an "All ›" as Facts has, one under another: Sold for (the span with the middle sold and the asking price marked) · Home size (typical size, bedrooms, lot, amenity chips) · Monthly cost (the total and a bar in its three parts) · Schools (three, each with its share) · Commute (three drives, usual and rush hour) · Reported crime (two counts; violent for each 100,000 beside Georgia and the U.S., in grey and black). "All" opens the sheet of v1. A switch above the phone shortens the photo by 110 pt. No app code.

**Decisions** (proposed, his to settle):
- On the card: what a buyer should know without a tap, drawn. In "All": what few look up (ranges, links, what the HOA covers, flood zone, hospital, fire station).
- Length said as measured: the six cards are 1,020 pt against about 550 today and 365 in v1 — most of a screen more, and no tap needed for what today takes six.
- The first screen today is the photo, the name and Facts; the first figure card only begins. With the photo 110 pt shorter the whole of Sold for is on it. His choice; the switch shows both.
- One source for a figure on the card and the page — proposed: the card's, both times. HOA: `homeFacts.duesMonthly` (what the homes sold listed, $80 a month at Windward; every community with sales has it) for the card, the Monthly cost total and its HOA part; the association's own fee (`profile.dues`, $824 a year, researched places only) kept as a labelled row in "All". The drawing is made that way: ≈ $950, not today's ≈ $940. A city's people: the card's count by ZIP code (`lib/cities/population.ts`, his choice of 2026-12-21) on the page too; the count inside the city limits only beside the crime figures, labelled, because a police department's figures are for the limits.

**Issues**: why Windward's two HOA figures differ by $11 a month is not checked (its Facts say some homes come with a second HOA bill). The crime counts are still the stored rates times the population. Two of v1's questions were not answered in so many words (property crime added; the city's figure on a community page) — the page says they stand as drawn unless he says no. The city page is not drawn again.

**Resolution**: headless Chrome at 390 pt: six cards, each "All" opens its sheet, nothing overflows its card, no picture missing, no script error; with the short photo Sold for ends at 663 of the 760 pt screen. Not checked in Safari on a phone. `pnpm check` not run (one static file; the unreachable-file scan passes).

**Next steps**: his answers to the page's four questions, then the build in the app (`ExploreBody` / `ExploreParts`, `exploreTiles`, `cityTiles`, the crime counts read from the FBI, words in `lang-words/`, one HOA figure and one people figure).

## 2026-12-30 07:27 UTC — phase1508: a new community's own photographs are asked whose place they show: the community's, the town's, the public's or one home's

**Objective**: of the sixty communities of the KW list boarded so far today, the reviewing agents sent 32 back at the first look. The largest group of marks, 28 pictures, is one fault: a photograph that came with a home for sale, filed as the community's own, shows another's. A marina on Lake Lanier as Mulberry Summit's lake, the city's Morton Road Park as Hunter's Close's playground, the patio behind one house as River Plantation's amenities. The pipeline already asks (phase1419, `lib/poi/elsewhere.ts`), but only whether the picture is of the town, and tells the model that every lake, playground and pool is the community's.
**Actions**: `tag.elsewhere` version 2. `buildElsewherePrompt` asks whose the subject is (community, town, public, private) and carries what the listings of the community's sold homes name as shared, with the counts, and what none names (`community_home_facts.amenity_share`; left out under five sales). `readElsewhere` keeps whose it is beside what it is. `readElsewhereOf` asks `gemini-3.7-flash`, thinking little, where it asked the tagger's `gemini-3.1-flash-lite`. `plan.ts` hands it the community's id. Version row in both languages, sample prompts, tests, `content-pipeline.md`.
**Tried first, nothing written**: on the 28 pictures marked and the 395 the reviewers passed as the community's own (all of today's batch). Version 1 had let every one of the 28 through. The new question on the old model: 12 of 28 found, 2 of 395 lost. On the stronger model: 25 of 28. Thinking little, with the last wording: 23 of 28, and 2 of the 395, North Point Mall and one home's front walk, which are not the community's either. Then the step itself, its writes caught, on three communities it had not asked: Riverstone Plantation 1 of 37 (a marina), Duncan Farm 0 of 8, Eclipse 7 of 37 (the restaurants and shops of Buckhead Village around it, and one view from the air of the district).
**Decisions**:
- The picture has to show that it is another's. "No listing names a lake" is told to the model and is not a rule in code: by itself it would have taken out ponds, a basketball court and a clubhouse that are the communities' own.
- A view from the air with one house in the middle stays the community's; an earlier wording lost seven of those.
- The stronger model costs about $0.002 a photograph, some six cents a community (thirty photographs), where the step cost about one.
- For new communities. A photograph already asked keeps its answer, no film on show changes, and the batch now running is on the checkout it began with. A city and a metro area have no photographs of "their own" from listings: nothing to change there.
**Issues**: not found by it: a stock picture of a pool on the community's own site, a public court next to the community's own, a golf course seen past the trees.
**Resolution**: typecheck, lint, unreachable 0; mobile 1,698 passed; web 3,546 of 3,547, the one being `rank.test.ts`'s 400 ms limit again (461 with films being cut beside it; alone it passes, three of three).
**Next steps**: the other faults that came back in review, for a later phase: Google and city-site photographs of one park under another's name (Morgan Falls as Abernathy Greenway, three versions running), and marks left after the word and pin removal.

## 2026-12-30 07:22 UTC — phase1507: the first open, fifth drawing: what stands above the card (`/demos/first-open-v5`); nothing in the app is changed

**Objective**: the owner on `/demos/first-open-v4`'s K (phase1504): 「上面有点空 你再设计设计」.
**Actions**: `apps/web/public/demos/first-open-v5/index.html`, from v4's drawing code, no files beside it. The card is K's, unchanged. Three drawings of the block above it, beside K: **L** (advised), the mark and "Percho" at the left, "Sign in" at the right, the question on one line under them at 34; **M**, the mark and his line "Feel the neighborhood first", the same question; **N**, nothing added, the question at 36 in the middle of the room between the status bar and the card.
**Decisions**: the card cannot take the room by growing upward: it is the film's own shape, low on the page, and the deck pages sideways with the neighbours' strips at the same height (`theme/feed-page.ts`), so the room is the block's to fill. L is advised because its row does something: someone with an account on a new phone signs in from the first screen, where today they must find the You tab. "Sign in" shows only while signed out. M is his own words, not a greeting (he threw out "Welcome to Percho": 「这个没啥意思」). No mark is drawn on any phone ([[demo-marks-read-as-design]] in memory).
**Issues**: my first wording of L's note said a signed-in person never sees this card; they can (signed in, not yet answered), so the page says instead that the words go once signed in. `pnpm check` not run, as in phase1481 (the session's own worktree, the pool full, no `node_modules`; a static page and this entry).
**Next steps**: his letter (L, M or N), then the app phase as listed in phase1504's entry, with the block above the opening question as he chooses; C or D and E from `/demos/first-open-v1` are still unanswered.

## 2026-12-30 07:02 UTC — phase1506: a search with no tour says so first; the communities nearby come last, by 1, 2 and 3 miles

**Objective**: the owner, before phase1500 goes out by OTA, 2026-12-30: 「用户不管搜索任何信息，都尽量不要落空 … 提供附近一脉、两脉、三脉之内的别的 community」; then, on a proposal to lead with what is nearby: 「要尊重事实，先告诉他没有一模一样的，他可以有两个 option，但是在最后可以给他一个 nearby 的 community」, 「不要把它作为主要的…应该作为一个辅助」, 「第二点可以做」.

**Actions** (`apps/mobile`): `lib/search/answer.ts` — `nearbyByMile`, and titles that say only what is so ("No video tour of Windsor Downs yet", "We don't know "zzyx farms" yet"); `app/(tabs)/search.tsx` — `nearWhat`, the section at the foot of the answer; five rows of words in four languages.

**What changes**:
- Order: there is none → "Ask us to make one" / "Make it yourself" → "Communities near …", under "Within 1 mile", "Within 2 miles", "Within 3 miles". Eight at most. None within three miles: it says so, and lists the three nearest. No card or mark of them is ringed until it is tapped.
- Two searches that had nothing nearby now do: one chosen of several of a name (the map goes in to it), and a school found with no place.

**Decisions**:
- Miles only where they are measured from the place itself. A city's point is one of its communities', and for a name we do not know there is only where the map was: both list what is near and give no miles. Until now the unknown name's cards said "0.4 mi away", of the middle of the map.
- Under a school it says near, never that a home there goes to that school.
- Several schools found: near the first, which the heading names.
- Not taken up by him, so not built: an unknown name's list following the pin, and "Same city / Same ZIP" on the cards.

**Measured** (read-only, straight-line, 4,000 of the 21,775 communities of the metro area with no tour): one with a tour within 1 mile of 51%, 2 miles of 80%, 3 miles of 91%, 5 miles of 98%; three or more within 3 miles of 74%.

**Checks**: `pnpm check`; in the iPhone simulator against a stand-in server: a known community, one with none within three miles, several of a name with one chosen, a school, an unknown name; English and Chinese. Not tried: Android, a real phone, several schools at once.

**Next steps**: OTA of this with phase1500's search waits for his word.

## 2026-12-30 07:01 UTC — phase1505: a dead worker's claim no longer keeps the workers from the photographs; a city's early page check has its tests

**Objective**: phase1502 has a render worker take a photograph first while fewer than three are in hand. Four minutes after all nine workers had started on it, one photograph had been enlarged and all six general workers were cutting films.
**Actions**: `scripts/render-worker/worker.py`: `photos_short_of_hands` counts only the claims of the last five minutes (`PHOTO_HAND_SEC`); `reclaim_stale_jobs` takes back a claim that has no clock as well as an old one. Tests in `test_photos_while_films_wait.py` (five claims without a clock and three half an hour old: three photographs and three films are still taken) and `test_reclaim_config.py`. `apps/web/lib/poi/tour-steps/city-profile.test.ts` (new): the step stops before the census is asked when the page would hold the film, for its links or for the city's limits, and goes on once both are there. `lib/communities/osrm.ts` names itself `drive-times/1.0` to the drive service.
**Issues**: five `poi_photos` rows had been `processing` since 2026-12-29 13:15 UTC, taken by code older than phase1474, which wrote no `enhanced_at`. The reclaim asked for `enhanced_at < cutoff`, which no row without a clock answers, so they were never taken back; the new count read them as five photographs in hand. All five are refused photos. Put back in the queue by hand at 06:57:16.
**Resolution**: since then the lane runs: 58 photographs in the slot that began 06:55, against 38 in the fifteen minutes from 06:34. Python 308 passed; typecheck, lint and unreachable 0; mobile 1,697 passed; web 3,544 of 3,545: `rank.test.ts` allows 400 ms for a page out of 10,000 homes and took 515 with eight films being cut beside it. By itself it passes, three times of three.
**Learnings**: a count of rows "in progress" counts the dead ones too. Any limit read off a queue needs the claim's age beside its state.

## 2026-12-30 06:55 UTC — phase1504: the first open, fourth drawing: the question on one line, four rows alike, nothing else (`/demos/first-open-v4`); nothing in the app is changed

**Objective**: the owner on `/demos/first-open-v3` (phase1501): no "Welcome to Percho" (「这个没啥意思」); "What brings you here?" on one line; 「So we show you the right places 是对 buyer 来讲的，对 agent 来讲这。不适用」; 「这个对 agent 的选项，不要用绿色的阴影，再给我重新设计一下」.
**Actions**: `apps/web/public/demos/first-open-v4/index.html`, from v3's drawing code, no files beside it. One drawing, **K**, beside v3's J: nothing above the question; the question on one line at 31, just over the card; the card's line gone; four white rows of one height, the three answers with their circle, the agent's with an arrow; "Skip for now" as it was.
**Decisions**: the line under the question is taken out, not reworded: each answer already carries its own line, and one sentence true of a buyer and an agent says nothing. The agent's own line is "Branded community video tours for your clients", from the welcome card's first point: what they get, not what they do (his word of 2026-12-10, phase884). The green he saw on the agent's row in v3 was my mark for "new on this drawing", not a colour of the design; v4 marks nothing on the phones and says what changed in the words above them.
**Learnings**: a mark drawn ON the phone to show what is new is read as part of the design. Say what changed beside the drawing; draw the phone as the phone would be.
**Issues**: `pnpm check` not run, as in phase1481 (the session's own worktree, the pool full, no `node_modules`; a static page and this entry).
**Next steps**: his 「可以」 on K, then the app phase: `lib/agent/role-ask.ts` (a new phone no longer owes `/welcome`), the agent's row on the opening question and what it opens, the opening question's header and hint gone (`QuestionHeader`, the card), the new line's row in `packages/shared/src/lang-words/`, tests; and the sign-in page and the You tab as he chooses from `/demos/first-open-v1` (C or D, E), not yet answered. It rides the next store build.

## 2026-12-30 06:53 UTC — phase1503: the Explore page's content, drawn again (`/demos/explore-content-v1`); nothing in the app is changed

**Objective**: the owner, 2026-12-29, after `/demos/swipe-up-explore-v9`: keep the round Explore button; the swipe is NOT built for now (「滑动的交互暂时不做，需要去推广之后拿到更多的用户反馈，再决定这个形态的最终版本」); but before the launch the page's content is to be put right. Safety: 「没必要放，或者说把自然灾害的部分减轻，但是加上暴力犯罪以及别的这种真正人们关心的部分。不要去主观评价安全性的高低，给真实的数据，比如说 crime 的数量」. The other tiles reviewed the same way, to go with the figures on the feed card, each one worth a tap. Facts and its format stay; You may also like, Tools and Reviews stay; Sources and Something wrong side by side.

**Actions**: one static page, `apps/web/public/demos/explore-content-v1/index.html` (a phone frame that scrolls, Facts with a working "All 14", six tiles that each open their sheet, the two foot links in one row; Windward's real figures; pictures by full path from the earlier demos). No app code, no schema, no prompt.

**Decisions** (proposed, his to settle):
- One rule for the tiles: the card says the first sentence, the page the next. A tile never repeats a figure of the card; it adds what the card cannot hold; its sheet ends in somewhere to go.
- Community, eight tiles to six: `Sold for` $694K–$1.9M (today Potential repeats the card's median) · `Home size` 3,900 sq ft (today Homes here repeats the year built) · `Monthly cost` ≈ $940, with Dues folded in · `Schools` Top 1%, the best school named · `Commute` 28 min to Perimeter, 46 at rush hour (today 3 min to GA-400) · `Reported crime` 145. Coming up is left out.
- Safety becomes `Reported crime`: the count of violent crimes the police reported for the year, with the city and the year; no Low / Below / Safe, no colour. The sheet: violent and property counts, each per 100,000 beside Georgia and the U.S., the FBI as the source, a link to reports near an address; then one line each for flood zone, hospital and fire station.
- City page by the same rule: `Reported crime` in place of "Safety · Low · natural hazards, overall" (the reading he named: Low was meant as few hazards and read as unsafe); `Commute` to Perimeter instead of the card's drive to Atlanta again; `Growth` instead of the residents count.

**Issues**:
- This takes back three of his earlier words and the page says so: 2026-11-22 (community safety is hospital, fire station and flood zone, crime only a link out), 2026-12-28 (the city's crime figure on hold, `VIOLENT_CRIME_FIGURE_ON_HOLD`), and "violent only" (property crime is added here).
- A police department counts for its whole city. A community page can only show its city's figure and has to say so; whether it should is question 3 on the page.
- The two counts in the drawing (145 violent, 685 property, Alpharetta 2025) are the stored rates times the population, not counts read from the FBI: its API answered 503 to every request on the day. The page's caption says so. A build reads the counts themselves.
- Two places where the card and the page disagree today, found while pairing them: HOA $80/mo on the card (from listings) against $824 a year on the page (the HOA's site, $69/mo); Alpharetta 146K people on the card against 65,818 residents on the page (ZIP codes against city limits). Neither is touched here.

**Resolution**: checked in headless Chrome at 390 pt: all six sheets open, "All" shows 14 lines, no picture missing, no script error; the middle is 365 pt against about 550 today. Not checked in Safari on a phone. `pnpm check` was not run (no workspace free, this worktree has no `node_modules`); the change is one static file, and the unreachable-file scan passes.

**Next steps**: his answers to the page's three questions (the six tiles; what the crime tile holds; the city's figure on a community page or not). Then the build: `exploreTiles` / `cityTiles`, the sheets, the crime counts by city read from the FBI and kept in the database, words in `lang-words/`. The swipe and the drawer stay off (`PAGE_IN_CARD = false`) until after the promotion.

## 2026-12-30 06:53 UTC — Photographs are enlarged while films wait (phase1502)

**Objective**: owner 2026-12-29, of the KW batch: 「要多路并发 一个做board 一个做
review 一个做渲染 不要线性处理」. With films and boards each given their own places
(phase1497), eight films were being cut from 06:28 UTC on, and new boards
stopped: 38 photographs enlarged in the fifteen minutes from 06:34, more than a
thousand waiting, 47 places with them.
**Actions**: `scripts/render-worker/worker.py`: a general worker takes a
photograph before a film while fewer than three are being worked on
(`PHOTO_HANDS`), and films before photographs otherwise. The four blocks of the
main loop are one (`take_one`). Tests; README.
**Decisions**: a rule each worker reads off the queue, not a setting on three of
the six: nothing to remember on the Mac, and with only one kind of work waiting
all six do it. Three, because a photograph holds the graphics card for 1.85 of
its 2.3 seconds; the processor's work is the films'. The order was "a render is
one somebody is watching"; three general workers and the three that take no
photographs still keep it so.
**Issues**: found by counting, not by the lanes' own numbers: they said eight
films were being cut and 47 boards were being made, both true.
**Next steps**: watch both rates over the rest of the batch.

## 2026-12-30 06:47 UTC — A new place's links are looked up by the pipeline, before its film is made (phase1499)

**Objective**: owner 2026-12-29, of Oakwood's film held off show ("its page is
not whole: Tools lack Redfin, Trulia, Homes.com"): 「是管线里缺少的步骤吗 如果是记得在
管线里改好」. It was a missing step: the addresses stood in tables in the code and
somebody added a row whenever a film was made somewhere new. All 21 cities of
the KW list lacked one, the first four films were cut and then held, and 61
communities on show have no Redfin, Trulia, Homes.com or Realtor.com.
**Actions**: table `place_links` (migration `20261230080000`, service role
only): one row a city (its page on Redfin, its site, its own school district)
and one a county (its site, property records, school district).
`lib/communities/find-links.ts` asks the Codex plan for what the tables lack,
at most twice, checks each address and keeps the answer; `found-links.ts` reads
it. City: at the start of `profile`, the check `film:review live` makes (links
and limits) stops the film there, before photographs are fetched or anything is
paid for. Community: as its page is written (`explore`, `page`), told and not
held. `cityLinks` and `profileLinks` take the tables' page first, then the one
found. Prompt track `place.links`, version 1. Part: the page's figures, links
and cover; layer: page.
**Decisions**: the hand tables stay and win, so a row can still settle a page
found wrong; nobody adds one for a new place. Two asks, not one for each
place: a city's row serves every community in it. An address is checked for
what it should be, not opened past a refusal: Redfin's has to be the city's own
by number, state and name; of the others only "no such page" and "no such host"
are refused, since most districts turn a script away. "Not there" is an answer
and is kept; a city's own step looks once more. The last gate stays as it was.
Levels: city and community both have it; a metro area's page has no such links.
**Issues**: the prompt changed from the one tried on 2026-12-29 (four pages in
one ask), so both were tried again with nothing written.
**Resolution**: ten places in the tables came back right (five of five Redfin
numbers; the city's own district for Marietta, Carrollton and Bothell, none for
Oakwood and Macon). Of eight new ones seven came back whole in 23 to 32
seconds, Tacoma with its own district and none for its county. Mulberry,
incorporated in 2025, has no page on Redfin that two looks could find: a film
of the city would stop at `profile` and say so.
**Next steps**: the 61 community pages on show are as they were; writing them
again is the page alone, free, and waits for the owner's word.

## 2026-12-30 06:46 UTC — phase1501: the first open, third drawing: four rows of one height, and the row above the question (`/demos/first-open-v3`); nothing in the app is changed

**Objective**: the owner on `/demos/first-open-v2`'s F (phase1493): 「四个部分应该平均分空间」 and 「感觉tune your feed和my picks有点多余？ 你说呢」.
**Actions**: `apps/web/public/demos/first-open-v3/index.html`, from v2's drawing code, no files beside it. The agent's row is one of four rows of one height, white like the answers, with an arrow where they have the tick's circle (it leaves the card; an answer stays). Above the card, two drawings beside v2's F: **H** (advised), the mark and "Welcome to Percho" where "Tune your feed" was, no My picks; **J**, nothing above the question, which is set at his design's 34 (the row had forced 29, `QuestionHeader.tsx`).
**Decisions**: my answer to 「你说呢」: on this first card both are spare. My picks opens a list with nothing picked, and the answers can be changed on the You tab ("Your choices"); "Tune your feed" is said to someone who has not seen a feed, and the card's own line already says why it asks. The later question cards keep their header: there it says why a question stands between two films, and My picks has answers to show; the page says so and offers to draw those too. The page names what is taken back: the header is his own (`Percho-V4.html`, phase979, 2026-12-11), and H and J, like F, take back 2026-12-10 「必须选择agent或者buyer 不能skip」.
**Issues**: in the first render the agent row's title came out at the support line's size (the demo's `.caption span` rule caught the highlight's span); mended before the push. `pnpm check` not run, as in phase1481 and phase1493 (the session's own worktree, the pool full, no `node_modules`; a static page and this entry).
**Next steps**: his letter (H or J). Then the app phase: phase1481's list, plus `QuestionHeader` with no My picks and its first row changed or gone on the opening question only.

## 2026-12-30 06:41 UTC — phase1500: search on the map, an answer for every search, and an agent's first screen

**Objective**: the owner, 2026-12-30: 「对 agent 显示地图是第一页面，对 buyer 显示 feed 是第一页面」; then on the first drawing 「搜索的提示词city第一个字母大写 去掉address，去掉省略号 / 搜索如果没有完全对应的有没有别的设计别让他落空？并且给出new request和new spotlight的选项？ / 搜索出结果能不能结合c的方案 上面依然显示地图 … 展示用整个都会区」, 「b - 竖着来 / new request / new spotlight 有点生硬」, and 「做」 on `/demos/agent-first-screen-v3` (phases 1484, 1489, 1490).

**What changes in the app**:
- **A search is answered on the map.** The map keeps the upper half and draws only what was found, moved to hold it; the places are cards one under another below (`SearchPile`). A tap on a mark brings its card up, a tap on a card opens the place. ✕ gives back the map where it was.
- **No search comes up empty** (`lib/search/answer.ts`): a community we have with no film gets its own card and a dashed ring on the map, then the filmed places nearest it with the miles; several of a name, each a card; a misspelling, the closest names; an unknown name, the filmed places nearest where the map was. Each offers "Ask us to make one" and "Make it yourself" (`TourActions`, was `EmptySearchActions`; the address page has them too).
- The box says "City, community, home, school". The map opens on the whole metro area.
- **An agent** lands on Search with the map up (`app/index.tsx`, `use-is-agent.ts`), also after signing up or signing in on a new phone; their bar is Search · Feed · Saved · Agent · You. A buyer's launch and bar are as they were.

**Server** (`/api/mobile/search`): a place that is known answers with its state and point; `close: true` when the misspelling step is what answered. Both are additions; phones in the stores ignore them. `fuzzy-name.ts` moved to `packages/shared`, so the phone orders by the same measure.

**Decisions**:
- Search on the map is everyone's (it is one tab); only opening on the map and landing there are the agent's.
- Letters inside a word are a weaker match than a word's beginning: "milton" put Hamilton Mill first and drew the map out to hold it (`beginsWord`).
- A name sharing only a word such as "Farms" is not offered as what was meant (`mayMean`): "zzyx farms" had six of them.
- An unknown name still asks for the pin on the map before it is sent (his 2026-12-03 ruling). A city with no film has only the first button: an agent makes a community's tour, not a city's.

**Issues**: a ringed place's name was written over a neighbour's, because a dot under it took it out of the names that hold room (`namesThatFit(…, always)`).

**Checks**: `pnpm check`; the real search functions read-only for nine queries, nothing logged; in the iPhone simulator on this build against a stand-in server: an agent's cold start, a city, a school, a known community, several of a name, a misspelling, an unknown name, a mark tapped, a card opened, a request sent, the pin; a buyer's cold start and search in Chinese. **Not tried**: Android, a real phone, Korean, Spanish and Vietnamese on the screen (their words are in), an address looked up on the map.

**Seen, not touched**: a buyer's first cold start held the JS thread for about 37 s in the simulator, on main's code as on this (38 s): an uncompiled bundle, with the Mac under heavy load. Not measured on a phone.

**Next steps**: nothing has gone out by OTA; that waits for his word. Search and the cards can go that way; the landing on a phone's first open needs the next store build.

## 2026-12-30 06:37 UTC — The drive to the highway is asked for again when the service does not answer (phase1498)

**Objective**: three community films of the KW list (Fox Valley, Old Atlanta
Commons, Brookwood Manor) stopped before their cut: "no highway minutes;
community:highway failed: } }".
**Actions**: `lib/communities/osrm.ts` (`driveTable`, tested) is the one way to
OSRM's public server: five tries, 5, 15, 30 and 60 seconds apart, for a request
that does not get through, a 429 or a 5xx. Used by `community:highway`,
`community:commute` and the city profile's fallback. `community-explore-step.ts`
no longer reports the closing brackets of a printed error in place of its reason.
**Decisions**: the page keeps asking for the figure (a page without it is not
whole); only the way of asking changed. No version of a part: nothing comes out
otherwise. Levels: community and city both have it.
**Issues**: nothing got through to the server from about 06:32 to 06:34 UTC,
with eight films being cut; each script asked once. At 06:34:35 the same request
answered three times in a row. What it was is not known: the brackets were all
that was kept.
**Resolution**: the three were asked for again at 06:35. Tried for real on
Brookwood Manor: 17.4 minutes to I-85, and the four drives to work.
**Learnings**: a free service that a film's cut waits on has to be asked more
than once, and an error has to be kept with its reason.

## 2026-12-30 06:27 UTC — Films and boards each have their own places on the Mac, and a place is filled the moment it is free (phase1497)

**Objective**: the second half of the owner's 「要多路并发 一个做board 一个做review 一个做渲染 不要线性处理」. With the photo queue in order (phase1495) and three reviewers at work, boards arrived and were judged within a minute, and the Mac became the line everyone stood in.

**Found**: a board sent back for other pictures and a film to cut shared eight places, boards first. Of the eight, four were boards being put right, so four films were being cut and 25 pieces of work were waiting. A piece of work was also taken only with the 30-second report (about 40 s apart), so a place that came free stood empty until then.

**Actions**:
- `boardsToStart` (`lib/review/mac.ts`, PURE, tested): eight films and, beside them, six boards.
- `mac-report.ts`: `takeBoards` starts what there is room for, with every report and also when a piece of work ends (`runCommand`), so its place is filled at once. `startCommand` marks a row only if nothing has begun it: two processes may look at the same moment.

**Decisions**: the two lanes do not compete. A film waits on the render workers; a board's new plan is a minute spent waiting on the models. No restart was needed: each report and each piece of work is a process of its own and reads the code as it stands.

**Also**: while a board's film is cut, the photo queue still moves (Ken Burns clips are the processor's, enlarging is the GPU's), so nothing was changed in the order the render workers take their work.

## 2026-12-30 06:17 UTC — phase1496: percho.co opens on the Agents page, rebuilt to bring agents in

**Owner**: 「把 Agent 作为一个默认的页面」, after his talk with Vivian about promotion; then, on five rounds of the demo (phases 1482–1491), 「做」. The rulings on the way are in those entries.

**Actions** (web only, no OTA):
- **Addresses**: `/` is the Agents page; the Buyers page is at `/buyers`; `/agents` answers with the same page as `/`, which is its canonical. The tabs keep their order. The old buyer addresses (`/browse`, `/saved`, …) go to `/buyers`, `/dashboard` to `/`. "Tours" in the footer and Android's "Watch tours on the web" go to `/buyers#tours`.
- **The page** (`_components/AgentsPage.tsx`): the app is the first button, "See how it works" the second, the code for a computer under them; a band of three counts and Vivian's words; Community Picks as a text and the client's page in a phone that scrolls by itself (`PicksPhone.tsx`), each cover playing that neighborhood's real tour; the app again after its steps; an address form at the foot. On an Android phone, told from the request, the form stands in the hero and no App Store button is drawn in the page.
- **Counts** (`lib/site/figures.ts`): read, kept an hour, rounded down to the hundred. Today 858 tours, about 5,600 facts, 4,159 homes. If they cannot be read the page goes out without them.
- **Addresses left** (`agent_signups`, RLS on, no policies): email, what was asked for, the place they would like a tour of, the link they came by. `/api/site/agent-signup`; listed with a CSV at `/admin/people/signups`. Nothing is emailed. The Privacy page says so.
- **Channels** (`_components/channel.ts`): `?s=kw-office` on any page of the site is kept for the tab and goes on every app button, the code and the form. It had been counted for the page view and lost at the tap.

**Decisions**:
- The homes are Active alone: the demo's 4,292 held 133 under contract or pending. The facts are the lines printed on neighborhoods with a tour; the demo's 7,060 counted cities' and places without one. Both numbers on the page are lower than the demo's for that reason.
- "Tell us where" led, in the demo, to a form with nowhere to say it. The foot form has an optional field for the place.
- A tap by someone who came through a link of ours is counted under the link, not under the button (`landing-…`): Apple's campaign takes one name, and the channel is the one being paid for.
- The FAQ's "Most tours are around Atlanta" is gone with 「不要写只局限某一个地方」. The Buyers page still names Atlanta in its FAQ and its description: his ruling was on the agents' page, so it is left and told to him.
- `csvEscape` moved from the leads export to `lib/utils/csv.ts`, one copy for both files of visitors' words.

**Verified**: `pnpm typecheck`, `lint`, `test` (3,509 web, 1,674 mobile), `unreachable`, `next build`. In Chrome driven over its debugging port at 390, 412 (Android) and 1280 wide: a full round of the scroll, that a wheel holds it, the tour playing in the phone, Like, the channel on every button and still there on `/buyers`.
**Learnings**: `/json/new` tabs opened together are hidden tabs, and a hidden tab runs no animation frame: one Chrome for each check.
**Not seen**: a finger on the phone in Safari.
**Next steps**: Android's launch must also turn off `AppLink`'s "Watch tours on the web" and this page's Android form (`docs/android-release.md` names only `ANDROID_APP_LIVE`).

## 2026-12-30 06:13 UTC — The photo queue is worked place by place, so boards, reviews and renders run side by side (phase1495)

**Objective**: the owner, looking at the Mac mini page with a batch of 97 films under way: 「渲染怎么是空的？要多路并发 一个做board 一个做review 一个做渲染 不要线性处理」.

**Found**: nothing was broken and nothing was idle but the last two lanes. Forty tours were waiting for their photos to be enlarged, and the workers took the next photo by `id`, which is random. All the places' photos were one heap, so every place was ready when the last one was: 39 places waited an hour and finished within the same few minutes. Until then there was no board to review and nothing to render, and afterwards all of it at once.

**Actions**:
- `claim_enhance_job` (`scripts/render-worker/worker.py`) takes the photo described first (`tagged_at`, then `id`). A place's photos are described together, so they are enlarged together, and its board opens while the next place's are being done. For every level: community, city and metro area photos are in the one table.
- `tests/test_enhance_order.py`: three places of ten photos come out one after the other (fails on the old order).

**Decisions**: `tagged_at` and not a new column: every row in the queue has it since photos are queued after they are judged (phase1474), it needs no migration, and tours begun on older code are ordered by it too. A photo that a person asks for again on the admin page was described long ago, so it goes first, as it should.

**Learnings**: one photo is 2.3 s of work, 1.85 of it on the GPU (the model itself opens in 0.2 s), and six at once already fill the GPU, at about 2,100 photos an hour. More processes would not help. A community had 35 photos waiting to be enlarged on average (35 communities of this batch) and its film shows 24: enlarging only the ones a film shows would save about a third, not done.

**Next steps**: the workers load this when they are asked to start again between two jobs ("Restart when free").

## 2026-12-30 06:07 UTC — phase1494: demo — the Explore page on a swipe up, its middle redrawn after how Redfin and Zillow describe a home (`/demos/swipe-up-explore-v9`)

**Objective**: the owner on v8's one screen of answers (phase1483), 2026-12-29: 「对上滑explore页面 保留之前facts左右分开放前几个的设计 点击all再看全部 / safety 有歧义 low表示没有自然灾害 但是人想的是不安全 / 中间这几个部分要设计一下 要有理有据 你参考下redfin zillow是如何对房子进行描述的 给我你的设计 / you may also like tools reviews 可以保留 / sources something wrong 并排放 / 给我再demo」. So the swipe up brings the page itself, not a short sheet; v8's cut is not taken.

**Actions**: `apps/web/public/demos/swipe-up-explore-v9/` — `page.js` (on v8's `GlanceDemo`, v7's sheet: nine tenths of the screen, scrolling), `page.css`, `page-data.js` (Windward, Seven Oaks, Vickery as the app had them today), `index.html`. Loads v1, v3, v4, v6, v7 and v8's files by full path.

**What is drawn**:
- As he said: Facts in two columns, two a side, "All N"; You may also like, Tools, Reviews as they are; Sources and "Something wrong on this page?" on one line.
- The middle, two ways. **1** (recommended): five named blocks with what they hold open on the page — What it costs (median and range of sales; a month before the mortgage as tax, utilities, HOA), The homes (kind, years, size, beds, lots, amenities), Schools (each by name with its share), Getting around (minutes to GA-400, Perimeter, Buckhead, Downtown, the airport, usual and rush), Flood & emergency. **2**: the grid kept, six tiles, named and worded by the same rules.
- The rules, from how the two portals write: a block is named for the thing, not for a quality (Schools, Flood risk — not Safety, Convenience, Potential); a level never stands alone ("Flood risk · Minimal", "Natural hazards · Low risk", green with a tick — "Safety · Low" read as unsafe); schools one a line; money as a month with its parts; no score of our own on risk, only the fact and whose it is.

**Decisions**:
- Potential, Cost and Dues are one block: all three are money. A month is tax + utilities + HOA in one figure; today's Cost leaves the HOA out for a community whose dues are a tile of their own. To be settled if built.
- "Coming up" is left out: events go stale.
- 1 reverses his 2026-12-20 small tiles (phase1083, one figure a tile), and says so on the page. Its cost, measured: the middle is about 1,050 pt and 145 words against today's about 550 pt and 55; 2 is about 400 pt and 60 words. My reason for 1: of 130 visits "All" was opened 3 times — what is behind a tap is not seen.

**What was checked of Redfin and Zillow**: found today — Redfin's Flood Factor with a word on a 1–10 scale and the FEMA zone, its list of up to five schools with GreatSchools ratings, Walk / Transit / Bike Score; Zillow's nearby schools with distance; Zillow taking climate scores off listings in December 2025 after agents' complaints. From my own knowledge of their pages, not opened today: the monthly payment's parts and sections lying open. The page says which is which.

**Checks**: both by touch in headless Chrome at 390 × 740 (open, "All", scroll to the end, close); 1 drawn and scrolled in the iOS simulator's Safari — "All" there not hit. Nothing in the app changes.

**Next steps**: 1 or 2; whether a city's and a metro area's page take the same rules. Still open from phase1483: the round Explore button.

## 2026-12-30 06:06 UTC — phase1493: the first open drawn again, with the agent's way in made large (`/demos/first-open-v2`); nothing in the app is changed

**Objective**: the owner on `/demos/first-open-v1` (phase1481): 「第一次打开 - 参考下别的app再设计一下 你推荐的那个agent start here 字会不会有点小 他们找不到？」.
**Actions**: `apps/web/public/demos/first-open-v2/index.html`, made from v1's drawing code; its one picture is `/demos/question-cards-v7/the-river-club.jpg`, already on the site, named by its full path. Two new drawings beside v1's A: **F** (advised), the feed's first card with the agent as a row of its own under the three answers: full width, tinted, an arrow in place of the tick, "I'm a real estate agent / Set up your agent account"; **G**, a welcome page with one picture, "Feel the neighborhood first" (his line), a green "Start exploring" and an outlined "I'm a real estate agent" of the same size, the question card after it.
**Decisions**: he is right that the small line is too weak. Homesnap, the nearest to us (buyers and agents in one app), makes a buyer by default and has a plain "I am a Real Estate Agent" choice at registration; MLS help pages still have to tell agents who came in as a consumer to log out and begin again. Homes.com has "Are You an Agent?" on its sign-in page, Zillow a tick on the sign-up form; Fiverr and Airbnb keep the other side on the profile page; Upwork asks at sign-up, where the two sides are of a size. So: no one asks everyone on the first screen, and the professional's way in is a row or a button, never small print. F is v1's B built properly: as large as an answer, but drawn as a way out of the card, since an answer ticks and stays and this one leaves. The page says which of his words each takes back: F takes back 2026-12-10 「必须选择agent或者buyer 不能skip」; G does not (still one of two, no skip).
**Issues**: G's line under the title ("Video tours of Atlanta communities, picked for you.") is mine, marked as such on the page. `pnpm check` not run, as in phase1481: the session's own worktree (the pool full) has no `node_modules`, and the change is a static page and this entry.
**Next steps**: his letter (F or G; A and B stand), and whether the agent's line on the sign-in page and the You tab is made a row as well (「都加大」). Then the app phase named in phase1481's entry.

## 2026-12-30 06:03 UTC — phase1492: a figure's card is never on another place's photograph; the cities' cards follow the order they are said, as the metro areas' do

**Objective**: the reviewing agent of the KW batch left Warner Robins on /review: Quail Run Elementary stood under "#91 · public middle schools in Georgia" and Feagin Mill Middle under "#305 · public elementary schools". Bethlehem had gone on show with a middle school's #185 on Bethlehem Elementary.

**Actions**:
- `apps/web/lib/poi/tour-steps/city-script.ts`: `putCards` in place of `placeCard`, behind both `timeCallouts` (the `script` and `section` steps) and `addCallouts` (`cards`). A line's cards are given pictures together, not first come first served: as many as fit, none on the photograph of another place the line names, in the order they are said, each as near its words as that allows. The place a figure is said of is the one it is "at" ("about half at Shorewood"), else the last named before it, else the first after. A figure with no picture left but another place's is left out.
- `saidAt`: where a line says a place. "Bethlehem Elementary School" is the city's name and filler to the last word, so `orderBySaying` read it as not said and put its photograph last; a whole name, or the name without "School", is looked for first.
- `area-script.ts`: `cardsInOrder` is gone; an area's film uses `timeCallouts` too. The order had been put right there in phase1271 and at that level only: this is the case CLAUDE.md §11.6 was written for.
- `same` rows under `city.film.rules` v5 and `area.film.rules` v8. A community's film has no figure cards.

**Measured** (read only): the 83 city films on show, 865 cards, each held against where the rule would put it. Seven cards in four older films are on the wrong school: Johns Creek (1,218 and 1,268, SAT, swapped), Norcross (85.4% and "#18 · Best Public High Schools", swapped), Tucker (900 and 99%, swapped), Milton ("Top 1% · Georgia elementary schools" on Northwestern Middle). With Bethlehem, of this batch, five films. My count matches figures to spoken words roughly; the lines it could not match were read by eye.

**Decisions**:
- No repair step: a stored script keeps no `said`, so a card already placed cannot be placed again by the rule. Bethlehem's and Warner Robins' (this batch) are moved in their stored scripts and planned again, lines and voice kept. The four older films stay as they are until the owner says.

**Checks**: typecheck, lint, unreachable 0; web 3,501 and mobile 1,674 tests passed.

## 2026-12-30 06:02 UTC — phase1491: the Agents-page demo — the client's page scrolls by itself in the phone (`/demos/agents-landing-v1`)

**Owner**, on phase1488's demo: 「好多了 Community Picks 让这个手机截图自然滚动可以吗？不让不知道下面的东西」.

**Actions** (the demo page only): the page in the phone moves by itself while the phone is on screen — about half a screen in a second, a rest of a second and a half, on to the end, then back to the top and again; one round takes about 17 seconds. A touch, a wheel or the film playing stops it, and it goes on five seconds after the last touch. A visitor who has asked their device for less motion gets a still page they can scroll. The "Scroll the page" label is gone. The agent's bar now stays at the top of the phone as the page moves, as it does on `/p/<code>`.

**Learnings**: headless Chrome with `--virtual-time-budget` runs about ten animation frames in nine seconds, so a `requestAnimationFrame` loop cannot be seen there. The scroll is driven by a 16 ms timer, which virtual time does run; its positions were logged over 26 seconds (0 → 312 → 624 → … → 1753 → 0 → 312) and three moments screenshotted.

**Not seen**: on a real iPhone — whether a finger on the phone takes the scroll over cleanly. Asked of him.

**Not run**: `pnpm check` (as phase1482).

## 2026-12-30 06:01 UTC — phase1490: the agent's first screen, third demo — found cards one under another, the two buttons in plain words (`/demos/agent-first-screen-v3`); nothing in the app is changed

**Objective**: the owner on phase1489's page: 「b - 竖着来」 (what a search finds is laid as cards one under another, the map above), and 「new request / new spotlight 有点生硬 说点人容易理解的？」.
**Actions**: `apps/web/public/demos/agent-first-screen-v3/index.html` (it loads Leaflet from v2's folder). The same engine with every search laid his way, one phone that goes from opening to a search, one of a search met, three of a search not met. The page opens on the buttons' words, three pairs to choose from; the phones carry the first.
**Decisions**:
- The words drawn: "Ask us to make one" and "Make it yourself", over one small line, "Your photos or videos, your name on the tour". The other pairs on the page: "Request a tour" / "Shoot it yourself", "Get it filmed" / "Film it myself". "New …" reads as a form to fill in; each of these says who does the work.
- "No video tour yet", not "No film yet" and not "Spotlight" on the card: his word of 2026-12-10 for the welcome page, 「就用video tour 大家都懂的」. The tapped button reads "Asked ✓" and promises no day, as "Requested ✓" does today.
- A misspelling's last card asks "Not one of these?"; a name nobody has says "We don't know this one yet".
- Not searching, the map keeps the rail swiped sideways (his 「a」 of the first page); searching, the map is 250 px with the cards under it. Two forms of one tab, said on the page as it was on v2.
**Next steps**: his number for the words and 「做」; then the order on the page: the box's words, a search answered on the map, the not-met cards (OTA); then an agent landing on Search with the bar reordered (store build). Generator: `template3.html`, `gen3.py` in `~/.config/percho/session-notes/agent-first-screen-2026-12-30/`.

## 2026-12-30 05:47 UTC — phase1489: the agent's first screen, second demo — a map that moves, search answered on it, no search left empty (`/demos/agent-first-screen-v2`); nothing in the app is changed

**Objective**: the owner's answers to phase1484's page (`/demos/agent-first-screen-v1`): 「a」 (the map with its cards along the foot); the search box's words: 「city第一个字母大写 去掉address，去掉省略号」; 「搜索如果没有完全对应的有没有别的设计别让他落空？并且给出new request和new spotlight的选项」; 「搜索出结果能不能结合c的方案 上面依然显示地图 下面是那种横屏的卡片样子」; 「给我demo」; and, of where the map opens, 「展示用整个都会区」: no question at sign-up.
**Actions**: `apps/web/public/demos/agent-first-screen-v2/` — `index.html`, and Leaflet 1.9.4 beside it (`leaflet.js`, `leaflet.css`; BSD-2). Six phones on one engine, each a real map (OpenStreetMap's tiles, asked for as the page is used), the box a real field:
- **Open**: the whole metro area, numbers where the films are; a tap on a number goes in to the photographs and the rail of cards. The box reads "City, community, home, school".
- **Found** ("Milton"): the map stays, drawn with what was found alone and moved to hold it; the first card is the city, then its filmed communities. Two ways to lay the cards: (a) the same rail, swiped sideways (advised); (b) one under another, the map 250 px.
- **Not met**, three cases, each with a card carrying "New request" and "New Spotlight": a community we know with no film ("Windsor Downs": the map goes to its point, a dashed ring, then the nearest filmed ones with their miles); a misspelling ("windwrd": the closest names, the two buttons on the last card); a name nobody has ("Zzyx Farms": the two buttons first, then the filmed ones near where the map is).
**Decisions**:
- "去掉address" is read as the word alone, so "home" stays: "City, community, home, school". Said on the page as the new wording, for him to correct.
- 「横屏的卡片」 can mean the rail swiped sideways or the wide card stacked; both are drawn and the page asks.
- The found state on the map takes back his 2026-12-07 word for one white page of answers (phase748). The page says so, and says what he disliked then (a sheet over the map with a handle and three heights) is not what is drawn: nothing is laid over the map, only its marks and its cards change.
- A community without a film is still never answered with a like-named one (phase1284): it is answered with itself, marked "No film yet", and what is NEAR it by distance. Only a name that matches nothing we know is answered by closest spelling.
- The known-but-unfilmed communities in the demo are the 444 of the KW North Atlanta list not on show (`places.json` in that session's notes: name, city, point).
- The frame it opens on is centred a little north of today's `METRO_REGION` so that Cumming is in it; the bands (numbers past a 0.30° span, names under 0.06°) are the app's.
**Correction to phase1484's entry**: "127 cities" was the pool's geo units; 62 of them carry a film.
**Not built**: anything in `apps/mobile`; schools and homes in the demo's search; past searches.
**Next steps**: his letter (a or b) and 「做」. Then the app, in this order: the box's words and the not-met cards (OTA); Search answering on its map for everyone or for agents alone (to ask when building: he spoke of agents, the Search tab is one screen); an agent landing on Search with the bar reordered (store build, since a new phone's first open runs the build's own code). The page's generator is in `~/.config/percho/session-notes/agent-first-screen-2026-12-30/` (`template2.html`, `gen2.py`).

## 2026-12-30 05:44 UTC — phase1488: the Agents-page demo — Community Picks as the client's page in a phone, three counted figures (`/demos/agents-landing-v1`)

**Owner**, on phase1486's demo: "5 languages" and "No app" 「这两个有点weak」; and 「Community Picks 给的demo不够直观 三个并排 不如那种一个页面上下 真实的网页分享感觉」.

**Actions** (the demo page only):
- Community Picks: the three cards side by side are gone. A text message with its link card, then a phone with the client's page in it as `/p/<code>` lays it out — the agent's bar, the title, a short letter, the criteria, then the three places one under another, each with its cover, figures, facts, homes button and Like / Not for us / Note. The page scrolls inside the phone; Like and Not for us answer a tap; the first cover plays the example film. On a computer the phone is on the left and the four steps on the right.
- The proof band has three figures, each a count: "700+" tours, "7,000+" facts about those places, "4,200+" homes refreshed every 6 hours. Counted today: 5,975 lines in `community_facts` and 1,085 in `city_facts`.

**Decisions**: the two he found weak were not numbers. What replaces them is the third thing Percho has a count of, and it is what lets an agent speak for a place they do not know. No "checked" is claimed for the facts: older lines were kept before the check existed. The letter in the phone is example copy for him to read, as Emily Carter is.

**Not run**: `pnpm check` (as phase1482).

**Next steps**: his word, then the build. In the build the phone's page should be drawn by the same data as the cards were (`PICKED`), and the two counts read from the database.

## 2026-12-30 05:40 UTC — phase1487: a sight that is itself a house is shown by its pictures; the library's photos of other towns are out of use

**Objective**: Dunwoody (KW list) stopped at its third board. Its line "Residents saved the Cheek-Spruill House" had no photograph left: the reviewing agent had sent back two pictures of the shed beside the house, and the three of the house itself were refused by the pipeline as "listing photo — one home, not the community".

**Found**: that rule (owner 2026-08-23, houses for sale are no community) looks at what the tagger says is in the frame and not at what the place is. At a museum or a landmark that is a house it takes out the sight's best pictures: Barrington Hall's front in Roswell, Stately Oaks in Jonesboro, the Archibald Smith home, the Herndon Home, Dr. King's birth home.

**Actions**: `initialVerdict` (`lib/poi/tour-steps/shots.ts`) is told the place. Where its type is a museum or a historical or cultural landmark AND the tagger calls the picture by the place's whole name, it is the sight, not one home. Every level has it: the `filter` step is one for communities, cities and metro areas, and the page's tiles (`pagePhotoRank`) use the same verdict. A community's own places are not touched (the amenity rule in `computeFinalShots` stands).

**Decisions**:
- By name, not by type alone. Read on all 38 one-home pictures at the 281 sights in the library, type alone also lets in a rented room filed under Roswell's Historic District and a house under Newnan Square; the name lets in 24, each of the sight, and keeps out 14. Lyons Farm's farmhouse is not named by the tagger and stays out.
- `same` rows under the current versions of `plan.rules`, `city.film.rules` and `area.film.rules`, not new numbers: it changes 24 pictures of 13 sights, and nearly no place would come out otherwise.
- The 24 go back to `pending` (8 in the library, 24 city verdicts; none was a person's) — candidates only. No film on show changes.

**Also done**: the photos of phase1485 that their own Wikimedia pages put elsewhere. 86 in the library, 13 already refused; the other 73 are refused now (`board: Not this place — by its own Wikimedia page: …`, the old rows kept in the batch's notes). No board still waiting held one; the 20 films on show that do are untouched and wait for his word.

**Checks**: typecheck, lint, unreachable; 3,494 web and 1,674 mobile tests.

**Next steps**: pull the reference worktree, bring the 24 back, ask Dunwoody again. Bethlehem has the same stop for another reason — its one "post office" photograph is an advertisement — and gets its lines written again.

## 2026-12-30 05:30 UTC — phase1486: the Agents-page demo with counted figures, Vivian's plain line and no place named (`/demos/agents-landing-v1`)

**Owner**, on the demo of phase1482: 「读实际数」; Vivian's line 「不用写founding 就平常用的署名」; 「你去查fmls拿真实的homes数据 - 这个数字有人关心吗？你再想想有没有别的可以展示的」; and of the coverage line, 「不要写只局限某一个地方」.

**Counted** (production, one count each): 4,292 FMLS homes for sale in the app, not the 580 of Vivian's notes; tours on the site 717 (649 communities, 68 cities). Also looked at and too few to print: 11 Community Picks sent, 9 agents, 9 Spotlights.

**Actions**: the demo's proof band has four figures — "700+" tours, "5" languages, "No app" needed by the client, "4,200+" homes refreshed every 6 hours from the local MLS. Vivian's line is "Keller Williams North Atlanta". The coverage line names no place: "Don't see a neighborhood you sell? Tell us where."

**Decisions**:
- The homes count stays, last of the four. An agent has the MLS and does not need a count from Percho; what the figure says is that the homes a client sees under a pick are current, so it is printed with its "every 6 hours".
- "No app" is there because it is the first thing an agent asks of a link sent to a client; it is a fact of the product and never needs counting.
- Not drawn, because it names a place: 493 of the 500 communities that sell most in FMLS have a film (phase1478). It is the strongest coverage figure there is, should he want one for an Atlanta audience.
- On the page as built, the two counts are read from the database and rounded down to the hundred, so neither is edited by hand.
- Whether Vivian's line should say what she is to Percho was raised with him once; his word is her usual line.

**Not run**: `pnpm check`, as in phase1482 (no `node_modules` here, the pool full, one static file).

**Next steps**: his word on the demo, then the build.

## 2026-12-30 05:21 UTC — phase1485: the KW list's 21 cities have their links; a Wikimedia photo is judged by its own page; towns of eight photographs are filmed

**Objective**: the KW North Atlanta list (owner 2026-12-29: 「先做城市 再做社区」, then the communities of market size at once). Oakwood, the first of the batch to be cut, was kept off show; two small towns and Hampton had stopped at the script.

**Found, and what is done**
- **Oakwood kept off show**: "its page is not whole: Tools lack Redfin, Trulia, Homes.com". `REDFIN_CITIES` is a table by hand and none of the 21 new cities had a row; nine of them are also in counties not in `COUNTY_LINKS`. Added: 21 Redfin pages (each number read off Redfin's own indexed page for that city; Macon's is `36061/GA/Macon-Bibb`), the counties Bibb, Clayton, Coweta, Houston, Monroe, Polk and White (site, assessor, district), and Carrollton City Schools for Carrollton's own page. Bibb's, Clayton's, Monroe's, Polk's and Carrollton's district sites refuse a script and were confirmed by search. The gate is at the last step, so nothing rendered is lost: the board is asked again.
- **Photos of another town with the same name**: the Commons search was trusted on a file's title. Of 1,646 Wikimedia photos in the library, 71 are of elsewhere by their own pages (39 by coordinates, 32 by the state they name) and 55 say nothing of where they are. In films ON SHOW: 6 cities (Loganville opens on Loganville, Wisconsin; McDonough has the Henry County courthouses of Missouri and Tennessee and a house in Mobile, Alabama; Calhoun, Conyers, Roswell, Rome one each) and 14 communities, whose "Centennial High School" is the one of Ellicott City, Maryland (12) or of Calgary (5 of those) and whose "Heritage High School" is Leesburg, Virginia's (2). `isOfCity` (`lib/poi/commons.ts`): with coordinates, within 60 miles of the city; else its state named in the title, categories or description; neither, not taken. Both users of the search (`city-commons`, `city-shots`) go through it. A metro area and a community borrow their cities' places, so they have it by that; `scripts/admin/city-photos.ts`, by hand, does not.
- **A place with no photograph was put to the writer**: `offeredPhotos` kept only a scene's first photo, and where that one had been left out before it, the whole scene went. Hampton High School stood last in the list with none, and the writer took its input for cut off. The best of a scene is now the best of those given.
- **Towns of ten and eleven photographs** (Pendergrass, Bethlehem): `MIN_POOL` 12 → 8, on his words of 2026-12-26 (「都做」) and on Lithonia (「不跳过 有啥拍啥」). Pendergrass is 48 s and 11 pictures; Bethlehem 46 s, 11 pictures, and has no Homes part.
- `city.film.rules` v5 for the last three; for new films only.

**State of the batch at 05:20**: 15 of the 21 cities and 20 communities have a board; the rest are being made (40 tours at once, the photograph enlarging is the limit). A reviewing agent looks at every board on his word (「你单独开一个agent做审核 如果没问题直接渲染上线 我回去线上做这一批的review 有问题再重新渲染」): it passes or sends back with marks, under no person's name; two communities are on show, three cities are being cut.

**Waits for his word**: the wrong photos in the 20 films on show (counted above) are left as they are.

**Next steps**: pull the reference worktree, ask again for Oakwood; open the six cities still in the film stage; the 16 communities with no photograph of their own in FMLS are named to him.

## 2026-12-30 05:21 UTC — phase1484: a demo of an agent's first screen being the Search map (`/demos/agent-first-screen-v1`); nothing in the app is changed

**Objective**: the owner: the work now is for agents, an agent searches and looks at a map, and one who lands on the feed does not know where a card is or what it has to do with them. He is weighing the map and search as the first page, pointed at Redfin and Zillow, asked what the feed is then for, and named the middle way himself: the map first for an agent, the feed first for a buyer. He asked for a judgement, then 「可以出demo」.
**Judgement given**: his middle way is the right split, not a compromise. An agent comes to look something up (they know the names; their question is "have you got mine"), a buyer comes to browse (a newcomer cannot search a name they do not know, and every swipe is what Percho learns from). The map decides where to look, the card how it is seen: a place tapped on the map still opens on its card, so his 2026-12-29 「第一眼永远应该是feed」 stands. A buyer's first screen stays the feed.
**Actions**: `apps/web/public/demos/agent-first-screen-v1/` — `index.html`, `city.jpg`, `metro.jpg`. Three phones of what an agent lands on, with today's 758 filmed communities in them (place, cover, price, figures), to tap, swipe and type in: A the map with the rail of cards at its foot (advised), B the list as Search is today, C the map over a list (Redfin's way). Then where the map opens: today's frame, one question at an agent's sign-up ("Where do you work most?", advised), the phone's location, or no question. The bar is drawn Search · Feed · Saved · Agent · You.
**Read first**:
- The feed's pool, once, by the request a phone makes (`/api/mobile/feed?stage=4&offset=0&limit=200&videosOnly=1&listings=0`): 758 communities, 127 cities.
- A phone-sized map centred on Alpharetta holds 27 filmed communities between the search box and the rail (52 on a full 390 × 560 frame at that zoom). I had told him the risk of the map was that it looks empty; around the northern cities it does not. The risk that stands is the name search: 23% of the KW North Atlanta list's communities have a film today.
- `METRO_REGION`, the frame the map opens on, is centred on downtown Atlanta with 0.45° of longitude across the phone, so its top edge is near latitude 34.1: Cumming, the city with the second most films (53), is off the screen. Worked out from the constants, not seen on a phone.
- `agents` has no column for where an agent works, only `brokerage`. Opening the map on an agent's own area needs the question (and a column), the phone's location, or a guess.
**Decisions**:
- The map under the phones is OpenStreetMap's tiles, thirty-five of them fetched once and stitched into two pictures, with its credit on each; the app draws the system's map. The marks are placed from each community's own point; marks closer than 19 px are drawn as a count, which is like the app's rule and not the same.
- The no-film answer in phone A is the existing two buttons (`EmptySearchActions`: Request, Take photos or videos), put first. "Windsor Downs" and the other nine names it answers that way are communities of the KW list held for having no photo of their own; each was checked against the pool (Nottingham Gate has a film now and was left out).
- The opened card is drawn with the median price in its first figure, as the feed's card has it; the rows and tiles print the range, as `lib/place/lines.ts` does.
**Beside the other session's page**: phase1481's `/demos/first-open-v1` proposes taking the "agent or buyer?" cards away. If he picks that, an agent is known only at sign-up, and the question drawn here follows the sign-up; the page says so. Its count is worth holding beside this one: of 25 phones that answered, 23 said buyer and 2 agent.
**Not built**: anything in `apps/mobile`. The page ends on two things to answer (A, B or C; ask, locate or neither).
**Learnings**: the pool's covers are all in `community-covers`, so a static page on percho.co can draw them small through `/api/photo/cover/…`, which reads Storage and is cached a year. A new phone's first open runs the store build's own code (phase1481's finding), so where an agent lands on their first open changes only with a store build.
**Next steps**: his two answers. Then one phase in the app: `app/index.tsx` (where a signed-in agent is sent), the bar's order in `components/TabBar.tsx` (`AGENT_TABS`, and the order of `Tabs.Screen` in `(tabs)/_layout.tsx`), Search opening on its map for an agent, the frame it opens on, and, if he says ask, a column on `agents` and the step at sign-up. The scripts that made the page are in `~/.config/percho/session-notes/agent-first-screen-2026-12-30/`.

## 2026-12-30 05:14 UTC — phase1483: the swipe up taken up again — one screen of answers over the card, not the Explore page; a plan and its demo (`/demos/swipe-up-explore-v8`)

**Objective**: owner 2026-12-29, after an afternoon with a friend: the Explore page has very much text, and getting to it is friction; 「重新 pick up 关于上滑交互的这个设计 … review 最新的 code base 和 app 的状况，给我一份新的方案 … 减少 friction，减少文字和数字等不必要的 overhead，同时保留对 buyer 有用的、有意义的信息」. The hold of phase1329 is lifted for the design; nothing in the app changes here.

**Where the app stands** (main `ca66ad11f`): the drawer of phase1326 is in the code and off (`PAGE_IN_CARD = false`, phase1467); a swipe up does nothing; every way into a place opens its card (phase1471) and the page is pushed from the round Explore button and the figures. Seen in the simulator with today's bundle: a community's page is three screens — photo hero, green name band, Facts (4 of Windward's 14, three lines each in two columns), eight tiles, You may also like, Tools, Reviews.

**Measured**:
- A community's page: about 180 words and 10 figures, 30 links in Tools (its largest block of text); 160–380 more words behind "All". Three of the eight tiles say again what stands over the card (price, HOA, year built).
- `mobile_events` since 2026-12-03, our phones out, read only: 43 phones, 23 watched a film, 12 ever tapped Explore; 130 timed visits to a place's page — median 14 s, 58 under 10 s; "All" facts opened 3 times; a figure over the card tapped 7 times. Small, and some may be simulators.
- 752 communities have Facts; 749 of them drive times, all highway minutes, 711 a monthly cost. Fact lines: median 37 characters, 90% under 42 — a line each at the card's width.

**The plan**: people give the page one look, so the swipe up brings that look and nothing else — one screen, as tall as what it says (about 62% of a phone), no scrolling: three facts a side in a line each (a tap unfolds its sentence and source in place), which schools, minutes to Perimeter / Buckhead / Downtown, then Homes for sale · Map · Photos, and "More about <name>" for the page as it is today. About 75 words. The film stops under it and goes on; no sideways turn while it is up (v7's ruling). Ways in, all to the same sheet: swipe up, the bar under the film (his pick of v6), the Explore button, a figure over the card.
- Left out as said twice: price, HOA, year built, the schools' word. Behind More: monthly cost, hospital and flood zone, events, Tools, also-like, reviews, sources.
- Only the page layer (§11): no film, fact or figure is made again. Cities and metro areas take the same skeleton.
- Each opening is to be logged with how it was made, and each "More": phase1329's first question — is a swipe up the right form — gets figures.

**Put to him**: 1 (facts + schools and drive, recommended) or 2 (facts alone); the round Explore button kept for now, opening the same sheet, its end decided by two weeks of figures; the page left as it is behind More, slimmed after.

**Actions**: `apps/web/public/demos/swipe-up-explore-v8/` — `glance.js` (on v7's `FullDemo`), `glance.css`, `glance-data.js` (three communities as of today), `today.jpg` (the app's page, from the simulator), `index.html`. It loads v1, v3, v4, v6 and v7's files by full path: the folders stay together.

**Checks**: by touch in headless Chrome at 390 × 740 (both); 1 with real touches in the iOS simulator's Safari — a fact's unfolding in Chrome only.

**Next steps**: his three answers; then the app, JS only, on the drawer's gesture code (kept) with a new sheet in place of `CardPage`.

## 2026-12-30 05:13 UTC — phase1482: a demo of percho.co opening on the Agents page (`/demos/agents-landing-v1`); nothing on the site is changed

**Owner**: he and Vivian talked through promotion. percho.co should open on the Agents page, the three tabs in the order they have, and the page should do more to bring an agent in. Vivian's notes: no proof (numbers, a quote), the app button is not the first button, no way to leave an address (an Android agent above all), coverage is said only in a FAQ answer, links per channel. To the plan: 「就说1000+」, 「我觉得不要局限在 Metro Atlanta」, "the local MLS" over naming FMLS (「听你的」), 「放数字也挺好的」, and 「给我demo先」.

**Actions**: `apps/web/public/demos/agents-landing-v1/index.html`, one static page: the live `/agents` page's own HTML and stylesheets with the changes drawn in. Agents lit in the bar; the hero's first button is the app and its second "See how it works"; the code for a computer under it; a proof band under the hero (three figures, Vivian's words, one line on coverage); the app button again after Community Picks; an address field at the foot ("Get agent updates"), and on an Android phone in the hero in place of the app button. Two switches at the lower right: the Android look, and an outline round what is new. No button or field there sends anything.

**Decisions**:
- Nothing of the site itself is touched until he has seen it: the default page, `/buyers`, the list of addresses and its table, the `?s=` carried from the page to its buttons are all still to build.
- The figures in the demo are placeholders. "1,000+" is his word; the sitemap lists 649 communities and 68 cities today (717), and the log has 752 communities on show. "580+" homes is from Vivian's notes and was not counted. Told to him with the demo: the page should read both and round down.
- Coverage is one line under the quote, "Tours around Atlanta and Seattle today", that sends an agent elsewhere to the address field; the hero says only "For agents". Thirteen cities around Seattle are on show.
- Vivian's quote is hers, under her name. Its last words, "Percho's founding agent", are a placeholder for what she is to Percho, which he has to say. His other thought, another name or made-up figures, was not drawn: a quote nobody said, or a number that is not so, is not put on a page that asks agents to trust it. The second quote in her notes is a blank for a real agent's words.
- Her dash in the quote is a full stop, as the site writes.

**Not run**: `pnpm check`. This worktree has no `node_modules`, the pool's eight workspaces are all claimed, and the change is one static file and this entry.

**Next steps**: his word on the demo, on Vivian's line and on the two figures; then the build as one phase, web only.

## 2026-12-30 05:12 UTC — phase1481: a design page for the first open and the sign-in page (`/demos/first-open-v1`); nothing in the app is changed

**Objective**: the owner, on a buyer's word: 「一开始的界面是不是搞得这种简单一点？buyer反馈刚刚看到sign in as buyer or as agent 已经看晕了」, and to look at how Redfin, Zillow and Homes.com do sign-in. He asked for a judgement and a plan, then 「好给我demo」.
**Actions**: `apps/web/public/demos/first-open-v1/index.html`, one static page, no files beside it. Three places, each as it is now beside what is proposed, picked by letter: (1) the first open: `/welcome`'s two cards gone, the feed's own first card ("What brings you here?") is what a new phone opens on, with the agent's way in as a small line under the answers (A, advised) or a fourth answer (B); (2) the sign-in page at the first heart: a phone that never signed in opens on "Create account", titled with the place being saved, Apple and Google say "Continue with", a line for agents at the foot (C, advised), or the same with Apple and Google above the form (D); (3) the You tab signed out: a line for agents under the green button (E).
**Decisions**: the page names the two words of his it would take back: 2026-12-10 「第一次下载的user 必须选择agent或者buyer 不能skip」 (A and B both; 「如果是agent 必须要注册 不能skip」 stands) and 2026-11-14 「Sign in with Google 放到登录框下面」 (D only). The question card is drawn from `/demos/question-cards-v7`, the look he passed. No "free" in the new lines (his word on `/demos/role-choice-v4`).
**What was read first**: `mobile_events`, read only. Of 40 phones first seen since 2026-12-11 (ours among them), 25 answered "agent or buyer?": 23 buyer, 2 agent; one tapped agent first and came back to buyer. Too few for a rate of loss; the split is the finding. Zillow, Redfin and Homes.com open on the search with no question of who you are; an agent comes in by a small line on the sign-up page or a separate app (public help pages and guides, not walked on a phone today).
**Issues**: every workspace of the pool was claimed, so this was made in the session's own worktree. That worktree has no `node_modules`, so `pnpm check` was not run: the change is one static file under `public/` and this entry, and the one check that reads either (`devlog-order.test.ts`) was read against the heading above. The neighbouring film whose still the question-card demo used as the next card answers 404 now; the next card is drawn as a plain dark edge.
**Learnings**: `updates.fallbackToCacheTimeout` is 0, so a new phone's first open runs the store build's own code and an OTA arrives at the second cold start. A change to the first screen reaches new phones only with a store build.
**Next steps**: his letters. Then one phase for the app: `lib/agent/role-ask.ts` (`none` no longer owes `/welcome`), the three ways in for an agent, `app/auth.tsx`'s opening mode, the new lines' rows in `packages/shared/src/lang-words/`, tests; and it rides the next store build.

## 2026-12-30 03:53 UTC — phase1480: a city without a rent figure can be made (Senoia); the 21 cities of the KW North Atlanta list are begun

**Objective**: the owner's goal is every community and city of the list Vivian sent (KW North Atlanta's sales, July to December). His order today: 「先做城市 再做社区」. It takes back "no new city films" (2026-12-29) for this list's 21 cities.
**Actions**: `lib/cities/census.ts` (`medianRent` may be null), `lib/cities/auto-profile.ts` (no rent, no rent row), two tests. The cities run by a one-shot launchd job a stage (`com.percho.kw-cities-*`; scripts, logs and `results.jsonl` in `~/.config/percho/session-notes/kw-north-atlanta-list-2026-12-29/cities/`): first `resolve,profile,facts` for all 21, then Dunwoody alone to its board, read by me, then the others.
**Issues**: Senoia stopped at `profile`: "The Census Bureau lists no incorporated place named Senoia". It does list it. The bureau prints no median rent for a place with so few homes rented (98% are lived in by their owners), and one figure missing threw every figure away.
**Decisions**: only the rent may be missing. It is one line of the page and no comparison is drawn from it; a city without a population, an income or a home value still stops.
**Learnings**: `tour:batch --city` researches a city again even when it has a research: only a community's is carried over. A city researched before is taken further with `pnpm tour <slug> --city --run <run> --steps resolve,…`. The message `no_census` also covers "found, but a figure is missing".
**Next steps**: the other cities to their boards; then the communities, eight boards at once to begin with, once the owner has looked at Gemini's balance and the database's size.

## 2026-12-30 02:16 UTC — phase1479: 89 GB of files no film needs deleted from storage, and every night from now on; "Community facts" on the Mac mini page is "Home prices and sizes"

**Owner**: 「存储为啥这么多 能清理吗？」; told what could go, about 100 GB of share videos and shots, 「好 别删除错了」. And of the Mac's job: 「community facts是一次性的 上线一个跑一个 为啥要定时跑？」.

**Found**: 384 GB, 241 of them written in seven days, most of it by the 590 films told again: photos 142 (enhanced 85, originals 57), shots 108, share videos 99, film sections 22.5, voices, music and covers about 12. Nothing had ever deleted a share video or a shot.

**Actions**:
- `scripts/admin/prune-stored-files.ts`, its rules in `lib/cleanup/stored-files.ts` and `lib/poi/clip-files.ts` (tested). A share video goes when its film is gone: not on Stream, and named by no row. A shot goes when no film asks for its length and move (the newest cut on show and off air, every Spotlight's, any of the last three days, cuts still to be made, runs not yet cut), no clip row holds it and it is three days old; never an agent's footage, never a paid clip. The shots' lines are taken out first, a minute passes, everything is asked again, then the files go.
- It stops if Stream's list does not hold the films on show.
- `keep-clip-files.ts --prune` is gone: this is the same chore, and it now covers runs not yet cut and a film that is picking a kept file up.
- Nightly at 04:51 by `com.percho.prune-files`, half an hour after the films themselves.
- The Mac mini page calls `community-facts` "Home prices and sizes": it is the weekly count from FMLS sales, not the Facts researched once for a community. It stays weekly.

**Decisions**: shots named before files were kept (2026-12-25) were left alone until now, "not known what else reads it". Looked for: no path column but `photo_clips` and `photo_clip_files`, no stored shot list, board or served page names one. They go by the same rule; most of the 26.5 GB was theirs.

**Result**: 1,671 share videos (62.4 GB) and 8,216 shots (26.5 GB) deleted; 297 GB left. Five of each first. Before and after, what each of the 928 films that count would play for each of its 22,010 shots is the same to the letter; no line, clip row or share row names a file that is not there; 150 of the films asked of Cloudflare one by one were all gone; 200 clips in use and 150 share videos opened. Each file is named in `~/Library/Logs/percho-prune-files.log`; the rows are in `~/Library/Logs/percho-prune-files-2026-12-30-rows.json`.

**Remaining**: still past the 100 GB of the plan (about $4.20 a month), so the spend cap stays off. Not touched, his to decide: the enhanced copies of refused photos (18.5 GB) and old film sections (up to 14 GB). 112 share videos (4 GB) stay because an old row still names their film. A film older than its newest cut can still be restored from its shot list, but its shots may have to be rendered again.

## 2026-12-30 01:17 UTC — phase1478: the communities to sales rank 500 are done — 493 have a film

**Objective**: every community to sales rank 500 filmed (owner: 「一口气跑完前500」).
**Result**: 493 of 500 on show; 752 communities on show in all, 27.2 % of yearly FMLS sold volume (633 and 24.4 % before). Every board was judged by the owner; none waits.
**Not made (7)**: no usable photo of the community itself — Chatham (#185), Ashley Falls (#355), Preserve at Mountain Creek (#356), Sweetbay Farm (#149), Glenwood Estates (#332). Only an agent's Spotlight, which the board loop passes over — Laurel Springs (#33), St Ives (#61).
**Issues**: the disk had no room at 13:10 and stopped the board loop while it opened boards; three were opened by hand. Gemini's credit ran out (402) about 19:18 and failed six; run again, all made. The database stopped 23:13–23:33 (phase1476): nine planned films had no board and were opened by hand, Northcliff was run again, renders cut short were taken up by the workers' own 30-minute rule.
**Mistake**: Fieldstone Preserve's second board had been passed at 23:48 when I opened a third over it, which closed the passed one. Put back within minutes, before its render began. `openBoard` closes whatever stands: read the newest board first.
**Marks**: pictures of another place or a private home were marked by Claude on the owner's word and noted so on the board.
**State after phase1476**: no failed minute check from the fix to 00:11 UTC; memory available 569 MB of 1.9 GB at 01:16 with nothing rendering, 404 MB still in swap.
**Next steps**: Supabase Small → Medium and the Mac's waiting update are the owner's. The board loop is idle (`--through-rank 500`).

## 2026-12-29 23:56 UTC — phase1477: the homes for sale update again — the job asked for 667 communities in one request; the weekly count of home facts was called late

**Owner**: pasted the Mac mini page's problems: Community facts "has not run for 59.0h", FMLS refresh "the last run failed", homes for sale 15 hours old, the Seedance worker on older code, CPU 100%, file storage 376 GB.

**Found**:
- **FMLS refresh, a real fault**: the 07:17 and 13:17 runs both ended at "communities read failed: Bad Request". `filmedCommunities()` sent every filmed community's id in one `.in()`; the database refuses that between 600 and 700 ids (phase1284), and there are 667 today. Every run from now on would have failed. No home was withdrawn or changed by the two: the read comes before any write.
- **Community facts, a false alarm**: it is a weekly job (Sunday 04:47, its plist's own words) and ran on Sunday, exit 0. `describeSchedule` did not read `Weekday`, took it for a daily one and called it late from the third day; the page's note said "once a day" too.
- **Seedance worker**: idle, no job in hand; its folder's one change since it started is phase1024's clean-up.

**Actions**: `refresh-fmls-listings.ts` reads the communities by `readByIds`, 100 a request; `describeSchedule` takes a weekday ("Sun 04:47", a week apart); the note says once a week. The reporter runs each report in a program of its own, so it is not started again.

**Checks**: a dry run went past the failing read and listed all 668 communities (stopped there, to spare the feed's hourly allowance); typecheck, lint, unreachable 0; `pnpm test` web 3,452 / mobile 1,674.

**Remaining**: the other reads that send every filmed community's id were looked through. `fetchPoiCounts` and `fillSegmentBuckets` still do, left so on purpose in phase1284 (decoration, and empty past the limit). `reassemble-community-tours.ts` does too and will stop with an error: a script run by hand, mend it when it is next wanted.

## 2026-12-29 23:49 UTC — phase1476: one community's page no longer reads every community; what stopped the database at 23:13

**Objective**: find why production's database stopped answering 23:13:40–23:33 UTC on 2026-12-29 (owner: 「你先查查到底哪里出了问题」) and take the cause away.
**Found**: the minute check read 111 ms at 23:12:00 and nothing at 23:13:00; every write stopped within the same two seconds (23:13:38–40). The load by files a minute was ordinary (248 busier minutes that day). What was not: `community:profile <slug>`, run by the `explore` step as each film finishes, read all 23,495 active communities whole, stored pages included — 23–24 reads of 0.5 s, some 200 MB of pages touched each. phase1474 had taken films at once from five to eight on the Mac at 23:07:20; the first round finished together, six pages were built 23:12:37–23:13:39, the last write one second before the stop. The owner's dashboard shows memory at 83 % on Small (2 GB). After the restart the same read was over half of all the database's working time, and memory went from 52 % to 81 % with 280–544 MB of swap in the minutes the renders came back.
**Proven and not**: the timing and the cost are measured. That memory ran out at 23:13:40 is inferred: the restart cleared the database's own statistics and its log cannot be read from here.
**Actions**: `scripts/admin/upsert-community-profile.ts` reads whole rows only for the communities it builds; of everyone it takes the three columns the ranks use, from the 8,393 that have words or a size. `--all` reads as before.
**Verified**: ten communities built dry by the old and the new code: every page the same to the letter. What is read of `communities` for one page: about 129 MB → 1.3 MB; the ten pages in 13.4 s → 4.4 s. (A first comparison was empty: zsh passed the names as one word and the script stopped before building any.)
**Learnings**: a step's whole-table read is paid once a film, and films finish together: raising how many run at once multiplies it.
**Next steps**: Supabase Small → Medium is the owner's click (it restarts the database). `community_home_facts` and `community_page_data` are still read whole for each page; cheap beside this one.

## 2026-12-29 22:48 UTC — phase1474: batches made faster — 24 boards at once, photos judged before they are enlarged, eight films at a time, one CoreML model kept; on a branch, for the owner's look

**Objective**: his goal is the whole of KW North Atlanta's list (603 names). His word on the plan: 「按照你的新方案把这四处先改了，改好之后让我 review 完了开始做调研」. Not merged, no worker started again: he looks first.

**Actions**:
- **Boards, 24 at once** (`run-community-batch.ts`; six before, `--api-parallel` still sets another number; a city's stay two). Past the first six, one more every 20 s. A board opens on /review as its plan lands, not when the last of the batch has.
- **Judged first, enlarged after** (`store-photo.ts`): the photos of a community's site, a school's, a city's, Commons and FMLS are stored without a place in the enhance queue; `tag` queues what its filter keeps, as it has for Google's since phase524. Every order of steps that stores photos has `tag` after it (community, city, area).
- **Films, eight at a time** (`BOARD_PARALLEL` in `mac-report.ts`, five before; the page's own copy of the number with it).
- **One CoreML model kept** (`enhance.py`, `~/.cache/percho-coreml`, 128 MB): the first process compiles it under a lock, the others open it; a copy that will not open costs no photo, the net is compiled for that run as before.
- What 24 at once needed: the run waits for its photos as long as they keep coming and an hour past the last (`settleEnhancements`; 20 minutes in all before); a photo a dead worker held goes back in the queue after half an hour (`reclaim_stale_jobs`; the claim now writes the clock it reads); a photo Google refuses for the minute is asked for again, 75 s in all (`fetchPhotoBinary`).

**Found**:
- Since 2026-12-24, 24,944 photos of those sources were enlarged and 10,621 of them (43%) were refused; of every photo enlarged, 32%.
- 82 of the board loop's 357 runs stopped waiting at 20 minutes with photos still in the queue (1 to 36 of them), and `plan` drops what was not enlarged. Renders go before enhancement, so a busy hour of films was enough.
- The disk was full at 13:17 UTC today: photos failed with "Saving the CoreML model failed" and "No space left on device". Each photo wrote a 64 MB model and its compiled copy.
- 15 photos have been in `processing` since 13:14–13:26 today, or longer: held by workers that were started again. Their claim wrote no clock, so they are to be queued by hand once this is merged.
- The free road router, which answers one caller at a time, turned no run away today (110 runs, six at once): its retries are enough.

**Checks**: one photo through the old and the new `enhance.py`: the same bytes; 7.8 s → 6.1 s alone. Six at once on an empty cache: the same bytes, no model in the temp folder. Twelve photos, six at once: 1,630 → 2,063 an hour with the GPU free, no difference (679, 642) while films were being cut. typecheck, lint, unreachable 0; `pnpm test` web 3,451 / mobile 1,674 (the ranking's timing test failed beside the other suites and passed alone); `pnpm test:py` 303.

**Decisions**: 24 is what the enlarging of photos keeps up with (~2,100 an hour, ~37 a community once the refused are left out: ~57 communities), at ~27 minutes a board. Cities stay at two by default; a batch of them can be given a number.

**Remaining**: nothing here has run on a real batch. Twelve films at a time against eight is to be measured when there are passed boards. A film's clips and the photos share the GPU: while films are cut, photos wait.

**Next steps**: his look; then merge, pull into the reference worktree, start the render workers and `mac-report` again by their drain, queue the 15 photos, and begin the research.

## 2026-12-29 22:12 UTC — phase1473: OTA — metro areas' names on the Search map; 1.3.0 (44) and 1.2.0 (36), narrow

**Owner**: told the map's metro areas were not in the phones' update (phase1472), 「做这个」.

**Sent**: the part of phase1468 the bases were sent without, now that they hold the area's card and page — three files on phase1472's tags: `search.tsx` (while the map shows counts, each area on show is a name under the count nearest its middle, with its card on the rail: "Metro area · GA", its four figures), `MapRail.tsx` (the rail's kind word "Metro area"), `list-cards.ts` (a list reads `pool.areas` too). The code is main's, put on the bases by hand. 44 → `baa2ade4-25dc-4b76-bfaa-2745e6441bca`, 36 → `cf4fae24-fd48-42df-92f5-676f8a8f92d7`.

**Next bases: 44 `ota/baa2ade4-25dc-4b76-bfaa-2745e6441bca`, 36 `ota/cf4fae24-fd48-42df-92f5-676f8a8f92d7`.** An OTA on an older tag takes this off phones. Script and patch: `~/.config/percho/session-notes/area-card-2026-12-28/ota2/`.

**Checks**: rehearsed on both first. Before each: the patch seen applied, the area's card and page and every earlier update not lost, no drawer, the fingerprint, tsc, tests (1615, 1608), the newest update live being its base, the bundle holding production's server only; after, what production lists for each runtime is the update sent; each tag differs from its base by the three files. 44's code was driven in a simulator against production before publishing: the Search map shows GREATER ATLANTA with its card on the rail, and the card opens the area's film card (Back, Explore, Share). 36's was not. **Not seen on his phone.**

## 2026-12-29 21:57 UTC — phase1472: Greater Atlanta and Greater Seattle on show, and on phones — OTA to 1.3.0 (44) and 1.2.0 (36), narrow

**Owner**: on `/demos/area-page-v3` 「可以 线上线」 (先上线), then 「ota」.

**On show**: `pnpm film:review live greater-atlanta-ga --area --assembly 3d23973b-e777-4fee-9dad-2c222b09f7b2` → "on show — 3d23973b"; `… greater-seattle-wa --area --assembly 5b57b3d3-c8e0-4ebf-a851-1fe679f109f1` → "on show — 5b57b3d3". Each by its cut's id: Seattle's is the cut of the board he passed (v9); Atlanta's the cut made after his pass without its last photograph. Both rows `active`. Checked on production: the feed's first page carries `pool.areas` with both ($403K · 32 min · 47 · 116; $725K · 30 min · 4 · 156); `/api/mobile/area/<slug>` answers with figures, eight groups of Facts, five parts, photos, links and the three details; `/watch/area/<slug>` is 200.

**Why narrow, not from main**: the phones' code is the line of `ota/<group>` tags the other thread has laid patch on patch (phase1471.1 the newest); main still holds app work that is not on phones and some that is on hold (the crime line, Android's). So the area's card and page went as one patch on the newest update of each runtime — the three area commits' app files (`4eb992b69`, `c981149ad`, `cd2eab00f`; phase1467's app half is the drawer's, which the bases never had) applied three-way on `ota/132885be…`, 47 files. What the bases differ in was mended on them: the Explore tap and a shared link keep the bases' own code with an area's branch beside it; `askPlaceCard` answers nothing for an area; the area screen without Android's status backing, which the bases do not have; the shared contract as main has it. The 1.2.0 base differs from the 1.3.0 one in nine files the patch does not touch: one patch fits both.

**Sent**: 44 → `dbb7edad-80f9-42a5-8cee-44ed42b9dbcc`, 36 → `798957f3-177d-4e4e-a452-eab5cac83625`.

**Next bases: 44 `ota/dbb7edad-80f9-42a5-8cee-44ed42b9dbcc`, 36 `ota/798957f3-177d-4e4e-a452-eab5cac83625`.** An OTA on an older tag takes the metro areas off phones. Script and patch: `~/.config/percho/session-notes/area-card-2026-12-28/ota/` (`run.sh`, `patch44.diff`), made from `/tmp/percho-scratch/ota1471/run.sh` with every one of its "not lost" checks kept.

**Checks**: rehearsed on both first (`DRY=1`). Before each: the patch seen applied, nothing of the earlier updates lost, no drawer, the fingerprint (`41f0fa0a…`, `18e8bc6a…`), tsc, tests (1615, 1608), the newest update live being its base, the bundle holding production's server and no local one; after, what production lists for each runtime is the update sent; each tag differs from its base by the 47 app files and nothing else. 44's code was driven in a simulator against production before publishing: the area's card (its share button), its page top to bottom, the Cost sheet, "Browse cities" (Atlanta's card). 36's was not. **Not seen on his phone.**

**Not in it**: metro areas on the Search map (phase1468 left them out of the bases; still out); the 37 / 34 / 33 runtimes (the other thread's last three updates went to the two newest alone, as he asked; they read no `pool.areas` and show no area).

**Issue, mine**: a background retry I had left running (the log-only merge of the on-show entry, waiting on `rank.test.ts`'s timing) kept trying to switch branches in this same checkout while the OTA was prepared; its checkouts were refused and it changed nothing, but it should not have been alive — stopped, and this entry carries what it was to log.

## 2026-12-29 21:48 UTC — phase1471.1: OTA — the first look at a place is its card; 1.3.0 (44) and 1.2.0 (36)

**Owner**: 「ota」, asked for phases 1469 and 1471 on the two newest versions.

**Sent**: both phases as one patch, 27 files: 44 → `132885be-5037-41a6-bc44-fadd15eff14a`, 36 → `de9650a1-0a67-4ac7-ad35-bf14e9ee8238`.

**Next bases: 44 `ota/132885be-5037-41a6-bc44-fadd15eff14a`, 36 `ota/de9650a1-0a67-4ac7-ad35-bf14e9ee8238`.** They hold phase1468's too: a city's card on the Search map now opens its film's card.

**Left out of the patch**, with no code for it on those builds: a metro area's card and page (`lib/feed/metro-area.ts`, `components/area/`).

**Issue**: phase1468's OTA went out while this one was being rehearsed. The check that the newest update live is the base caught it before anything was published; the patch was moved onto phase1468's tags and rehearsed again.

**Checks**: before each, the fingerprint, tsc, tests (1568, 1561), the newest update live being its base, the bundle's server; after, what production serves each runtime is the update sent. 44's code was driven in a simulator: the feed's Bothell card beside Search's, its Explore page, the Around map, "You may also like" and back (before the move), and Suwanee's name on the Search map to its card and back (after it). 36's was not. **Not seen on his phone.**

## 2026-12-29 21:42 UTC — phase1468.2: OTA — the Search map's city names and marks; 1.3.0 (44) and 1.2.0 (36)

**Owner**: 「ota」, asked after the offset of the marks was put to him.

**Sent**: phase1468 and phase1468.1 in one, five files, on phase1466.1's tags: 44 → `8f817a67-3c19-4fa4-b181-8b9c8e447bec`, 36 → `5931ed1b-c234-4de7-a2e4-ac42611c6ab9`.

**Next bases: 44 `ota/8f817a67-3c19-4fa4-b181-8b9c8e447bec`, 36 `ota/5931ed1b-c234-4de7-a2e4-ac42611c6ab9`.** An OTA on an older tag takes this off phones.

**Not in it**: metro areas on the map (those builds have no page for one; main has it), phase1469 (on them a city's card opens the city's page, not its film's card).

**Checks**: before each, the fingerprint, tsc, tests (1554, 1547), the newest update live being its base; the bundle has production's server and no local one; after, what production serves each runtime is the update sent. 44's code was driven in a simulator (phase1468.1), 36's was not.

**Learnings**: Metro's cache in the shared `$TMPDIR` can carry a local build's `EXPO_PUBLIC_API_BASE` into another build: give an OTA a `TMPDIR` of its own and look for `localhost:31` in the bundle. In a script with `pipefail`, `strings … | grep -q` fails when it finds: count instead.

## 2026-12-29 20:40 UTC — phase1464.7: Edmonds's, Shoreline's, Woodinville's and Renton's boards on /review; all six cities are waiting for the owner

**Objective**: the last four of the six cities of phase1464, each to a board.

**Actions**: photographs, tags, script and plan for the four; the lines and pictures then set by hand and planned again. Boards: Edmonds (29 pictures, 114.5 s), Shoreline (27, 116.5 s), Woodinville (27, 107.5 s), Renton (27, 115 s); with Lynnwood (27, 107 s) and Mercer Island (24, 103.5 s), six in review. Every picture on them opens. No code changed.

**Decisions**:
- Renton's jobs line is told over the Boeing factory by the water; its airport line (flights may pass at night) is the drawback the film names.
- Renton's line on McKnight Middle School keeps the school's only usable photograph, where a tree stands in front of the building. The owner may refuse it; there is no other to put in its place.

**Issues**: resolve again took homes for the old for landmarks: Edmonds Landing (Edmonds) and Cristwood Park (Shoreline), taken out by hand. In Shoreline one photograph carried a stock agency's mark and one looked like a render; neither is used.

**Learnings**: to their boards the six cost about $17: $16.43 in the ledgers from 18:05 UTC (Google Maps $14.63, Gemini $1.80), and the first searches of Mercer Island and Lynnwood before it, reckoned at $0.35 each. The voice and the page's places come after a pass, about $1 a city on the first six.

**Next steps**: after each pass, refresh `city_geo_units` and read the card and the page. With the owner, still unanswered: the six communities the board loop lost to the empty credit, the loop's outage rule, and starting the loop again.

## 2026-12-29 19:38 UTC — phase1468.1: a community's mark on the Search map stands on its place, and a tap is read from the finger

**Objective**: phase1468's OTA. Its rehearsal, on 44's code against production, had a tap on Brookhaven's name bring up a community beside it, and a tap on one photograph its neighbour.

**What it was** (read off the view tree with lldb, and off `tapLog` in a simulator):
- **Every community's photograph was drawn 41 pt right of its place and 5 below.** Fabric drops a view that draws nothing, and Apple Maps sizes a mark by the first view left: 100 marks of 100 had a 26×26 frame, the dot's, with the dot at (41, 5) of its 108 pt column. A tap on a photograph was measured from the true point, so among Atlanta's it went to a neighbour. This is the "46 pt" of 2026-11-28, read once on the owner's phone as "right 38, below 6" and covered by widening the reach from 36 pt to 64 (phase418).
- Where two marks' frames overlap, MapKit gives the tap to either, and reports that mark's own point as the tap's.
- `wire: gesture tap` never fired, as on his phone. A press's `position` is (0, 0) on Apple Maps.

**Actions** (`apps/mobile`):
- `CommunityMark`: its box is not collapsable, and on iPhone is the 36 pt pad alone, its middle on the place, the name hung below. Android keeps the column its anchor is reckoned from. Send picks' map draws the same mark, so it changes too.
- `search.tsx`: where the finger came down is kept (`onTouchStart` round the map), and a press on a mark is resolved from there (`claimPress`), on iPhone only.

**Verified**: in a simulator with 44's code and production's server: eight taps in Atlanta's thickest part all brought up what was tapped, 0–1 pt from its point (41 before); both ends and the lower edge of Brookhaven's label; Suwanee's label, card and page; names under the marks at street zoom. The same eight on main's code, where Suwanee's card opens its film's card (phase1469). Typecheck, lint, unreachable, mobile tests (1674). **Not seen on Android, on Send picks' map or on his phone.**

**Sent since** (phase1468.2): it went to 1.3.0 (44) and 1.2.0 (36), on phase1466.1's tags, without metro areas: those builds have no page for one.

**Left as it was**: the reach of a tap (64 pt), which no longer has an offset to cover. The pin for a place out of a film ("Map" on a card's label) has the same fault: drawn some 76 pt right of its place.

## 2026-12-29 19:30 UTC — phase1464: Lynnwood's and Mercer Island's boards on /review; a home for the old is no development; "$2,000,001" is the Census's way of writing "or more"

**Objective**: owner 2026-12-29: 「再做几个seattle周边的城市 mercer island lynwood 等」. Those two, and by his 「可以」 (about $18 for the four, quoted on the measured cost of the first six: $4.56 a city) Edmonds, Shoreline, Woodinville and Renton.

**Actions**: school, county and market links for the six (phase1464.1, already on main); their census populations. Research, resolve, profile and facts run for all six. Boards: Lynnwood (27 pictures, 107 s), Mercer Island (24 pictures, 104 s). The other four are being made.

**Issues**:
- The `listings` step's homes for a city outside Georgia: all four of Mercer Island's answers and two of Lynnwood's were retirement communities.
- Mercer Island's median home value came as 2,000,001. In the Census tables a median in the open top bracket is its floor plus one dollar, so the page and a card would have printed a price nobody measured.
- Gemini's prepaid credit ran out at 19:16 UTC (402) and was topped up by the owner by 19:24. Edmonds's photos stopped half read; five passed community films failed at the voice and were asked for again (`retryBoard`); the board loop spent the one try of six communities.

**Resolution**:
- `developmentName` refuses what the map files under `health`, or whose name says living, senior, retirement or memory care (phase1464.3). It does not know every one: "Edmonds Landing" and "Village Life" say nothing of it by name or type, and were taken out by hand.
- `medianUsd` prints the three top codes (income 250,001, home value 2,000,001, rent 3,501) as "$2,000,000+"; the card says "$2M+" (phase1464.5). Mercer Island's stored figure was corrected by hand; no city on show held one.

**Learnings**: resolve took the sculpture "Cedar Dreams" for "Cedar Creek Memory Care Community"; a landmark that is a work of art wants its name read back. The board loop's outage rule (`outageOf`) did not know this 402: what is kept of a failure is cut at 256 characters, and those held only "[elsewhere] … not read: 402".

**Next steps**: Edmonds, Shoreline, Woodinville and Renton to their boards; after each pass, `city_geo_units` refreshed so its card is in the feed. With the owner: the six communities the loop lost, and the rule itself.

## 2026-12-29 19:16 UTC — phase1471: the first look at a place is always its card; a card from a list is the feed's own, with a back button

**Objective**: the owner on phase1469's list of what still opened Explore: 「原则是 如果没看过这个地方 第一眼永远应该是feed」; and on the picture of Search → Bothell: 「点击后应该和真实的feed和卡上面的数字文字卡一摸一样 除了左上角的返回键」.

**The card** (`lib/feed/place-block.ts`): a city or a metro area in a list's deck is named over its card as on the feed — "City", its name, its county and state, its figures — with the back button before the tag, and its film shows subtitles where it wrote "CITY / Bothell". A community's was so already. The "1 place · From your search" title is gone; past the last card there is only the way back.

**The ways in** (`apps/mobile`): every screen that names a place now calls `openPlace` (`lib/place/open-card.ts`). New to it: a Community Picks page's "Explore this neighborhood", a place in a message, an address looked up (its filmed places as one deck), an agent's new-homes list, "Living in …" and "About …" on a home, a community on the Around map (that place's neighbours as one deck), a city in a metro area's sheet. The page is pushed only from the card: its Explore button and its figures. What the bar lights is now said by the screen (`ListTab`), not by a table of five lists.

**Decisions**: always the card, not "the card unless seen": the same button would otherwise go to two places, and the page is one tap from the card. A place with no film has no card and still opens its page.

**Seen** in the simulator, production data: the feed's Bothell card and Search's side by side; the end of a list and back; an address (Old Town Suwanee between the two others); Around Suwanee → Town Center Park → Old Town → back to the open sheet; a home → its community → back. **Not seen**: a Picks page (opening one marks it opened for its agent), a message and an agent's list (they need an account), a metro area's cities (none is on show). They call the same function.

**Checks**: typecheck, lint, unreachable, mobile 1659, web 3445.

**Next**: on his 「ota」, phase1469 and this one together, narrow, on 44 `ota/b7a8de1a-5774-42de-b3e5-d2b7617df111` and 36 `ota/05d30356-176e-4a96-ab75-023349951249`.

## 2026-12-29 19:09 UTC — phase1470: a metro area's page at a city's parity — four tiles that open their figures, no Facts twice, photos, Map, Share, cities to browse, Tools, reviews, "wrong on this page"

**Objective**: the phone's half of phase1467. The owner's four rulings on `/demos/area-page-v2`: no tile for its own sake; Facts are not repeated; everything a city's page has; every place opens its own page.

**Done before it**: migration `20261229190000` pushed ("Applying migration 20261229190000_area_reviews_and_feedback.sql… Finished supabase db push."); `pnpm area:figures` for both areas, so `page_data.card` holds the by-county and by-month detail (Greater Atlanta: 19 counties with a price, 19 with a commute; Greater Seattle: 3 and 3).

**Actions** (`apps/mobile`, an agent's work read and run):
- Tiles (`areaTiles`): Where to live · Cost · Commute · Weather — no Schools, no Life, no "N facts" face. A sheet holds what the Facts do not: the parts and their cities; the median price by county; the commute by county; the twelve months (high, low, wet days). No Facts in any sheet: the one `FactsBlock` and its "All" are where they are.
- The hero as a city's: Photos · Video with the viewer, Map (the Search map at the area's centre, at the span the map opens on — `focusKind: "area"`), Share. Below the tiles: Tools from `links`, `ReviewsSection` (a review is a `community_reviews` row with `metro_area_id`; no upload button — `/api/mobile/contributions` does not take an area), `CreditsFoot`, `WrongOnPage` (`areaId`, screen `area`).
- Sharing: `ShareTarget` kind `area` → `https://www.percho.co/watch/area/<slug>`, both ways; the feed card's share button shows for an area.
- The band's pill, "Browse cities ›": a deck of the area's cities that have a film, in its parts' order (`AreaFocus`, `areaCities`, `focusDeck`), cut from the whole pool as a list is.
- Rows for every new word, the Tools' link names among them.

**Issues**: applying this over main met phase1469 (another thread: a list's deck moved to `placeList`) in `feed.tsx`, `place-deck.ts` and its test — resolved keeping both: a list is dealt by `placeList`, a place or an area by `focusDeck`, and `placeDeck`'s kind is a place's or an area's. My rename of the agent's guessed phase number also rewrote that thread's own "phase1468" comments in `search.tsx`; put back from main, line by line.

**Seen** in the simulator against the local server, BEFORE that merge with phase1469: the card with its share button, the page top to bottom, the three figure sheets, "Browse cities" (Atlanta's card first), and a city card's Explore opening `/city/atlanta-ga`. After it: the mobile suite (1,673), the typecheck, and the two decks opened again on the merged code — an area's "Browse cities" (Atlanta, then Decatur) and, from Decatur's page, "Browse communities" (Medlock Park, Tuxworth Springs).

**Met on the way to main, twice**: after phase1469, phase1471 (the same other thread: the first look at a place is its card) landed in `place.tsx`, `place-deck.ts` and `AreaBody.tsx` while this was being checked. Kept both again; by its rule a city tapped in "Where to live" opens its CARD (`openPlace`), not its page, and this entry sits under phase1471's in the log because its heading's time is the earlier.

**Not done**: uploads to an area; an area's Facts and parts in other languages; nothing on show, no OTA.

## 2026-12-29 19:01 UTC — phase1466.1: OTA — fuller subtitle lines; 1.3.0 (44) and 1.2.0 (36) only

**Owner**: 「ota」; then, with 44 on its way: 「只做最新两个版本就行了」.

**Sent**: phase1459 and phase1466 together, three files, on phase1458's tags. The loop over five was stopped once 44 was out and tagged. The second is 36, the newest on the App Store before it; 1.2.1 (37) is newer by number but was never released (TestFlight).

**Next bases: 44 `ota/b7a8de1a-5774-42de-b3e5-d2b7617df111`, 36 `ota/05d30356-176e-4a96-ab75-023349951249`.** 37, 34 and 33 stay on phase1458's (`ota/60bef403-a640-4261-89df-36e146a1c49b`, `ota/ac0967e1-9eeb-48aa-a536-176ca4f63040`, `ota/1096f823-0b05-45a2-b7f7-7097b0ce9d34`): rehearsed, not sent. They keep the subtitles of phase1451.2.

**Checks**: before each, the fingerprint, tsc, tests (1550, 1543), the newest update live being its base. Bothell looked at in a 428 pt simulator with 44's bundle.

**Not in it**: the drawer (phase1326), the crime line (phase1398), both on hold.

## 2026-12-29 18:57 UTC — phase1468: on the Search map a city's name and a metro area's open; the green counts are smaller

**Objective**: the owner: 「搜索tab的地图视角 点放大后击不了城市或者都会区 而且感觉那个绿色的点带你有点大」.

**What it was**: a filmed city was one of the green dots; a tap flew in to it, and there was only its name, a label that took no tap by the rule of 2026-09-13 ("geography, not controls" — written when no city had a film). A metro area was nowhere on the map.

**Actions** (`apps/mobile`, and one field set on the server):
- A filmed city's name is a small label of its own (white, green edge — `PlaceNameMark`), from the city band in, at street zoom too. A tap brings its card up on the rail, after the communities' ("City", its figures); the card opens the city: on its film, in a deck of the rail's places, by phase1469's rule (on a phone without phase1469, its page). It works as a community's mark does (phase503).
- A metro area's name (`pool.areas`, so only one on show) is the same label while the map shows counts, under the count nearest its middle; its card says "Metro area" and opens `/area/<slug>`.
- A city with no film keeps its grey name and takes no tap; it gives way where it would run into a label (Berkeley Lake by Peachtree Corners).
- The counts are 22 pt, were 28 — on Search, Send picks and an agent's homes map alike (`CountMark` is one drawing). What a tap reaches is as before (44 pt from the middle).
- `mapPlaces` sends a city's state, county and poster: the pool has none of the cities around Seattle, whose cards would have had no picture. An app from before reads past them.
- In `claimTap` the window after a flight comes first now: the same tap's second wire would otherwise be read on the map it had flown to, and could bring up a city's card.

**Decisions**: bare green type was tried first and could not be read over the communities' photographs. His 2026-09-14 word against white behind names was about the communities', dozens at a time; a city's label is one, and is a button.

**Verified**: in a simulator, against a local server with `AREAS_OFF_SHOW=1`: the country, Greater Atlanta, Greater Seattle, the city band and the street; taps on the end of a label (the city), on the photograph beside it (the community), on a dot (flies in), on a city's card and an area's (their pages). No 46 pt offset seen there. `pnpm check`, but for one timing test (`rank.test.ts`, a page of homes ranked in under 400 ms) that ran over with the Mac at a load of 300 and passes alone. **Not seen on Android or on his phone.**

**Known**: no metro area is on show, so none is on the map yet — his word. The app's half needs an OTA, narrow while the drawer (phase1326) is on hold — his word too.

**Learnings**: the spare iPhone 17e is shared by sessions: another one installed its build on it while I was driving mine, and each stopped the other's test. Make a simulator of your own (`simctl create`), and delete it after. `EXPO_PUBLIC_*` are kept in Metro's cache: a bundle for another server needs its own `TMPDIR`.

## 2026-12-29 18:49 UTC — phase1469: a place found, linked, saved or suggested opens on its card in the feed

**Objective**: owner: 「如果我想看到从卡片上看 通过搜索做不到 总会到explore页面 并且分享后的链接打开也是explore 问题在于explore的视频不是自动播放 并且全屏后还被截断了一部分」. Three changes put to him; 「其他没问题 改吧」, and of Saved and "You may also like", which I had proposed to leave on Explore: 「进feed」.

**Cause**: a city's row in Search always pushed `/city/<slug>`. A shared link looked for its card in the pool the phone read as the app opened; the server answers `done: true` on the first page, so a place put on show since was "not there" at once and its page opened (`mobile_events`: app open 10:35, Bothell on show 10:42, searched 10:48, link 10:49).

**Actions** (`apps/mobile`, no server change):
- `lib/place/open-card.ts` (`openPlace`, `openCards`) and `lib/place/list-cards.ts`: a tap opens `/place` over the cards of the list it was made in, on the one tapped. A card the phone does not hold is asked of the server by name (`askPlaceCard`, 5 s at most); with none there either, the page opens as before.
- Used by Search (city and community rows, map cards), Saved, Recent, "You may also like", the two comparisons, and the empty search's "Watch its tour". A shared link asks the same way before it falls to the page.
- `lib/feed/place-deck.ts`: a list holds its cards under an id of its own, so one list can open over another; the header's second line, the end line and the lit tab follow where it came from (`LIST_WORDS`).
- `hooks/use-buried.ts`: a deck with two or more over it puts its cards away — each holds three film players, and iOS stops at about sixteen.

**Left on the page**: a Community Picks page's "Explore this…", an address looked up, "About X" rows, a home's community block, a place in a message, the Around map's neighbours, a metro area's city rows; and any place with no film.

**Seen** in the simulator, production data: Search → Bothell's card → Explore → back → back; Suwanee and on through what was found; the shared link; Saved; Recent; three suggestions deep and back; Compare. Bothell taken out of the phone's pool in a throwaway build (his case): link and Search both open the card. Walking found one bug the tests had not: Recent names a community by its id, so its deck held only the cities (2 of 6) — `sharedCardInPool` takes either now, with a test.

**Issue, not this change's, open**: a card can go blank and stay blank until the deck is dragged. Reanimated 4.5 hands a style that has stood still for a second back to React and forgets it after two; if the JS thread is held up across that second it only forgets, and the card has no height. Seen twice with this Mac at a load over 100; made certain with a 2.6 s stall 0.9 s after the deck mounts. Not seen on a phone. A resting height and place on the card's own frame did not mend it (more of the card is drawn by animated styles), and was taken out. The lead: `FORCE_REACT_RENDER_FOR_SETTLED_ANIMATIONS` off, for the whole app, a change of its own.

**Risk for the next OTA, any session's**: Metro's cache in `$TMPDIR/metro-cache` is shared by every worktree and keeps the `EXPO_PUBLIC_API_BASE` it was built with. At 10:15 PST a build against `localhost:3111` was in it, and my production build took it and read nothing. The last OTA (10:04) went out before that. Bundle with a `TMPDIR` of its own (or `--clear-cache`) and look for `localhost` in the bundle before publishing.

**Next**: on his 「ota」, narrow from the five tags of phase1458.2.

## 2026-12-29 18:41 UTC — phase1467: the in-card page set aside — every place opens its own page; the server half of an area page at a city's parity

**Objective**: the owner on `/demos/area-page-v2`: tiles 「注意不要为了加方块而加」; Schools and Life 「已经有facts all 不要重复信息」; what a city's page has and an area's lacks 「都做」; and of main's in-card page (the drawer of phase1326, never sent to phones) 「把拉出的那个新版本放到一边 展示统一都是单独页面」.

**The drawer aside** (`apps/mobile`): one switch, `PAGE_IN_CARD = false` (`lib/feed/card-page.ts`). Off, `cardPlace` is null for every card: nothing opens, arms or draws the drawer, the stack is handed none (a swipe up does nothing, as before phase1326), and every way in — the round Explore button (drawn again on a community's and a city's card), the name on the film, the page after it, a tapped figure with `open=<topic>` — is `router.push` to `/community/<slug>`, `/city/<slug>`, `/area/<slug>`. The tutorial's third step is the Explore button again; no step waits for a drawer. The drawer's code is kept and comes back with the switch. Main therefore no longer differs from the phones by a drawer — the reason an OTA could not go from main (phase1326's hold) — though an OTA is still his word.

**An area's page, server half** (the phone's half follows): `AreaDetailDTO` gains, all optional — `detail` (the card's figures opened up, by code: the median listing price of each county, FRED `MEDLISPRI<fips>`; each county's mean commute, Census Reporter; the station's twelve months, NOAA monthly normals — kept with the card in `page_data.card`), `photos` (the film's, for the Photos · Video switch), `center`, `id`, `links` (Tools: the area's own site and the official sites its Facts cite, by a short list of such sites, `area-links.ts`), `reviews`. Migration `20261229190000_area_reviews_and_feedback.sql`: `community_reviews.metro_area_id` and `app_feedback.metro_area_id`, on the precedent of the city's (one table, one place of three; reviews wait for approval as every review does). `POST /api/mobile/feedback` takes `areaId`. `/watch/area/<slug>`, the film's page for a shared link, only for an area on show.

**Made by two agents** (server; the drawer) in this checkout; their reports read, both run together.

**Next steps**: the migration pushed and types made again; `pnpm area:figures` for both areas; then the page itself — four tiles (Where to live, Cost by county, Commute by county, Weather by month), no Facts in a sheet, Tools, reviews, "wrong on this page", photos, Map, Share, the band's pill.

## 2026-12-29 18:32 UTC — phase1466: a subtitle takes one more word where it nearly fits; Bothell

**Objective**: the owner: 「你去看看bothell 的字幕 开头几句感觉还是没有尽量占满」.

**Found**: his phone does not have phase1459: it waited for his word, and the update since (phase1458's) went without it. There Bothell reads "At Bothell Landing, you can bike" (75%) | "across the Sammamish River" (67%) | "or put a kayak in the water" (62%). With phase1459 it still opened on 81%: "car-free" was 1.4% too wide, and "water" went to a line of its own.

**Actions**: `lib/feed/subtitles.ts`: every line may run over by 5% and is drawn at 14.3 pt (`LINE_OVER`), a sentence's last by 8%, at 13.9. `subtitle-lines.ts`: what a short last line costs grows as it gets shorter (0.08 at nothing, 0 at three tenths; it was 0.04 whatever its length), so "Villa Rica" goes down together and not "Rica" alone.

**Measured** (every film on show, English, 307 pt), phase1459 → now: lines that go on 89.7% → 93.9% full; under 85% of the width 22.9% → 8.9%; under 75% 2.4% → 0.6%; a last line under a fifth 678 → 562 of ~21,000. One line in seven or so is drawn smaller than 15.

**Checks**: typecheck, lint, unreachable, mobile 1635, web 3430.

**Next steps**: 「ota」 for this and phase1459 together, on phase1458's tags.

## 2026-12-29 18:18 UTC — phase1465: a metro area's page has the city page's skeleton — one Facts card, tiles with sheets, Sources at the foot

**Objective**: the owner on `/demos/area-card-page-v1`: 「基本没啥问题 但是explore页面需要整体和city community保持一致 你再设计设计」. The card stands; the PAGE was a design of its own (a row of four small figures, a "Sources:" line under them, the parts written out with link chips, eight Facts cards one under another). Layer: page.

**Read first** (an agent's map of `CityBody`, `ExploreBody`, `CommunityBody`): both pages are `TourHero` → `NameBand` → ONE `FactsBlock` → `parts.grid` of half-width `Tile`s each opening a `BottomSheet` → Tools → reviews → `CreditsFoot` → `WrongOnPage`. The area's shared only the hero, the band and the Facts component.

**Actions** (`apps/mobile`): `components/area/AreaBody.tsx` written again from those parts — one `FactsBlock` of every group's facts; tiles Where to live ("5 parts"), Cost (the median price), Commute, Weather ("47 days" · "at 90°F · 116 wet days a year"), Schools and Life (a count of facts, the first one's line); each tile's sheet in `ExploreSheets`' own styles (`sheetParts`, now exported): the parts with their cities as rows — a city with a page is a "›" row to it — or the figure with its source, then that topic's Facts by `FactsLists` (the Good to know / Trade-off lists, taken out of `FactsSheet` where they were written twice); `CreditsFoot` at the foot. The tiles are one pure function, `areaTiles` (`lib/area/page.ts`, tests). `?open=<tile>` as a city's. Five new strings with their rows. The wire is unchanged.

**Seen** in the simulator against the local server: the page, three sheets, and Alpharetta's page beside it (`/demos/area-page-v2`).

**Still unlike a city's page, and why**: no Tools, reviews or "wrong on this page" (no data or endpoint for an area); no Photos · Video switch, Map or Share on the film; no pill in the band. And on main a city's Explore opens its page INSIDE the card (`CardPage`, the drawer on hold) where an area's opens `/area/<slug>` — the drawer has no area branch.

**Issue, mine**: the first simulator build read production, not the local server — Metro's cache kept an older `EXPO_PUBLIC_API_BASE`; `--reset-cache` when that variable changes.

## 2026-12-29 18:04 UTC — phase1458.2: on phones — a city film at the whole screen keeps its figures; a school's rank names its publisher

**Objective**: owner 2026-12-29: 「ota」, for phase1458 (figures cut at the whole screen); the line on a city's schools of phase1454 goes with it, as he was told at 11:10 UTC.

**Actions**: narrow, from the newest tags, not from main: eight files, +157 −8 (`TourHero.tsx`, `app/city/[slug].tsx`, `CityCharts.tsx`, `figure-frame.ts` and its test, the shared package's export, two word lists). Published to production on all five runtimes.

| build | runtime | update |
|---|---|---|
| 44 | `41f0fa0a` | `553dd7d8-d8ef-49b9-91d9-18b3f3ee9107` |
| 36 | `18e8bc6a` | `d09feb81-9a5b-49b2-9de4-22bbb69d47d6` |
| 37 | `2b4f0ccc` | `60bef403-a640-4261-89df-36e146a1c49b` |
| 34 | `5e73a027` | `ac0967e1-9eeb-48aa-a536-176ca4f63040` |
| 33 | `8aeb975e` | `1096f823-0b05-45a2-b7f7-7097b0ce9d34` |

**Next bases: 44 `ota/553dd7d8-d8ef-49b9-91d9-18b3f3ee9107`, 36 `ota/d09feb81-9a5b-49b2-9de4-22bbb69d47d6`, 37 `ota/60bef403-a640-4261-89df-36e146a1c49b`, 34 `ota/ac0967e1-9eeb-48aa-a536-176ca4f63040`, 33 `ota/1096f823-0b05-45a2-b7f7-7097b0ce9d34`.** Tags on origin. Script `/tmp/percho-scratch/ota1458/`.

**Checks**: on each: the fingerprint, tsc, tests (1534–1547), the newest update live being its base; all five rehearsed first without sending.

**Looked at before it went** (iPhone 17 Pro Max simulator, 44's own bundle): Bothell's film at the whole screen, "#19 In Washington · North Creek High School" whole with its source; the page's schools read "#10 in Washington". Not on a device.

**Not in it**: the drawer (phase1326) and the crime line (phase1398), both on hold. The subtitle update rehearsed in `/tmp/percho-scratch/ota1459/` is another session's and waits for its own word: **its bases, and the crime line's, must become the five above**, or it would take this fix off phones again.

**One conflict**: main's `TourHero.tsx` imports `androidFilmBuffer`, which no base has; left out of the patch.

## 2026-12-29 14:57 UTC — phase1462.2: Redmond's, Sammamish's and Issaquah's boards on /review; all six cities around Seattle are waiting for the owner

**Objective**: the last three of the six cities the owner ordered (2026-12-29 10:51 UTC, 「开始」).
**Actions**: no code. Each city: photos to tags, the script, then its pictures looked over and set by hand on the run (`step_results.script.film.lines`), then `plan` and a board.
- Redmond, run `0598bc7b`, board `5c4f99d1` v1: 14 lines, 29 pictures, 116 s.
- Sammamish, run `f886ae91`, board `fc08ce98` v1: 15 lines, 31 pictures, 116 s.
- Issaquah, run `2ab8c3a5`, board `835f3b42` v1: 15 lines, 30 pictures, 120 s.
**Decisions**: soft pictures, children as the subject and pictures of another place were refused for these cities only (`city_poi_photos`, nothing deleted); interiors and car parks were left unused. Schools named are ones with a photograph of the school itself. Sammamish's aerial from Commons was refused: its file is Lake Sammamish State Park, which is in Issaquah. "Past the 1889 depot" was cut from an Issaquah line: no source says the trail passes it.
**Issues**:
- `plan` said "this city has no film script" for Redmond: a hand-set shot label was over 40 characters, so the stored film no longer passed its schema. The message hides the cause.
- The background queue for four cities was stopped at its two-hour limit during Sammamish's tagging. Nothing was lost: a tagged photo is stored as it is done, and the enhance queue is in the database. The remaining steps were run one at a time.
- The script step still picks interiors for shops, schools and restaurants when outdoor pictures of the same place are there (7 of Issaquah's 29).
**Learnings**: outside Georgia the `listings` step finds too few developments with houses in the picture. Each of the three needed neighbourhoods fetched by name (`city:photos <slug> place "<name>" --homes`): Klahanie and Trossachs, Issaquah Highlands and Squak Mountain.
**Next steps**: the owner's pass on six boards. After each: check it is on show, run `rpc/refresh_city_geo_units`, check the card and the page. The full-screen fix (phase1458) waits for his "ota".

## 2026-12-29 13:36 UTC — phase1462.1: a shelter is no development of homes; Seattle's and Kirkland's boards on /review

**Found** on Seattle: the search for developments answered with two villages of tiny homes for people without a home, and Plymouth Housing, which houses them. None was in a line; they were taken out of the city's places, and `developmentName` refuses their kind (tiny homes, shelter, supportive, transitional, affordable, a name that ends in "Housing").

**Also**: a school is matched by its own words (`sameSchool`): the map's "Coe Elementary School" was refused as "Frantz Coe Elementary School".

**Seattle**: run `2e8070a2`, board `66cb2c1f-4fed-411c-949f-5e2049f2167b` v1, 14 lines, 29 pictures, 116 s. Pike Place Market was dropped by `resolve` (the map files it as a neighborhood) and put back by hand; the opening is a Commons photograph of the Space Needle (CC BY 4.0).
**Kirkland**: run `5f8689de`, board `02b9e33c-dce5-42a3-8bb7-3f2b5d695c29` v1, 13 lines, 23 pictures, 99 s. Its first draft opened on a bus platform with its schools indoors; eleven places were fetched by hand (the docks, the lakefront parks, two schools, three developments), and six lines are mine, from its Facts and its profile.

**How the pictures are set**: on the run's own script (`arrange.py` in the session notes), as a reviewer's order is; the script step put its own first and last picture back each time.

**Issues**: the Mac's disk was full from about 13:15 to 13:29 UTC, no command could start; it came back by itself (12 GB), nothing was deleted and no step was lost.

**Next steps**: Redmond, Sammamish, Issaquah, a board each; the owner's pass of the three.

## 2026-12-29 13:21 UTC — phase1460.1: the eight hand-written cities are boards on /review, told from their Facts; the Mac's disk is full

**Actions**: Johns Creek v1, Alpharetta v1, Cumming v3, Duluth v3, Buford v5, Peachtree Corners v4, Sugar Hill v1 and Suwanee v2, each researched again for its places and written from its Facts (6 to 8 lines a film). No failure. 24 to 34 photographs a film, nearly nine in ten not in the film on show; every section 14% or more; every home value over a neighbourhood. About $12 in all. The city rows are as they were (`profile` compared with the copy taken before).

**Issue**: one picture of a lake, from the county's tourism page (exploregwinnett.org/things-to-do), had been filed as the own view of four cities (Suwanee, Peachtree Corners, Duluth, Buford) and stood in two of these films. Swapped for pictures from each city's own page, and the four copies refused. The other pictures two cities' films share are of a school both send pupils to: right as they are.

**The disk**: 171 MB free of 460 GB at 13:20 UTC; a shell command failed on it. This session's own scratch deleted (286 MB). What is large, left for the owner: `~/Library/Caches/percho-share-cuts` 25 GB (made again when missing), `.claude/worktrees` 62 GB (93 of them). A render needs room: the eight are best passed after some is made.

**Next steps**: his pass of the eight; his word on the disk. No new city films.

## 2026-12-29 12:02 UTC — phase1462: six more cities around Seattle, on the owner's word; Bellevue's board on /review; homes and schools found by the pipeline outside Georgia

**Owner**: Bothell passed and on show (「很不错」); 「你能把西雅图这几个城市都做了吗？」, then 「开始」 to six named with their price (~$4 each, ~$24): Seattle, Bellevue, Kirkland, Redmond, Sammamish, Issaquah.

**State**: research, profile and Facts done for all six, no failure (12 to 15 Facts each). Bellevue: run `db69bb21`, board `ff934222-b34f-4887-bc8c-3d702580951b` v2, 13 lines, 33 pictures, 113 s. The others follow one at a time, each looked over before its board.

**What was mended for them**
- **Homes** (`city-homes.ts`, the `listings` step): a city outside Georgia has no FMLS galleries, and Bothell's developments were named by hand. The step now searches the map for them, inside the limits, four photographs at least, twelve at most; `developmentName` takes the builder off the name and refuses offices and buildings of flats to rent. Bellevue: 11 developments, 80 photographs. Georgia's cities are as before.
- **Schools** (`city-shots.ts`): of a level (elementary, middle, high) with no usable photograph, the best-ranked schools of the profile are looked for on the map, four at most. Every city's; the question the step asks is unchanged, and `city.shots` holds the question alone, so no version. Bellevue had every level already.
- The six cities' Redfin pages, school districts and people.

**My pass over Bellevue**: 35 soft pictures refused for this city (under 500 of their own pixels across once upright, where the place holds two sharp ones), and eleven more by eye. Three sections written again by the `section` step, the arrangement settled with `script --draft`. One line dropped (the farm's), the film being two seconds over two minutes.

**Learnings**: a city's film does not weigh sharpness as an area's does since phase1438 (`isSoft`); the refusal here is by hand (`~/.config/percho/session-notes/seattle-cities-2026-12-29/tidy.py`). Whether a city's `script` should offer sharp pictures first, for every city, is the owner's to say.

**Known**: the median home value in the films is ACS 2020–2024, as every city's; Bellevue's reads $1,340,300 there and $1,508,500 in the newest one-year count, which is what the owner was quoted.

## 2026-12-29 11:28 UTC — phase1461: a metro area's card in the feed and its page — built, both halves; nothing on show

**Objective**: the owner on `/demos/area-feed-card-v1`: 「挂牌价中位 - 统一用median price」「其他没问题 做吧」. The card's first figure is labelled as every card's price is; the rest as shown. Build the card and the page for real. On show and OTA stay his word.

**The contract** (`packages/shared/src/area.ts`): an area's card is a geo unit of level `area` with `areaSlug` and never `citySlug`, sent in a NEW field of the pool, `pool.areas` — a build from before it reads none of them (in `geoUnits` it would be drawn as a city, opened as a city, and used as a distance anchor). Its page is `GET /api/mobile/area/<slug>`, `AreaDetailDTO`: the film, four figures with who says each, Facts in the eight groups in the page's order (`AREA_FACT_GROUPS`), the area's parts with their cities.

**Server** (`apps/web`, `scripts/admin`):
- `lib/cities/area-figures.ts` — the four figures BY CODE, the same for every area: Realtor.com's median listing price as FRED publishes it (`MEDLISPRI<cbsa>`), the ACS mean travel time to work, NOAA's 1991–2020 normals at the busiest airport's station (days at 90°F, wet days). Kept at `metro_areas.page_data.card`, each with its date and source; `pnpm area:figures <slug…> [--dry]`. The Census Bureau's own API sent this Mac to a page asking for a key, so the commute falls back to Census Reporter's copy of the same survey (B08013 over B08303 — how S0801's mean is made); `CENSUS_API_KEY` is optional.
- `lib/cities/area-detail.ts` — `fetchAreaUnits` (active areas with a ready cut and figures) and `fetchAreaDetail`; the feed route sends `pool.areas` on the first page of an unfocused pool; the ranked route and its catalogue carry it through, unranked. `app/api/mobile/area/[slug]/route.ts`.
- On show: `putOnShow` takes an area (refused with `no_figures` when none is stored; else the cut re-dated and the row `active`); `film:review live <slug> --area`. A rendered area board still ends "cut, off air" (`mac-report.ts`): going on show is by hand.
- `AREAS_OFF_SHOW=1`, never in production: a developer's own server also serves areas not yet on show, to look at a card and a page in a simulator.

**App** (`apps/mobile`): `FeedPool.areas` parsed and carried (merge, hidden, never a place's deck); in a geo slot an unseen area is dealt before a city, each once, and comes round with the cities after; where the mix has no geo slot, from the fourth card in a community's slot. Drawn by the city card's own components — the kind word "Metro area", the film's tag "METRO AREA" — with every city-only path guarded (no "around" fetch, no page after the film, no card page, no place deck, no share link: the site has no page for one). Saved and Recent open `/area/<slug>`; `shared=area:<slug>`. The page: `app/area/[slug].tsx`, `components/area/AreaBody.tsx` — film, name, the four figures with their sources, "Where to live" (parts; a city with a page is a link), Facts a group a block. Words in five languages.

**Made by two agents at once** (server, app) against the contract, in this checkout; I read their reports, ran both together, and mended: the commute's second source and its caller's name (Census Reporter refuses an unnamed one); the page's figures drawn as the card's row (the community page's band broke "AVG COMMUTE" inside the word).

**Verified**: `pnpm check`; the figures stored for both areas ($403K · 32 min · 47 · 116; $725K · 30 min · 4 · 156 — Codex's hand values of phase1418, now by code). In the simulator against a local server with `AREAS_OFF_SHOW=1`: the feed deals Greater Atlanta in its first geo slot (third card) on a second launch — on the first after an update the head of the deck is the cached one and the area comes about twelfth; card → Explore → page for both areas; screenshots on `/demos/area-card-page-v1`.

**Not done / known**: nothing is on show (`metro_areas.status` inactive) and no OTA — his word. /review still says of an area's cut "on no card yet". The page's Facts, parts and sources are English only (an area's page text is in no translation step). Weather stations are listed for two CBSAs. A liked area's unit goes to the ranked request as a liked unit and matches no city there.

## 2026-12-29 11:24 UTC — phase1460: the eight cities whose films were written by hand are told from their Facts; the other 47 are all on show; no new cities after these

**Owner** 2026-12-29: of the last seventeen boards, 「照片够的先过 不够的用相关性稍强的顶一顶也过 覆盖率更重要」; of the eight hand-written films, told that they do not use the Facts, 「必须要用facts 做好这8个 不再做新的city」.

**The seventeen**: ten had nearer photographs put in first (five from our own community library, linked to the city: Champions Run for Lithonia, Hidden Hills for Stone Mountain, Chandler Run for Tucker, Coosawattee for Ellijay, Mirror Lake for Villa Rica), two of snowed peaks under Stone Mountain Trail refused as not the place, and all were passed in his name. All on show, each the cut that was passed. Stockbridge has no photograph of a neighbourhood anywhere: the weakest.

**The eight** (Alpharetta, Buford, Cumming, Duluth, Johns Creek, Peachtree Corners, Sugar Hill, Suwanee)
- `script` no longer refuses a profile researched by hand (the guard of phase843): it reads its figures from the row. The row's page stays word for word: a cut changes the film alone (`rowOnCut`), as long as `profile` is not run on the new run. Their profiles as they were: `eight-profiles-before.json` in the session notes.
- Tried first on the runs of November: Suwanee came out at 48 s over 11 photographs. Those runs hold no `highlights` (the places research says a city is known by), and a place not named is not offered to the writer: 13 photographs of 188. So each is researched again (Codex), its places resolved, its photographs topped up, then written. The Facts are not asked again.
- **Suwanee**, v1 on /review: 15 lines, 8 telling a fact, 34 photographs, 111 s. About $1.8 (127 photographs and 25 lookups from Google, 150 tags).

**Next steps**: the other seven the same way, about $13; every one waits for the owner, none is passed for him. No new city films.

## 2026-12-29 11:11 UTC — phase1459: a full subtitle line comes before a whole name

**Objective**: the owner, the update of phase1451.2 on his phone, with Mirror Lake Villa Rica's first line, "You can walk to Publix from": 「第一句还是很多这种一半的」.

**Found**: not the old lines — the new ones. `fillLines`' weights kept a name on one line (0.3) and a cue's own words together (0.04), so "Mirror Lake Villa Rica" went down whole and left the line 65% full. At his phone's 307 pt a quarter of the lines that go on (24.8%), and of the opening ones (24.3%), were under three quarters. I had measured the average (83%) and not the short ones.

**Actions**: `packages/shared/src/subtitle-lines.ts`: name 0.3 → 0.04, a figure first 0.25 → 0.03, a small word last 0.12 → 0.02, a short remainder 0.12 → 0.04, a cue's own words 0: they only choose between lines about as full. The phone lets a sentence's last line run over by 5% and draws it at 14.3 pt, sooner than leave a word over (`lastMax`).

**Measured** (688 films, English, 307 pt): under three quarters 24.8% → 2.4%, opening lines 24.3% → 2.5%, 22,527 → 21,758 lines; at 269 pt 24.5% → 3.8%; Chinese at 307 23.2% → 2.2%. What it costs: a name broken over two lines about one line in twelve (was 2.7%), and a last line under a fifth of the width 216 → 674.

**Also changes**: the client's picks page and the Spotlight player in the app, which fill their lines with the same function: fuller there too, without the 5%.

**Checks**: `pnpm check` green.

**Next steps**: 「ota」, on phase1451.2's tags; rehearsed.

## 2026-12-29 11:03 UTC — phase1458.1: the same on a shared link's page — a city film fills the screen and keeps its figures

**Owner**: 「分享在网页的视频也有这个问题 也得修」. `/watch/city/<slug>` fills the screen by his word of phase705 (「铺满」), which trims a sixth off each side; the figures moved into that sixth on 2026-12-28.

**Actions**: the rule moved to `packages/shared/src/figure-frame.ts`; the page takes it as CSS (`figureFrameCss`), right before any script has run. A city's page alone: a community's film and a home's fill the screen as before.

**Checked** in Chrome: nine window sizes, each the same to half a pixel as the app's numbers.

**A slip of mine**: phase1458 was merged on a red check — my command went on past it. The one failure was the ranking's time limit (815 ms against 400) with the Mac at a load of 250; run alone it passes, and nothing was broken by it. The merge now stops on a failed check.

## 2026-12-29 10:57 UTC — phase1458: a city film at the whole screen no longer loses its figures at the side

**Owner**, on Bothell's page at the whole screen: 「explore全屏的时候会截掉文字」 — "32,421 Jobs in Bothell" without its first digit.

**Found**: the film is drawn to the card's shape, 1080 × 1576; covering a phone at the whole screen trims 16% of its width off each side. Until 2026-12-28 a figure began 26% in; since phase1410 it begins at 8.5% (`LEFT_EDGE`), inside what is trimmed. So every city film cut since then, not Bothell's alone; the feed card shows the whole width and was never touched.

**Actions**: `figureFrame` (`apps/mobile/lib/media/figure-frame.ts`): the film covers the screen but never so large that the figures' band (8.5–76% of its width) is trimmed, and is moved aside as little as keeps the band clear, 12 pt from the edge as the page's own words. On a tall phone it ends about 6% short of the foot and melts into the dark there, where the line and the credit stand. A city's page alone (`figures` on `TourHero`); a community's film has no figures. The page's own hero is as it was.

**Checked** in the simulator, iPhone 17 Pro Max, on Bothell's film: four figures whole, their labels and sources too. Seven phone sizes in the test.

**Not done**: an update to phones. It takes his 「ota」, and goes narrow (the drawer of phase1326 is still on hold on main); the school ranks' line of phase1454 goes with it.

## 2026-12-29 10:39 UTC — phase1456: the board loop goes down to rank 500

**Objective**: owner, shown the coverage (633 communities on show, 24.4% of a year's FMLS volume; 120 more to rank 500 bring it to 27.3%, about $92): 「一口气跑完前500」.

**Actions**: `com.percho.board-loop.plist` runs `board-loop.ts --through-rank 500`: ten an hour at the most, each ten on /review as it is done, waiting by itself where the Codex plan or Gemini's credit gives out. Ranks 1 to 250 hold nothing more to begin.

**Also**: the gate first on five films passed before phase1455 (Harbour Point, Peachtree Station, Delmont, Raintree Forest, Chimney Oaks), the same pictures and words, back on /review.

**Next steps**: his pass, ten by ten. At rank 500 the job finds nothing and waits; going further is his word and a price.

## 2026-12-29 10:33 UTC — phase1451.2: OTA — the subtitles to the phone's own width, with commas; 44 + 36 + 37 + 34 + 33, narrow, WITHOUT the drawer

**Owner**: 「ota」, to phase1451.1.

**Sent**: phase1451's eight files and nothing else, on phase1396.1's tags. Main's diff does not apply there (the bases have no drawer and no `theme/display-family`), so the two components were edited on the bases' own code: the same lines, less Android's width factor. The seven files it changes are the same in all five bases, so one patch fits all. Run from this session's own worktree, the pool being full. Rehearsed on all five first; then 44's exported bundle looked at in a 428 pt simulator before publishing: both cards with both buttons, and Waterhaven's Explore page.

**Next bases: 44 `ota/1304f524-104f-41f9-bfdb-5ead5456a3b9`, 36 `ota/0f130edb-d895-45e1-8817-2f1c8f8075a5`, 37 `ota/4fb3086a-f2f6-48ba-89c6-386037720c6e`, 34 `ota/a95badc2-1061-40c3-8d9c-419fe006de66`, 33 `ota/a2d14270-fd11-4fb4-8660-c72e7f26df24`.** Script `/tmp/percho-scratch/ota1451/`.

**Checks**: on each: the fingerprint, tsc, tests (1532–1545), the newest update live being its base.

**Not in it**: the drawer (phase1326), still on hold; the crime line (phase1398), on hold — its script names the bases of before and must take these.

**Next steps**: his look on his phone.

## 2026-12-29 10:22 UTC — phase1455: a new community film opens on its own gate again

**Objective**: owner, having passed the ten boards: 「有一个小问题但是很普遍 社区的入口/名字照片 经常出现在第二张 而不是第一张 你看看怎么回事」. Part: the board; layer: pictures.

**Cause**: the gate first is the scheduler's order (`amenityOrder`, his 「第二张是大门应该放到第一个」 of phase1045), and the films told over chosen photographs since phase1419 do not go through it. Their first picture is the one the chooser names, "at a glance what this place is", which is mostly the air view; the rest keep the order of the stops, where the gate leads, so it came second. Of 21 new films that show a gate, twelve had it second on their first board (he had moved it himself in most since); of 389 films told before, 372 open on it.

**Actions**: `readPicks` opens on the gate where a picture of it is chosen, else on the picture named. No word of the prompt changed.

**Not touched**: films passed already. Gate second still: Harbour Point, Peachtree Station, Delmont, Raintree Forest, Chimney Oaks.

## 2026-12-29 10:21 UTC — phase1454.1: a city spelled two ways would have stopped the feed's daily city refresh from tomorrow

**Found** by running `refresh_city_geo_units()` by hand after phase1454's migration: "duplicate key … city:mcdonough-ga". Not that change: the first insert, as it has stood since 2026-12-07, groups by the exact spelling, and "Mcdonough, GA" got its first cover at 08:30 UTC today beside the 165 communities of "McDonough, GA". The last good refresh was today's 05:00; every one after would have failed without a word, and the feed's cities stayed as they were.

**Actions**: migration `20261229104000` — the spelling more communities use is kept, the other passed over. Applied, and the refresh run by hand.

**Known, not touched**: 26 communities brought in on 2026-12-24 are filed under "Mcdonough"; that is what their cards print. The spelling is the feed's own and the fix is one update, on the owner's word.

## 2026-12-29 10:19 UTC — phase1454: Bothell, WA — the first city filmed outside Georgia; its board is on /review, and what tied a city to Georgia is mended

**Objective**: the owner: 「用现在的管线 做bothell city 你觉得可行吗？」, then 「好 这个你作为side project 负责到底 做好了board让我直接review」.

**The board**: `9c14b77a-55b2-45d4-8307-ac8a1c237256` v1, run `eb7d48de`, in review. 13 lines, 28 pictures of 19 places, 103 s, Overview → Schools → Commute → Homes → Life. Eighteen of eighteen researched places found on the map; 13 Facts.

**What tied a city to Georgia, and now does not**
- `profile`: drives had Atlanta's places alone. `ANCHORS.WA`: Downtown Seattle, Sea-Tac, Downtown Bellevue, Redmond, on Seattle's clock. Where a city sits is said by its metro's own downtown.
- The card: "to Seattle" (`glance.ts`), in the five languages; the region map holds the four places.
- The page's links (`cityLinks`) were written with Georgia in them, and a city whose Tools lack one is not put on show. They take the city's state; the tables are keyed by name alone in Georgia and by name and state elsewhere (`placeKey`).
- Everyday places: `osm-region-seattle.json` beside Georgia's file (`pnpm osm:region seattle`). Without it the `page` step stopped, and with it a passed board's render.
- **A card in the feed**: `city_geo_units` was built from the communities alone, so a city with none of ours had no card whatever its film. Migration `20261229100000` gives every active city a unit. **Found by it: Rome and Calhoun, GA, on show since their films were passed, have had no card for the same reason**; they get one at the next daily refresh (05:00 UTC).
- The app: "Rank in Georgia · U.S. News" under a city's schools was fixed text. It names the ranks' own state and publisher: 72 of the 180 ranks on Georgia's pages are SchoolDigger's, not U.S. News's. In the app's next release.

**The pictures**: homes come from FMLS galleries in Georgia and there are none here. `pnpm city:photos <slug> place "<development>" --homes` files a development on Google Maps as a neighbourhood, so its photographs go under the Homes lines (nine of them, each checked to stand inside the city limits). A Commons photograph too wide to be cut upright from its 1920 px copy is now taken at 3840: Main Street opened the film with 499 of its own pixels across, now 997.

**My editorial pass, before he saw it**: 28 photographs taken out for this city alone (a child on a swing, dark rooms, gym floors, one shop, soft ones), two hotels and a park filed as homes. The lines are the writer's, from two drafts, the better of each kept (`script --draft`); mine are two small changes: the question "Considering Arborstone?" cut, and Bothell High named beside Inglemoor. The builders' names are off the developments' labels.

**Known**
- No elementary or middle school in the film: none has a usable photograph. The page lists nine schools with their ranks; its list of every scored school is empty, `k12_schools` being Georgia's.
- The jobs line is over homes from the air: the UW Bothell sign is refused as a sign.
- "Communities in this city" and homes for sale are empty there.
- Not measured by the pipeline itself: a city outside Georgia still needs its developments named by hand, and a new state its `ANCHORS`, `STATE_NAMES`, county row and region.

**Cost**: about $3 of Maps, under $1 of photo reading.

**Next steps**: his pass or send-back. A pass renders it and puts it on show; its card then waits for the daily refresh, or `refresh_city_geo_units()` by hand.

## 2026-12-29 10:17 UTC — phase1453: ten more new communities by sales, all ten on /review; Delmont's wrong pictures taken out

**Objective**: owner: 「再跑10个新的」; and of Delmont's three pictures of other places, 「你来做这个」.

**Actions**
- `tour:batch … --board`, ranks 218 to 241, 09:01 to 10:14 UTC: The Retreat at Sterling on the Lake, Harbour Point, Sweet Bottom Plantation, The Georgian, Rockfern Place, Wildwood, Ellard, Heron Bay, Ritz Carlton Residences, Hawthorne Station. None stopped; Rockfern Place and Hawthorne Station have one picture of their own each.
- Delmont: v2 had been passed before the marks went in, so it rendered and went on show, and was sent back from there (`changeShown`): Garden Hills' pool and playground and the Duck Pond, then a second picture of the pond that took its place. v5 has five pictures, all its own.

**Told to him**: Heron Bay's picture 3 is a model home off the builder's floor-plan page, labelled its clubhouse; its picture 2 is a dark patio.

**Next steps**: his pass; about 120 are left to rank 500.

## 2026-12-29 10:13 UTC — phase1451.1: the phone lays the subtitles to its own width, one row, with the script's commas — built, not sent to phones

**Objective**: the owner: 「一行」, 「加」 off v14, after 「按钮下面不留空 字幕右边就是按钮 能不能根据手机实际宽度动态调整呢」 (phases 1446, 1448, 1449).

**Actions**
- Worker (`captions.py`): a cue also says `starts` (the first line of a sentence) and `punctuated` (its words with the script's commas, where they have any). Its `text` is as it was, so apps on phones and stored translations (found by the lines' text) are not touched. "A hundred and fifty" is 150: it was "100 and 50" in 23 films on show.
- `backfill_film_cues.py --extras`: adds the two to stored cues, hearing nothing; a film whose lines the figures change is cut again from its kept recordings, as before. A script line the film had no room to say has no cues and is passed over (8 films).
- Server: `filmSubtitles` passes both on; Chinese lines go out with the breaks allowed between words, which the phone cannot find itself.
- Phone: `laidSubtitles` (`lib/feed/subtitles.ts`) joins a sentence's lines and fills them to the measured room with `fillLines`, the picks page's own function; `useSubtitles` moved to `lib/lang/use-subtitles.ts`. The width table is the system face's; Android's serif has a factor (`SUBTITLE_WIDTH`); the phone's text size counts. `CommunityFace` keeps 75 clear for the buttons, not 88; `TourHero` has what the switch leaves.

**Decisions**: `fillLines`' weights are left alone: against the demo's own filler it fills 72.5% to 73.5% at 428, and it also lays the picks page. It learned the comma only (a small preference to end there; none shown at a line's end). Chinese keeps its spaces for commas. `fonts.display` ("New York") not drawing on iPhones is left as a question of its own.

**Seen in the simulator** (a 428 pt phone, his size; the branch's bundle in the 1.3.0 build, production's data): Flowery Branch's card says "Older homes surround Main Street" where his capture had "Older homes surround"; Waterhaven's "on one of 4 courts, or play tennis, then join" ends beside the button; the cards in Chinese; both Explore pages beside Photos · Video. Found there: with the drawer (phase1326, on hold) a city's lowest button is "Community", wider than its disc — that card keeps 88.

**Data**: all 679 newest cuts given the two fields (before: `cues-before-1451.json` in the session's scratchpad); only the 24 with the figure put right changed a word or a time, their lines heard within 0.02 s; no script touched. Their four languages asked again on Codex (324k tokens). Live: 676 films on show, every one says where its sentences start.

**Checks**: `pnpm check` green (mobile 1598, web 3388), `pnpm test:py` 297.

**Until an OTA** phones show the lines as they were cut. A film cut by a worker still on the old code has no `starts` and is shown as cut: run `backfill_film_cues.py <table> --playing --extras --apply` after the workers' restart.

**Next steps**: 「ota」 — narrow, on each runtime's own base, which have no drawer: `lib/feed/subtitles.ts`, `lib/lang/films.ts`, `lib/lang/use-subtitles.ts`, `theme/display-family*.ts`, the two components, `packages/shared/src/subtitle*.ts`. RELEASE.md with it.

## 2026-12-29 10:09 UTC — phase1452: demo — a metro area's feed card, in the real app (`/demos/area-feed-card-v1`)

**Objective**: the owner, his review of the two area boards done (both passed and cut: Greater Atlanta `3d23973b`, Greater Seattle `5b57b3d3`, off air): 「area feed card 给我demo」. His standing word on it (2026-12-28): figures set B, 「要用统一风格的卡片 和city community一样」.

**Actions**: a branch that is NOT for main (`demo/area-feed-card`, local; its diff kept as `~/.config/percho/session-notes/area-card-2026-12-28/feedcard/demo-branch.patch`): a geo unit of level `area` drawn by the city card's own path (`cityFilmCard` → `CommunityFace`, the place block above it) with two real changes — the kind word "Metro area" (`place-block.ts` `metro`, `PlaceBlock.tsx`), the film's tag "METRO AREA", both with rows in `lang-words/cards.ts` — and one demo-only: `sharedCardInPool` answers `shared=city:<area slug>` from a fixture (`demo-areas.json`, made by `feedcard/fixture.mts` from each area's newest cut with the server's own `tourSegments` / `filmSubtitles` / `photoCredits`; the four figures by hand, Codex's values). Its bundle put into the kept 1.3.0 simulator build, installed on the spare iPhone 17e, driven by a copy of the store-shots UI test: six screenshots, three a film.

**Seen**: the card is the city's card — tag, name, state, four figures, the film with its place pill, subtitles, figure cards and bar. Nothing new was drawn.

**Not built**: the server sends no area unit (a new pool field, so old builds ignore it); the phone deals geo cards only at the finest level; the figures by code (Realtor.com via FRED, ACS, NOAA); the area's page (Explore leads nowhere); on show; OTA. All on his word.

## 2026-12-29 10:01 UTC — phase1450.1: the 47 cities' films are all told from their Facts: 30 on show, 17 boards on /review

**Actions**: the ten boards of phase1450 written again and opened (09:42 to 09:59 UTC, no failure): Stone Mountain v7, Jefferson v4, Mableton v6, Winder v4, Rome v5, Tucker v6, Ellijay v7, Stockbridge v7, Grayson v7, Dahlonega v5. Beside them wait Monroe v10, Lithonia v3, Villa Rica v6, Jasper v3, Fairburn v6, Ball Ground v4 and Norcross v6. Lilburn v8 is on show. Cartersville v9, passed, had stopped on a 544 from Storage while clips were fetched; asked again, it is on show.

**What came of them**: Jefferson, Mableton, Winder and Rome hold houses alone under Homes. Six of the ten still show something else there, and the libraries say why: good photographs of homes — Stockbridge 0, Lithonia 0 (its apartments aside), Ellijay and Dahlonega none of a neighbourhood, Tucker and Villa Rica of one place each. Stockbridge is the thinnest: five pictures held past 6 s.

**Told to him**: Stone Mountain 9 and 12, filed under its trail, are snowed peaks of some other place; Mableton 28 is a badge ("Best Employer"), not Lindley Middle.

**Next steps**: his pass of the seventeen. Photographs of homes for the small cities, and of schools, are the one thing left that no rule can mend: a source and its price, on his word.

## 2026-12-29 09:45 UTC — phase1451: Greater Atlanta cut again without its last photograph; Greater Seattle's board by the same rules — the log

**Greater Atlanta**: `--steps plan,generate,assemble --off-air` on the passed run `7dbc8744` → re-telling run `add61916`, cut `3d23973b` (Stream `665bf6c25f5da9fa58844dd48407a304`), off air. Read against the cut before it: 28 photographs → 27, the one gone the food hall's corridor, the rest the same in the same order; eleven cards, every one a single figure. The last line plays over the Beltline alone, 7.5 s. It was planned from the branch's code while the merge of phase1449 waited on `rank.test.ts`'s timing (load average 67); the merge went in once the check passed, and the reference checkout was pulled so the Mac's own re-plans hold the rule.

**Greater Seattle** (owner: 「做seattle」): `--steps script,plan` on `a8a86d3f` → re-telling run `ff0216a9`, board `17ecea25` v8 in review. 14 lines, 29 photographs of 25 places, 109 s, 15 figures (one over the note's fourteen). It opens "Someone who says they live in Greater Seattle might be down in Tacoma." over the skyline from Kerry Park; one soft photograph (One88 Condominium, 355 across).

**Known, not mended**: Atlanta's property-tax line has no card (the writer's `said` did not match the line); Seattle's writer said "$471,000" where the ear rule asks for a round figure; the "figure the facts do not hold" note still fires on rounded figures.

**Next steps**: his pass on Seattle's board; then both films' place on a card and a page (the server half), and on show on his word.

## 2026-12-29 09:41 UTC — phase1450: a Homes section is not brought to its share with the centre of town; the last eighteen cities' boards, ten of them made again

**Objective**: owner 2026-12-29: 「跑完」. All 47 of the cities the pipeline wrote now have a film from their Facts, on show or on /review.

**Issue, of my own making in phase1437**: the second run of `fillStills`, for the sections short of their share, fell through to its last resort, the town's centre from outside. Pictures of no home under a Homes line went from 10 of 93 (the first eighteen films) to 24 of 84 (these eighteen), in ten films; home values printed over a courthouse, a museum, Six Flags. The owner had said 「没有的话 那不要硬凑」.

**Resolution**: that run takes another picture of a place the line shows, or another neighbourhood's houses; with neither, the section stays short. The first run, for a picture held long, is as it was. Tried with nothing written: Jefferson and Mableton over houses alone; Winder (8% Homes) and Dahlonega (12%), which have next to no photographs of homes, told in short lines.

**Next steps**: those of the ten the owner has not passed are written again and boarded. The films already passed stay.

## 2026-12-29 09:31 UTC — phase1449: demo — one row, with the script's commas (`/demos/film-subtitles-v14`)

**Objective**: the owner, off v13: 「一行 逗号加了我看看」. One row at a time is decided; the commas are to be seen first.

**Actions**: v13's page with one row three ways: today, laid to the phone without commas, with them. The commas are the script's own, put back by walking `captions.py`'s words beside the stored cues (670 of 679 films match word for word; the nine do not and need a look before the build). A comma inside a line is shown; at a line's end it is not. A line would rather end at one. English only: the Chinese lines already stand apart by a space.

**Measured**: the commas leave the lines as full as they were (Flowery Branch 74% and 74%, Waterhaven 77% and 78%, Sugarloaf 72% and 70%, at 428).

**Checks**: headless Chrome at 1440, 390 and 428: no line over its room, none at a button, no page overflow.

**Next steps**: his yes on the commas, then the app as phase1448 has it, one row.

## 2026-12-29 09:25 UTC — phase1449: an area's picture rules are held at its pool — a refused photograph is never replaced by one with people (`area.film.rules` v8)

**Objective**: the owner on Greater Atlanta's board, passed as v16 and cut: 「最后一张照片还是有人 其他不错」.

**What happened**: board v14 ended on Ponce City Market's front (a pedestrian in it, which its description did not say). He sent it back; the Mac's re-plan put another of the place in its stead — the food hall's corridor, full of people — because `hasPeople` and `tooNear` (phase1441, 1445) stood only where the WRITER is offered photographs. The steps that put a photograph in a refused one's place read the pool's `usable`, which knew nothing of them.

**Resolution**: `lib/cities/area-picture.ts` (new) holds both rules, and `readCityPhotoPool` applies them when the scope is an area: such a photograph is unusable, with its reason. So the writer's list, `refilled`, `swapMarked` and — through `FilmPhoto.rejected` in `city-plan.ts` — `swapRejectedPhotos` all obey. `hasPeople` also takes the Curator's reading where a photograph has one: people in front (not in the middle distance — he passed Krog Street Market's entrance, read so). `tooNear` gains a display case. `area-script.ts` keeps only `showsAChain` of its own.

**Checked on the passed plan**: of its 28 photographs the rule refuses one, the last. Ponce City Market has no photograph left that an area may show (every other is a room, a case of pastries or has people), so the last line plays over the Beltline alone.

**Other levels**: a city's and a community's pools are untouched (`scope.kind === 'area'`).

## 2026-12-29 09:21 UTC — phase1448: demo — the buttons stay, the phone lays the subtitles to its own width (`/demos/film-subtitles-v13`); the subtitle's face on a phone is the system's, not New York

**Objective**: the owner, off v12, with a capture of Flowery Branch: 「按钮下面不留空 字幕右边就是按钮 能不能根据手机实际宽度动态调整呢？你看看我这手机上显示的空白太多了」. v12's raised buttons are out.

**Found** in his capture (1284 × 2778, a 428 pt phone):
- **New York never draws.** `fonts.display` falls back to the system face: "Older homes surround" is 159 pt there, 160 in SF semibold 15. `captions.py` measures with New York's table, which is wider, so every line is cut short of even the 246 it is given. Corrects phase1446's check "with New York loaded".
- The card is the screen less 22 (`GUTTER` 11), not less 32 as phase1446 and `MAX_EM`'s note have it: 406 on his phone, so today's place for a line is 294 (256 at 390) and the lines are cut for 246.
- A name is kept whole at the price of a half-empty line: "Older homes surround | Main Street" is one sentence that fits his phone's line.

**Actions**: the demo, Flowery Branch first. The buttons where they are; a line runs to 8 pt short of the lowest one (75 from the card's edge, 88 today); rows are filled as text wraps, and only the change of screen is chosen with care, since a name broken over two rows on one screen is still read whole. In the system face, at the phone's own width.

**Measured** (676 films, English, at 428): today 4.3 words, 1.7 s a screen, lines 60% full, 5% of sentences whole on a screen; one row 5.5, 2.2 s, 73%, 15%; two rows 9.3, 3.7 s, 73%, 75%. At 390, two rows: 8.4 words, 3.4 s, 62% whole. The share counts each sentence's last line, which is what is left over.

**Checks**: headless Chrome at 1440, 390 and 428, every film, language and mode: no line over its room, none within 6 pt of a button, no page overflow.

**Next steps**: one row or two is his. Then as phase1446's next steps, with these margins and the system face; whether `fonts.display` should be made to draw or be given up is a question of its own (it holds for every title and price).

## 2026-12-29 09:05 UTC — phase1446: demo — subtitles over the card's whole width, one line or two (`/demos/film-subtitles-v12`); why they stop halfway

**Objective**: the owner: 「feed里的字幕要尽量占满一行的位置 之前修过但是感觉还是不行 文字总是到一半就停了 几个几个的蹦」, then 「出demo」.

**Found** (read-only: the newest ready cut of 679 places, 27,708 cues; the simulation of today's cutter gives 27,731): the cutter of phase1082 does what it was built to. What holds the line short is the place it is given.
- 246 of a 390 phone's 358 pt card, the rest kept for the round buttons. A line averages 185 pt: 52% of that card, 45% of a 440 phone's (408), because the worker cuts for 390 and no phone lays the words again.
- One line at a time, while 5% of sentences fit one. 4.3 words, 1.7 s a screen; 37% of lines are a sentence's remainder.
- Looser break costs in `captions.py` change nothing (75% → 76% of the 246).
- Chinese is emptier: 58% of the 246 over the 53 city films.
- Simulated at 390: one line of 310 pt 5.3 words, 2.1 s, 13% of sentences whole; two lines about 9 words, 3.6 s, 71% whole (83% at 440).

**Actions**: the demo — Waterhaven, Sugarloaf Country Club, Atlanta; English and Chinese; today / full width one line / full width two. On a phone one card at its real size with a switch, on a computer the three in step at 390 or 440. Lines are laid in the browser by `fillLines` (`packages/shared/src/subtitle-lines.ts`, the picks page's own) from sentences found by `sentenceStarts`, widths measured in the page's type. Under each, every screen of the film and its three figures, counted by the page.

**Decisions**: two lines is my advice. It goes against two earlier rulings, said to him: the buttons rise from 31 to 57 (one line) or 77 (two) off the card's foot (phase581, phase595), and one line at a time (phase1082's option ①).

**Checks**: headless Chrome with New York loaded, at 1440, 390 and 440, every film, language and mode: no line over its room, no words under the buttons, the three films in step, no page overflow.

**Seen and left**: "one hundred and twenty-two thousand" is shown as "100 and 22,000" (Alpharetta): `captions.py` does not read the "and" inside a number. Whole sentences without their commas read worse than short pieces did ("You can swim here play pickleball on"): put to him.

**Next steps**: his pick. Then: the sentence starts sent with the subtitles (feed, community and city pages, `/api/mobile/lang`), the phone lays the lines to its own width in `CommunityFace` and `TourHero`, OTA on his word. No film is rendered, voiced or translated again.

## 2026-12-29 09:04 UTC — phase1447: a phone's two-picture JPEG no longer stops a plan; the last eighteen cities' films begun

**Objective**: owner 2026-12-29: 「跑完」, the 18 cities left.

**Issue**: Stone Mountain, Lilburn and Monroe came to their boards; Jefferson's `plan` stopped, twice: "curator 400: … the file or media data is empty, corrupted, or malformed". Its eight unread photographs asked one at a time: one refused, a QuikTrip of 4 MB (`218b47fb`), a whole JPEG with a second picture held in it (an MPF block, as phones write).

**Resolution**: `onePicture` (`curator.ts`): such a file is written again as its first picture alone before it is sent; any other goes as it is. The stored file is not touched. City and community plans both read photographs here.

**Next steps**: the batch goes on from Jefferson.

## 2026-12-29 08:34 UTC — phase1445: an area film shows no people (`area.film.rules` v7); what happened to its boards meanwhile

**Objective**: the owner: 「大都会的照片里不要有人」.

**State found first**: while phase1444 was being merged he sent three photographs back on board v11 (the Mac re-planned it as v12, the opening among them: the skyline from Piedmont Park's terrace swapped out) and PASSED v12 — run `856ab9fd` is cut, with the list card it was planned with. My `--steps plan` after phase1444 therefore went to a re-telling, run `7dbc8744`, board v13 in review.

**Actions** (`area-script.ts`): `hasPeople` — the city pool's `describesPeople`, the crowd words, and more (a pedestrian, patrons, a game, "bustling") — in `mayShow` and on the lent communities' homes. Stricter than a city's film on purpose: no street with passers-by, no place in use. The prompt no longer says people in a wide view are welcome; it says none of the photographs has anyone in it. The opening prefers a clear view that is of the skyline, since the first line is said of it.

**Tried**: Greater Atlanta is still offered 546 photographs of 189 places (642 of 197 before). Its Costs chapter has one place left.

**Risk**: by description only — a photograph with people the tagger did not mention gets through, and his send-back is the catch. The pool has no strong clear skyline: the opening is Midtown over Piedmont Park's field.

## 2026-12-29 08:31 UTC — phase1444: no list card — each figure is its own card again (`area.film.rules` v6)

**Objective**: the owner on Greater Atlanta's board v11, where line two's two figures and the two tax rates were each one card of two rows: 「不要那种一行接一行数字的形式」.

**Actions**: `lib/cities/held-cards.ts` and its tests deleted; `buildCityFilm` and `reorderedCityFilm` return the shots as the lines have them; `area-script.ts` no longer writes `cards: 'line'` and no longer tells the writer of a block (a `same` row under `area.script` v7, `d6c27e9`). `film.cards` stays in the schema, read by nothing, so that stored scripts parse. The one thing of phase1424 kept is now in `cardsInOrder`: a card with no figure in it is not drawn. The worker's `list` drawing is left (cuts already made hold it); nothing hands it one.

**What the screen is now**: the figure card as it was before phase1424 — one a photograph, on the photograph that is up as its figure is said. With ten to fourteen figures over about twenty-nine photographs, at most two in a line.

**Next steps**: Greater Atlanta planned again from its script (`--steps plan`, no line rewritten) for a board without the list.

## 2026-12-29 07:56 UTC — phase1443: a new film uses what photographs of its own a community has; the least of three is gone

**Objective**: owner, having passed the eight boards: 「社区里的素材 有几个用几个 少了也没办法 不用block」. It takes back his 「3张」 of phase1431.

**Actions**: `OWN_PICTURES_LEAST` and its stop are out of `plan`. The older rule stands: a community with no usable photograph at all stops, unless he has let it have a film without (phase1068). Parkside at Grayson, Argonne Forest, The Enclave at Whitewater Creek and Oakhurst Manor, stopped by the floor, are planned from the photographs they hold; Chatham has none.

**What was found**: Delmont's pictures 4 and 6 are Garden Hills' pool and playground, by the library's own photographs of the two (the red truck, the timber pavilion), and 7 looks to be the Duck Pond. All three came with homes for sale as "Community". Its own pool is picture 5, off the builder's page.

## 2026-12-29 07:48 UTC — phase1442: ten more new communities by sales: eight boards on /review, two stopped

**Objective**: owner, having passed the 22 before: 「不用多加规则了 … 再跑10个」. The question of a private home's pool, proposed in the entry on the seven boards, is **not to be built**: he takes such photographs out himself.

**Actions**: `tour:batch … --board`, ranks 184 to 211, 06:30 to 07:46 UTC, from the session's own worktree (all eight of the pool were claimed). On /review: Sun City Peachtree, Delmont, Mallards Landing, Huntley Hills, The Charles, Champions Run, Marina Bay, Dunwoody Club Forest. Stopped: Chatham (three photographs, all of a building site), Oakhurst Manor (2 usable).

**Told to him**: Dunwoody Club Forest's line says it was built with no pool or courts while pictures 4 and 5 are labelled its own; Delmont's 4, 6 and 7 look like Garden Hills' pool and playground and the Duck Pond.

**Next steps**: his pass; about 130 are left to rank 500.

## 2026-12-29 07:48 UTC — phase1441: a picture taken too near is not offered to an area's film (`area.film.rules` v5)

**Issue**: with `area.script` v7 on main, Greater Atlanta's board v10 opened as he asked ("When someone says they live in Atlanta…") — and still put a produce stall and a market's aisle with shoppers under the sales tax line: the very pictures he had named. The writer, told in words, kept them, because those were what the two markets research gave the Costs chapter had.

**Resolution**: a rule where the photographs are offered, not a sentence (`tooNear` in `mayShow`, `area-script.ts`): a room, or people at a stall, a counter, a classroom, a playground, by what the tagger wrote of the picture. A place with nothing else is not offered. Test on the four pictures of the last two boards it should catch and four views it must not.

**Risk**: it reads descriptions, so a wide view whose description says "interior" (an airport's atrium) is left out too; the airport has others.

## 2026-12-29 07:46 UTC — phase1441: an area film opens as a local would say it, and its photographs are an area's, not a neighbourhood's (`area.script` v7)

**Objective**: the owner on Greater Atlanta's board v9. Of its first line ("Of 6.5 million people who call Atlanta home, only 530,000 live inside city limits."): 「没有之前那版的好 就是住这的人。。。」 — he means phase1433's "When someone says they live in Atlanta, they might live nowhere near this skyline." And of its pictures: 「都会区和community不一样 最好不要有那种市场里几个人那种过于生活化的照片」.

**Actions** (`area-script.ts`, the prompt):
- Line one is what an outsider gets wrong, said over the opening view as a local would say it to a visitor, with NO figure; the two figures that prove it begin line two.
- The photographs: "Show the place LIVED IN" (a market with people at the stalls, children in a fountain) was written for this film from the community's rule and is the reverse of what he asks. Now: an area is seen from further back — a skyline, a view from the air, a whole street or square, a full stadium, a station with its train; of two that fit, the wide view; never a close picture of a few people at a stall, at a table, in a classroom or on a playground, nor a room where the place has a picture from outside.

**Other levels**: a community's and a city's film keep "photos show life" (his 2026-12-19 word, for them).

**Issue, mine**: phase1438's log-only merge went to main after a `pnpm check` that had failed on `rank.test.ts`'s timing (the Mac was rendering) — my command read the status of the `echo` after it, not of the check. No code was in that merge; the check is now the command's own condition, run again once on that one flake.

## 2026-12-29 07:31 UTC — phase1440: ten more cities' films by the floating 15%, a board each on /review; Milton told twice, the first time without its Facts

**Objective**: owner 2026-12-28: 「跑10个」, after phase1437.

**Actions**: Milton, Sandy Springs, Powder Springs, Douglasville, Flowery Branch, Cartersville, Snellville, Dawsonville, McDonough and Covington, `script,plan --no-seedance` on a re-telling run and a board each (driver `batch/ten.sh`), 07:04 to 07:26 UTC, no failure.

**What came of them**: Schools 13–19%, Commute 15–16%, Homes 12–19%, Life 28–40%. Photographs held 8 s or more: 6, in three of the ten (8 of 19 before): Flowery Branch 3, Sandy Springs 2, Dawsonville 1; five of the six are a school with one good photograph.

**Issues**
- **Milton's first (v5) was not told from its Facts.** Its run carried the beats of 2026-12-10 (`step_results.story`), and `script` takes a direction before the Facts. The only one of the 47 with beats. The owner passed it before this was seen, and it is on show (`a4dc3726`). Told again on a run of its own without `story`: v6 on /review, 14 lines, 7 of them a fact.
- **Sandy Springs' send-back was planned by old code.** The reference checkout was still at `bfd11f6a2`: the wait that was to pull it when the Mac was idle hung on The Georgia Club's board, which stands at `rendering` with an error ("duplicate key … photo_clips_photo_engine_key"). Checked now by `host_commands` with no `done_at`, not by board states; pulled, `mac-report` started again, and Sandy Springs planned again: v11, with his two marks kept.

**Next steps**: his pass of the ten; the 18 cities left on his word. The Georgia Club wants "Try again".

## 2026-12-29 07:16 UTC — phase1438: Greater Atlanta's board, written and planned the new way — v9 on /review

**Actions**: `pnpm tour greater-atlanta-ga --area --run e2aef11e… --steps script,plan` → re-telling run `856ab9fd`, board `7f731a3a` v9 in review. 14 lines, 29 photographs of 26 places, 113 s, 15 figures (the note fires at one over fourteen; not refused). It opens on Midtown's skyline from Piedmont Park's terrace (1,701 of its own pixels across), then the Beltline; 26 of 29 photographs are 700 pixels or more across once upright, 3 are soft — Lakeside Preserve (324), Waverly Village (480), Virginia-Highland (432), homes whose places have no larger picture. The pair of figures in line one and the two tax rates are a two-row list card; every other card is the figure card as it was.

**Next steps**: the owner's pass or send-back on /review; a pass renders it off air. Greater Seattle waits on his word. The trial run `05cf39bf` and its cut `ab104c98` (phase1433's demo) are still there, dated off air.

## 2026-12-29 07:13 UTC — phase1438: an area film is EXPLAINED, on facts, with ten to fourteen figures; its photographs are sharp where a place has sharp ones (`area.script` v6, `area.film.rules` v4)

**Objective**: the owner on the demo cut of phase1433 (Codex's telling B, place marks, two figures): 「屏幕style不要变」, 「整体感觉照片质量还是不够好 尤其是头几个」, 「旁白矫枉过正 facts和数字过于少了」, and 「不要demo 出review board给我看」. So: the telling he chose, with its facts and figures back; the figure card as it was; better pictures; a board, not a sample. Layers: LINES and PICTURES — a new board and his pass. Greater Atlanta only (「先不做Seattle」).

**The screen**: nothing new. The `mark` and `compare` kinds of phase1433 stay in the worker, handed by nothing.

**The lines** (`area-script.ts`, the prompt): the voice is someone who has lived there explaining how the place fits together. EXPLAIN, DO NOT REPORT — a line says what could not be seen in the picture or guessed from outside; it never describes its photograph, reads out a report or strings places together (two places a line at most). AND EVERY LINE STANDS ON A FACT: ten to fourteen figures, every chapter at least one; one figure a line, or a pair / the ends of a range; no line that is only a mood, a question or advice. Line one is what an outsider gets wrong, with its two figures. Never "we" or "our". The note for too many figures is at fourteen.

**The pictures**: the tagger's mark could not tell them apart — all 34 of the film's were 0.90 or over. What differed was size: cut upright to fill a phone, the opening skyline (1616×1080) had 608 of its own pixels across a 1080 frame, and the homes of the Budget lines (1024×768 galleries) 432. `uprightWidth` / `isSoft` (under 700): a place offers its sharp photographs before its soft ones; the writer sees `(SOFT)` and takes one only where a place has no other, never under the first two lines, which are outside and by day; the film opens on the first named sight that has a sharp wide view by day (`areaOpenings`), and on the first sight's best as before only where none has.

**Tried first, nothing written** (Greater Atlanta): 14 lines, 191 words, 15 figures; opens on the skyline from Piedmont Park's terrace (4032×3024) in place of the Jackson Street Bridge at sunset; 27 of 34 photographs 1,000 pixels or more across, 4 soft (homes whose place has no other).

**Known**: the area's pool has no sharp daytime skyline from the sight research names first; most lent communities' home photographs are 1024 wide, so a Budget line can still show a soft one. Better opening material would be a new fetch (Commons has large skylines) — not done, to be put to the owner if the board's first pictures still fall short.

**Other levels**: a city's and a community's film do not measure sharpness; `uprightWidth` is exported for them.

## 2026-12-29 06:52 UTC — phase1437: a section's 15% is back as a mark to aim at — reached with more pictures first, then a little time over all of them, none past five seconds (`city.script` v4, `city.film.rules` v4)

**Owner** 2026-12-28, of phase1436 taking the 15% out: 「这条规则一定程度上平衡了几个部分 打下一个好的基础 不要删 有咩有别的解决方案 比如补照片不强求这个 可以上下浮动？」

**Found**: he is right. In the three films made without it Schools and Commute fell to 12–14% and Smyrna's Life rose to 45% (32% before). And the fault was not the share but how it was filled: all of a section's missing seconds went on the LAST picture of each line, so Woodstock High's one photograph stood for its line's six seconds and three more.

**Actions**
- `MIN_SECTION_SHARE`, `shortSections`, `sectionStretch` back. A section far short is now brought up to three seconds toward it, where before it was left alone.
- `fillStills` runs a second time for the sections short of it (`thinSections`): another good picture of a place a line already shows, sooner than for others.
- `buildCityFilm` gives the seconds half at a time, each line's last picture first, none past `HOLD_MAX_S` (5 s). What is still short stays short, a note.
- The prompt asks for about 15% again, two lines for Schools, Homes and Commute, and says it is a mark, not a floor.
- `refilled` of phase1436 stays.

**Tried, nothing written** (Woodstock, Smyrna, Hoschton, Canton): Schools and Commute at 13–16%, but Smyrna's Schools at 11% in one of two writings; no picture held past 5 s for the share. One line in each of three films still speaks 7.5 to 8.5 s over a school's only good photograph: that is the sentence, not the share, and no rule was added for it.

**Other levels**: an area's film is timed by the same code and gets the same; a community's has no such share.

**Next steps**: Woodstock v6, Decatur v3 and Smyrna v7, passed as made without the share, stay as they are. The 28 cities left, on his word.

## 2026-12-29 06:19 UTC — phase1436: a city's film is no longer padded — no section held longer to fill 15% of it, and a photograph taken out gives way to another good one of its place (`city.script` v3, `city.film.rules` v3)

**Owner** 2026-12-28, of the photographs held long in the nineteen films told again: 「有好照片，但是没有用，还是说根本就没有好照片？如果根本就找不到好的照片，那不要硬凑 不能用别的学校的照片」; to the three mends: 「可以」, 「不凑」, 「不用刻意添加这个规则 … 如果有合适的素材 你放进去给我看 我过 没有的话也不用刻意加死规则」.

**Measured** (reads only): 13 photographs held 8 s or more in 8 of the 19, and 4 home values over no home. Thirteen of the seventeen had no better photograph of the thing in the library; four had one lying unused, three of them in films where `plan` had taken a picture out for the people in it and put nothing back.

**Actions**
- The floor is gone: `MIN_SECTION_SHARE`, `shortSections`, `sectionStretch`, and the prompt's "Every section must be at least 15% … 2 each, of 14 words or more". It was room for a section's name on the card's bar (phase354), which the card has not drawn since phase1410. Schools, Homes and Commute are one or two lines.
- `refilled` (`city-plan.ts`): a photograph taken out for its people gives way to another good one of the same place, looked at in the same way; none where there is none.
- No rule was added about whose photograph goes under what, on his word.

**Tried first, nothing written**: Woodstock, Decatur and Smyrna by the new wording. Over 6 s: Woodstock 2 → 1 (9 → 6.3 s), Decatur 0 → 0, Smyrna 2 → 1 (9.5 → 8.3 s: Campbell High keeps one photograph and the writer still gave it fifteen words).

**Other levels**: an area's film is timed by the same `buildCityFilm`, so it is not stretched either; its prompt never asked for the 15%. A community's film never had the floor.

**Next steps**: the three opened as boards for his eye; then the 28 cities left, on his word. Films on show are not redone.

## 2026-12-29 04:03 UTC — phase1435: the next ten communities by sales: seven boards on /review, three stopped for want of their own photographs; what the review of them found

**Objective**: owner: 「做下10个 然后你再review」, on phase1431 as merged. Before it, of a check on lines about rent, dues and membership I had proposed: 「避免加不必要的死规则」, and whether what I had found of Sexton Woods was 「咬文嚼字 还是发现了系统性问题」. Counted, it was the former (rent in 2 of 582 films on show, dues in 11), and nothing was built.

**Actions**: `tour:batch … --board`, ranks 154 to 180, 03:06 to 03:58 UTC. On /review: Fairview Lake, Hidden Hills, Mundy Mill, Casteel, Peachtree Station, Dunwoody North, Brittany. Stopped by the floor of three (`OWN_PICTURES_LEAST`, its first use): Parkside at Grayson 1, Argonne Forest 2, The Enclave at Whitewater Creek 2; their photographs looked at, and it is so. Raintree Forest's line and Fact said "permanent residency" for "a permanent resident of Raintree Forest": both mended by hand.

**What was found**: a private home's pool or room plays as the community's own. By eye, on contact sheets of the 22 new boards: a back-yard pool in five (Hidden Hills, Peachtree Station, Brittany, Kingswood, Sherwood Forest), a home's room in four (Fairview Lake, Casteel, Preserve at Dove Creek, Sherwood Forest), eight films in all; a few are a judgment. The feed labels both `Pool`, and the tagger's words say "community swimming pool". `tag.elsewhere` asks only whether a picture is the town's.

**Not a fault**: no film of the seven says "address"; no community lost its photographs to the wait; three of seven say how far Atlanta is, 39% of the films on show do.

**Issues**: the floor is asked at `plan`, after Google's photographs are paid for.

**Next steps**: on his word, `tag.elsewhere` asks of a home's own pool or room too, tried first on these known photographs.

## 2026-12-29 02:50 UTC — phase1434: ten more cities' films told again from their Facts, a board each on /review; none passed

**Objective**: owner 2026-12-28, told that the photographs change with the lines (110 of 249 in the first nine): 「1 再跑10个review」.

**Actions**: the next ten by sales, `script,plan --no-seedance` on a re-telling run of the one on show, then `openBoard` (driver `batch/ten.sh` beside the first one's): Roswell v2, Decatur v2, Acworth v2, Gainesville v6, Dallas v4, Brookhaven v2, Lawrenceville v1, Hoschton v3, Smyrna v6, Loganville v6. 02:26 to 02:47 UTC, about two minutes each, no failure. Every line but one is new; 139 of the 279 photographs were not in the film on show; eight of the ten open on another photograph.

**Seen on the boards, told to him, nothing changed**
- Hoschton 18 is a news poster with its headline ("WJMS awarded…"). Map pins are drawn on Acworth 13, Dallas 16, Hoschton 9 and 11.
- The same picture twice: Acworth 1 and 9 (two rows of one photograph), Loganville 20 and 24.
- Loganville 7 is a pond under Loganville High School's line, 8.5 s; Lawrenceville 8, a stone tower filed under Central Gwinnett High School, may be another place.
- Roswell's SAT card prints the state's 509 large over Roswell High, whose own is 538.
- A home value over what is no home: Decatur (the courthouse), Lawrenceville (the seminary), Smyrna (a park). `script` notes these and does not act on them.
- Lawrenceville's line 8 says "take the kids swimming".

**Next steps**: his pass of the ten, and of Conyers v6 and Woodstock v5. The other 28 wait for his word.

## 2026-12-29 02:40 UTC — phase1433: the demo cut — Greater Atlanta told Codex's second way, from a trial run

**Actions**: reference checkout pulled, the nine workers restarted by `render-drain`. `design/trial-b.mts`: a copy of the retelling run `e2aef11e` as trial run `05cf39bf` (`step_results.trial`, dated 2026-09-01 so that no step takes it for the area's newest; no `assemble`/`generate` result carried), Codex's fourteen lines over the film's 34 photographs in their order (checked: the same ids, the same order), the lines timed by `buildCityFilm`, each shot's engine and move the ones it had, and the marks put on by line and photograph. Then `--steps generate,assemble --off-air`: cut `ab104c98` (Stream `8128807c07a7d2ed2ac98a86f79f0aa5`), 103.6 s where the film before it ran 114. Eight frames looked at: marks with their arrows, the price comparison whole over two lines. The trial's `content_stamps` rows deleted.

**Known of the demo**: the lines are Codex's as written, not yet held against sources (the two prices are the film's own, Zillow November 2026). Line 5 (a Decatur address and its schools) is over photographs of Decatur, Forsyth and a Gwinnett high school — the pictures were chosen for another line. `generate` rendered clips anew at the new lengths (the photographs' clip rows are shared; the cuts already made are not touched by it). The comparison is faint over a pale house front.

**Next steps**: the owner's look. Greater Seattle is not made (「先不做Seattle」).

## 2026-12-29 02:33 UTC — phase1433: the worker draws a place mark and one comparison — for a demo of Greater Atlanta told Codex's second way

**Objective**: the owner on `/demos/area-film-design-v1`: 「b」, 「给我出个Atlanta的demo 先不做Seattle」 — telling B ("how Atlanta fits together": a local explaining it, two prices only) with the screen it was paired with. A demo first: one real cut of Greater Atlanta from a TRIAL copy of its run, Codex's fourteen lines as written, over the film's own photographs. The script's prompt is not changed until he has seen it.

**Actions** (`scripts/render-worker/callouts.py`, tests): two kinds the worker draws when it is handed them, and nothing hands them yet.
- `mark` — a place's name, a line under it (where it lies, or "Rail"), an arrow by bearing, north up; or a few words alone. A third the weight of a figure's card: 4.8% of the width, no rule, no rise, a soft dark edge under the letters since it has no card to sit on. It fades in where it stands.
- `compare` — what is measured, a place and its figure a row (figure at the right), the credit. It arrives whole.
- `held` on either: the clip before carried it, so it is whole from the first frame and two marks change in place with the crossfade.

**Not done here**: the film schema and the script know neither kind; the demo's cards are put on the trial run's shots by hand (`~/.config/percho/session-notes/area-card-2026-12-28/design/`). If he takes this telling: `area.script` written anew, the two kinds in `cityFilmCalloutSchema`, the cards by rule.

## 2026-12-29 01:39 UTC — phase1432: the owner on the two retold area films: 「不是很好 你再让codex设计设计」 — Codex's diagnosis and two designs (`/demos/area-film-design-v1`)

**Objective**: he did not say which part. Codex was given everything (his words at each turn, both films' lines and cards as cut, Greater Atlanta's photographs line by line, how the card is drawn) and asked to diagnose first, then design the telling twice and the screen twice, each telling as a full Atlanta narration over the same photographs. Brief and answer: `~/.config/percho/session-notes/area-card-2026-12-28/design/codex-design-prompt.txt`, `codex-design.md`. Nothing written; no film touched.

**What it says**: fewer figures did not change the TELLING — with the numbers out, the lines are a list of place names ("from … through … to …" is still a table row read aloud); the photographs show life and the narration reports (employment by industry) or describes what the picture already shows; forty seconds pass before anything is felt, and the film opens on a statistic. Two tellings: A "a week in Atlanta" (second person, no statistic at all, a few short phrases on screen), B "how Atlanta fits together" (a local explaining it: the Perimeter, downtowns of their own, why a job's address decides the search; two prices only, as one comparison). Two screens: a rare short phrase set in the picture; or a light place-and-direction mark, with the film's one price comparison arriving whole, once. Its pick: B with the place mark. Also: both cuts run over length (130 s, 122 s for a 110 s film).

**Next steps**: the owner's choice. Either telling is a new `area.script` version and a new on-screen element in the worker; tried on the two areas with nothing written before any cut.

## 2026-12-29 01:37 UTC — phase1431: a new film's own photographs are waited for, it is begun with three at least, and where it sits is told without its address; the first five new communities told again

**Objective**: owner, on my review of the first five new boards: of "Your address says X, but you're in Y" in four of five, 「修」; of a school past seven miles that no picture shows going unnamed, 「不是个问题吗 7英里已经很远了」 (left as it is); of a floor on a community's own pictures, 「3张」. Part: the board and the lines; layer: pictures and lines.

**Actions**
- `whereFacts` (`tour-steps/opening-where.ts`): the city and county a community is in (`insideOf`, tested) and the miles; no more "the city in its address" or "outside X's city limits". No word of the prompt changed.
- `plan`: a new film with fewer than three usable pictures of the community itself (`OWN_PICTURES_LEAST`) stops as `no_community_footage`, before its facts are looked up. A send-back, a fill, and a community the owner let have a film without are not asked.
- `settleEnhancements` (`run-community-tour.ts`): the community's own places are waited for whatever `photos` listed; a read that failed is no longer taken for "nothing pending".

**What was found**: I had told the owner Raintree Forest held one usable picture of its own and 37 too low in resolution. Wrong: `tag` waited only for the places `photos` had listed, and `ingest` and `listings` make the community's own places after it. Its Google photographs were all held already, so nothing was waited for, and 34 photographs were measured before they were enlarged. Planned again it has six of its own among 24 pictures. The others lost few: Traditions 4, Lake Arrowhead 2, Chestatee 1, The Georgia Club 1.

**The five**: Lake Arrowhead, Traditions, Aria and Sexton Woods told again over the same pictures in the same order; Raintree Forest planned again and told. None says "address". The floor has stopped nobody yet: it is held by typecheck, not by a run.

**Issues**: Raintree's first three lines are its membership and the pool's wristbands: its Facts hold nothing good of the community itself, only of two parks. Traditions says Jefferson, Georgia, and no distance.

**Other levels** (§11.6): a city's and an area's film do not use `whereFacts` or the floor; the wait is the community's own places only.

**Next steps**: his look at the five. The ten of the other batch hold lines by the old wording of where they sit: told again before he reads them, on his word.

## 2026-12-29 01:28 UTC — phase1430.2: Kennesaw's board ended by the rules as they are; the thirteen sentences are not written, on the owner's word

**Owner**, of the thirteen (`/demos/place-sentences-v2`): 「有增加内容，但是看上去也没有很强的说服力」, and whether the prompt broke a rule or is only flexible; then 「收尾」 to: the thirteen not written, the prompt as it is, Kennesaw ended.

**Measured** (nothing written): the 58 places with an empty sentence asked three times more by the same prompt with what is on file. Empty all three times 25, sometimes 15, written all three 18. So the prompt broke no rule: "if all you could say is what its kind already says, answer with an empty string" is ours (phase1344), not the owner's, and what counts as that is the model's to judge. Why the batch left the 18 empty is not known: its answers were not kept.

**Actions**: `city:around kennesaw-ga --notes` (Big Shanty Elementary: "Public school, grades 3 to 5"; its two new shops empty, nothing known of them), then the board's `live` asked again with its own cut named: v4 is at `show`, `12a94cd6` on show.

**Next steps**: Conyers v6 and Woodstock v5 wait on /review. The 38 cities not begun wait for his word.

## 2026-12-29 01:11 UTC — phase1429: the two area films told again over their own photographs — cut, off air

**Actions**: `pnpm tour <area> --area --run <id> --steps script,plan,generate,assemble --keep-photos --off-air` for both (the cut run is carried to a re-telling run by the command itself). Greater Atlanta: run `e2aef11e`, cut `8a9746f8` (Stream `9bed4f96b91b68e4c2869134262e0e9d`), 7 figures on 6 cards. Greater Seattle: run `a8a86d3f`, cut `7bea98f5` (Stream `78f4e1768657a04a24e8f4bf77c0db5c`), 10 figures on 8 cards. Each cut's 34 photographs read against the plan it was told from: the same, in the same order. Both dated off air; `metro_areas.status` unchanged.

**Issues**: the script's note "a figure the facts do not hold" still fires on rounded figures (6.5 for 6,482,182; 230000 for a Zillow value) — a note only, known since phase1407, not mended here.

**Next steps**: the owner's look at the two cuts; then the area's card and page (the server half first), and the films on show on his word.

## 2026-12-29 01:02 UTC — phase1430: what stopped the cities' films is mended — a clip that would not be bought is not counted, a place with nothing to say does not hold a board, a place just added and a school get their line, and the board says why it stopped

**Objective**: owner 2026-12-28, of the four in phase1428: 「按照你的建议修」.

**Actions**
- `onlyMadeSeedance` (`lib/cities/film.ts`), read by `script` and `plan` for a script the pipeline wrote: a new Seedance ask is a photo from the start, only a made clip counts toward the three, a fourth plays as its photo. Woodstock's draft, timed again with nothing written: from "4 shots play as Seedance" to no problem, 27 shots, one clip.
- `cityPageGaps`: a place whose `pois.note` is `''` (asked, nothing worth saying) is a note; one never asked for still holds the page. `film:review live` reads which is which.
- `city:around`: a place added in the same run is asked for with the rest (it was missed since phase1344); a school with no line gets its grades from `k12_schools` by `gradesLine` ("Public school, grades 3 to 5"), matched by its name and its city; one not on the list is left empty.
- `whyStopped` (`lib/review/mac.ts`, out of `mac-report`): the board says the page's own gaps, not the last line printed.
- `/demos/place-sentences-v2`: the thirteen new sentences beside today's blanks. Not written to the database: his look first.

**Decisions**
- No prompt changed. Asked again as it stands, the prompt wrote all ten that the batch of phase1344 had left empty, twice over: why the batch left them is not known.
- `same` wordings of `city.film.rules` v2 and `around.notes` v1, not new versions: the render already played such a shot as a photo, and the sentence's ask is the same.
- Other levels: an area's film is planned by the same `city-plan`, so it has the Seedance rule. A community's plan has its own quota and its page has no such gate: neither was touched.
- The script's prompt still offers "at most 3" Seedance shots. An ask now changes nothing; taking the words out changes the prompt and wants a trial first.

**Issues**
- Boards passed at 00:48 UTC, before this was on main: Atlanta, Braselton, Calhoun, Dacula and Marietta are on show with their boards at `live` for the same reason as Kennesaw's; Canton's ended by itself; Conyers' was sent back and is v6 on /review.
- `rank.test.ts` fails its 400 ms while the Mac renders (load 90) and passes when it does not.

**After the merge** (`20ce404b6`)
- The reference checkout pulled and `mac-report` started again. `city:around --notes` run for Dacula, Marietta and Atlanta: eight schools have their grades; thirteen of Atlanta's have a name the state's list writes otherwise ("Barack & Michelle Obama Academy") or does not hold, and were left empty, as was Ryan's Gun & Pawn, of which nothing is known. The page check then held nothing in the five, and their boards were asked `live` again and ended at `show`.
- **My mistake**: that command, with no cut named, puts the newest cut that is off air on show. Braselton and Dacula each had a trial's cut off air (the second round, which the owner had watched), and those went on show from 01:08:12 to 01:10:09 UTC, when I put them back off air; the passed cuts (`bc0ce6f8`, `e94aa665`) are on show, checked in the database. "Try again" on /review asks the same command: Kennesaw's and Conyers' trials would have gone the same way. A board's `live` now names its own cut, and one that is on show already only has its page looked at.
- A school of one grade read "grades 6 to 6" (Marietta Sixth Grade Academy): `gradesLine` says "grade 6 only", and the row is put right.
- Woodstock's draft planned as it was written: 26 shots, one picture left out for the people in it; its board waits on /review.

**Next steps**: the thirteen written on his word, then Kennesaw's board ended. The batch stays stopped.

## 2026-12-29 00:56 UTC — phase1429: an area film says ten figures at most, never a run of places each with its number (`area.script` v5); a film can be told again over the photographs it has (`--keep-photos`)

**Objective**: the owner on `/demos/area-figures-v1`: the lines' direction and density 「可以」; the card 「如果一句没有三个数字 卡片感觉不用变」 — the card stays as it is drawn, none of the three drawings is built. Layer: LINES (the script's prompt). The two films are told again over the same photographs: no picture changes, no new board.

**Actions**:
- `area-script.ts`, the prompt: "It is a film, not a table" — ten figures at most; a line says one figure, or two heard as one thing (a pair set against each other, the two ends of a range, which are ONE card: `$230K–$740K`); never three, never a place a number; at least four lines with none. Budget is the spread and then the middle; property tax its range across the counties; the highest districts share one figure; the work and the summer one figure each. `area.script` v5 (`f1ec502`).
- `keepPhotos` (`pnpm tour <area> --area --run <id> --steps script,plan,generate,assemble --keep-photos --off-air`): the writer is given the prompt and, after it, each line's photographs in order with the place each shows (`keptPhotographs`), and writes every line FOR its photographs. Whatever comes back, the film's pictures and chapters are its own (`overKeptPhotographs`); a draft of another count of lines is asked again. `area.film.rules` v3 gets a `same` row: a film made new is planned as before.
- A note, never a refusal, when more than ten figures are said; a temperature a count is of ("days reach 90°F") is not counted.

**Tried first, nothing written** (both areas, over their own photographs): 14 lines each, 189 and 192 words; Greater Seattle 9 figures, Greater Atlanta 10; every line names what its photographs show. The property tax that differed in phase1427's trial was that trial's own — it read an older research file; from the run's research it is the film's $3,300–$4,500.

**Other levels**: a city's film is not touched; its prompt asks for figures its own way.

**What is left of phase1424**: a line now holds two figures at most, so the list card is a pair at most (the area and its core city; two taxes). It stays in the code for those.

**Next steps**: the two films told again by the command above, off air; links to the owner.

## 2026-12-29 00:45 UTC — phase1428: demo — the sentence under a place, before and now, for the 61 places that have none (`/demos/place-sentences-v1`); why Woodstock's plan and Kennesaw's board stopped; nothing changed

**Objective**: owner 2026-12-28: 「用最新的规则做city好像卡住了 查查原因」, then of Kennesaw's page check 「是regression吗」, 「修之前给我看之前好的 和现在"坏的"对比」, 「给我看网页上review的那种对比 我不知道这个问题是不是一个真的问题」.

**Found** (reads only)
- **Woodstock** (corrects phase1423's entry): one of the four photographs has a ready Seedance clip (`62016a46`), not four. The other three were asked for new by the writer (`seedance: true`; one of them failed on 2026-12-14). A city's render runs with `--no-seedance` and would play those three as Ken Burns, but `buildCityFilm` counts them before that, and `plan` refuses. The script's prompt still offers "at most 3" and does not say which photographs hold a clip already.
- **Kennesaw**: a regression of phase1344 against the gate of phase964. Since phase1344 an empty `pois.note` is an answer, a school is not asked, and a place `--fill` has just added is missed (`near` is read before it is added; the old code wrote its line as it was added). The gate counts all three. Kennesaw is the first city passed since.
- The board shows `incrementalCache missing` because `mac-report`'s `failure` falls to the output's last line, and a caught warning of phase1338 is that line.
- On the 55 cities of the batch's list: 61 places without a sentence on 32 of them; 58 empty, 3 never asked. 22 of the 38 cities not begun have at least one, and so do two of the seven waiting boards (Calhoun, Braselton).
- `schoolNote` (phase1226) cuts "for college" out of "prepares teenage students for college, trade careers": the line reads broken on Kennesaw Mountain High. How many others: not counted.

**Actions**: the page: each place's card before (`notes-before-v2.json`) and now, in four groups by my own reading: 10 had something to say, 3 never asked, 4 old lines do not match the place, 44 said little more than its kind or address.

**Next steps**: his word on whether it is worth mending, and on the gate letting a deliberate empty through; then Woodstock's count.

## 2026-12-29 00:40 UTC — phase1427: the two area films cut with one card a line; the owner: too many figures, the card top-heavy — demo of fewer figures and three card drawings (`/demos/area-figures-v1`)

**Done first**: the reference checkout pulled to main and the nine render workers restarted by `render-drain` (phase1418's wider label and phase1424's list card). The two films' plans were given one card a line by `oneCardALine` — cards only, a check that nothing else of a shot changed, each plan saved before (`~/.config/percho/session-notes/area-card-2026-12-28/held/`) — and cut again off air: Greater Atlanta `19992756` (29 cards → 10), Greater Seattle `512787ab` (31 → 11). Frames of Atlanta's cut looked at: the list arrives once, stays, a row a picture.

**The owner, of the cuts**: 「太多数字了 像是罗列facts的感觉 … 尤其是按照片区一个一个出数字 不好」 and 「数字卡片再设计一下 感觉title小 数字大 头重脚轻？ 整体要再小一点？」. The list card thinned the cards, not the figures: the SCRIPT's own rules ask for them — a home's price at three levels each with its cities, property tax county by county, a figure a district.

**Tried, nothing written** (Codex, both areas, the prompt edited in the working tree only — kept as `design/fewer-figures-prompt.patch`): ten figures a film at most, a line says one figure or the two ends of a range (one card), never a run of places each with its number, at least four lines with none. Atlanta 26 figures → 11, Seattle 28 → 9, both still 14 lines and ~190 words. Known: the trial's Atlanta property tax ($2,700–$4,000) is not the film's ($3,300–$4,500) — to be traced before any retelling.

**The card three ways** (`design/make.py`): A two thirds the size, B what it is first and the figure under it, C the figure and its words on one row.

**Next steps**: his word on the lines' direction and on A/B/C. Then `area.script` v5 and the worker's card; the two films told again over the same photographs (`retell`'s layer: lines and voice, no new board), quoted before it is run. If a line never holds three figures the list card of phase1424 has little left to do — say so then.

## 2026-12-29 00:27 UTC — phase1426: a view over an in-town neighborhood with the skyline behind it is the neighborhood's own (`tag.elsewhere`); the first new communities are boards on /review

**Objective**: mend what the session of phase1425 found of phase1419: of 35 photographs `tag.elsewhere` sent away in six communities, ten were the community's own, eight of them aerials with Atlanta's towers behind. By the count of phase1419, 356 of the 1,300 waiting are in town.

**Cause**: the ask named "a city skyline" among the different places and "whatever stands in the background" two lines down; the list won.

**Actions**: what is the town's is a closed list now and everything else is the community's, a view over its homes with the skyline behind it said by name. Tried on every photograph whose answer is known (`elsewhere-trial2.mts` in the session notes of phase1419, twice the same): 16 of 16 of another place found, 0 of 48 of the community's own sent away, the ten down to two (two signs that name Zoo Atlanta), 24 of the other 25 (the one missed, a county park's sign, is caught by its name, `namesOtherPlace`). A first mend with the list left open took a mountain and a ball field for other places. Still version 1: the wording it takes the place of stood for an hour, and what it had answered is cleared, to be asked again.

**The first new communities**: Lake Arrowhead (#14 by sales; 26 pictures, 89 s), Traditions of Braselton (#21; 19, 67 s), Aria (#83; 26, 90 s) and Sexton Woods (#108, in town; 26, 89 s) are boards v1 on /review; each opens on itself, its schools together and named, where it sits said early, no line sent back at the end. Planned before this mend: a photograph of theirs with the skyline behind may have been passed over. Dacula Bluff (drawn at random deep in the list, #1622) stopped at its plan with no picture of its own: its six listing photographs are aerials of single homes with pins. Raintree Forest (#1413) is taken in its place.

**Learnings**: a community's own photographs cannot be judged by their count alone; under about ten, look before Maps is paid. A waiting loop of mine asked `pgrep -f` for words its own command held, and waited for itself.

**Next steps**: his answers on the five.

## 2026-12-29 00:24 UTC — phase1420: all research is version 1; a new community film made with its photographs chosen first, tried on six

**Objective**: owner 2026-12-28, shown 1,861 of 1,911 researched communities as "older": 「如果片子里的地方基本没啥变化 你从系统里应该不区分旧版和新版 都是v1」, and in another thread the same day 「调研全部归成v1」. Then, of how a new film is made: 「我觉得还是先选照片好 … 根据旁白选照片会局限照片并且可能选不到合适的」, 「你查查新community的逻辑是怎么样的」. Part: the records of research; the second is a reading.

**Actions**
- `lib/ai/research-versions.ts`: the thirteen wordings before the last are wordings of version 1 (`same`), and nothing stands before it. `20261229010000` moves the stamps of all three levels from 0 to 1: 1,861 communities and ten cities; no metro area stood on 0. `was` keeps the number each had.
- Of 7 against 8 the film's places were measured the same (57% of the places on file given back, 53% by asking 7 twice, phase1364). 4 and 6 let chains into a film and were not measured so; they are version 1 on his word, not on a measure.

**How a new film is made today** (read from `plan.ts`): code picks the places, nearest and best; the writer is given every strong picture of them as a text description, writes the lines and names the pictures for each. It never sees a picture. Code adds one where a still is held long.

**Tried, nothing written** (six communities as if none had a film; the plan's old cut path, then `retell` with the pictures by kind)
- Script first: 25.5 pictures, 84 s, 42% of lines under ten words. Pictures first: 18, 64 s, 14%. On show: 24.5, 84 s, 10%.
- The lines come right by the retelling's prompt. The old cut's budgets make a thin film and choose poorly (a parked car for a restaurant): the pictures need the told film's own room.
- A fault of script first: a line with no words hands its pictures to the line before, so "tacos or a burger at Dakota Blue" ran over two schools.

**Tried again on phase1419 as merged** (owner: 「用最新的方案 测试」; the same six, main `51a0e3597`, nothing written, a photograph's readings kept in memory)
- 24.2 pictures, 84 s, 7% of lines under ten words, where it sits in the first line of all six, no warnings. Every film opens on the community itself. Of the community itself 5.8 pictures against 8.2 on show.
- `tag.elsewhere` sent away 35 photographs of the six; looked at one by one, 25 right and 10 the community's own: eight aerials of in-town neighborhoods with the skyline behind ("city skyline"), two of the Historic Grant Park sign. Told to phase1419's session, whose code it is; to be mended before in-town communities are begun in a batch (356 of the 1,300).

**Decisions**: not built here. Another session builds it (phase1419) and has these figures. Branch `phase1416/new-films-where`, which gave the told prompt the map's facts on where a community sits, is **abandoned, never merge**: the retelling's prompt has them, and new films are to be told by it.

**Merged** on his word (「调研全部算 v1 合并」); the stamps moved by `pnpm db:push` after it.

**Next steps**: ten new communities to boards, on his word (「开始跑10个」): the next entry.

## 2026-12-29 00:11 UTC — phase1425: demo — phase1419 as merged, tested on six communities beside their films on show (`/demos/new-films-test-v1`); nothing changed

**Objective**: owner 2026-12-28, of new films with their photographs chosen first: 「用最新的方案 测试」.

**Actions**: the plan step of main `51a0e3597` run on six communities as if none had a film, every write swallowed, a photograph's readings kept in memory. The page has each film's lines over their photographs, new beside on show, and the 35 photographs `tag.elsewhere` sent away. Small copies in `demo-assets/new-films-test-v1/`.

**What it shows**: 24.2 pictures (on show 24.5), 84 s (84), 7% of lines under ten words (10%), where it sits in the first line of six of six, every film opening on the community itself. Of the community itself 5.8 pictures against 8.2.

**Issues**: `tag.elsewhere` was wrong of 10 of the 35: eight aerials of in-town neighborhoods with the skyline behind, two of the Historic Grant Park sign. Told to phase1419's session. A line of Fox Hills tells a neighbor's story, in the film on show too.

**Next steps**: `tag.elsewhere` mended before in-town communities are begun in a batch (356 of the 1,300); his look at the page.

## 2026-12-28 23:58 UTC — phase1424: an area film has one card a line — a line's figures are a list that arrives once and stays (`area.film.rules` v3, `area.script` v4)

**Objective**: the owner on the sample of phase1421 (`/demos/card-list-v1`): 「逐行出」 — one card a line, its rows arriving as each figure is said. Layer: the film's RULES (how its cards are drawn) and one sentence of the script's prompt; no line, photograph or research is touched.

**Actions**:
- `apps/web/lib/cities/held-cards.ts` (new, with tests) — `oneCardALine(shots, lines)`: a card with no digit in it (a part's name) is not drawn; a line's one figure is the card it was; two or more are a `list` on every clip of the line from the first figure's on, each with the rows up before the clip (`up`) and by its end (`to`). `listOf` says once what the rows' labels share at either end ("Tacoma · typical home" → "Typical home" over "Tacoma") and names a publisher once.
- The SCRIPT is unchanged in shape: a line's shots still carry a `stat` each, in the order said, so a send-back spreads them as before (`cardsOver`). The list is made where the film's shots are: `buildCityFilm` and `reorderedCityFilm`, when the film says `cards: 'line'` (new, optional, in `cityProfileSchema.film`); `area-script.ts` writes it on every area film.
- `scripts/render-worker/callouts.py` — `_list_block`: heading, rule, rows (label beside the figure where all fit, under it where one does not, a second row of words where the block has room), credit. Rows before `up` are drawn from the clip's first frame, so the block stands still through the crossfade; the rest arrive once the clip settles. Tests: a later clip's first frame equals the earlier clip's held frame; the longest list stays in the band.
- The prompt's card rules: the card that named a part of the area is gone ("A card is a figure"), and cards of one line that measure one thing end in the same words. `area.script` v4 (`c8fbc14`), `area.film.rules` v3.
- /review prints under a photograph the figure it brings on (`cardWords`).

**Tried first, nothing written**: the rule over the two films' stored plans — Greater Atlanta 29 cards → 10, Greater Seattle 31 → 11; every card of both drawn to a sheet and looked at (`~/.config/percho/session-notes/area-card-2026-12-28/held/`).

**Other levels**: a city's film does not have this — its `film.cards` is unset and each figure stays on its photograph. The rule is one module; switching a city's film to it is one field, on the owner's word.

**Known**: three long labels that share nothing (Seattle's jobs line) are cut with "…" rather than let the block climb over the picture. The writer is now asked to end like cards alike, which shortens them in films written from here on.

**Next steps**: the two films cut again (this and phase1418's wider label) once the render workers run this code — they take it on a restart, and another thread's batch of city films is rendering.

## 2026-12-28 23:47 UTC — phase1423: the batch of cities' films stopped, on the owner's word; where it stands

**Objective**: owner 2026-12-28, of the batch begun in phase1422: 「先别批量跑」.

**State**: nothing of it is running. The job had ended by itself at 23:39 UTC, at its first failure, and taken its plist away (`launchctl list` holds no `com.percho.city-facts-films`; no `pnpm tour` of it is left). `batch/STOP` is set in `~/.config/percho/session-notes/city-research-review-2026-12-28/`, so the driver does nothing if it is started; it is not to be started again without his word.
- Eight cities were written and planned before it stopped: Calhoun, Kennesaw, Braselton, Conyers, Dacula (the four he watched, and Calhoun for its photograph), then Atlanta, Canton, Marietta by sales. Seven boards wait on /review (Calhoun v3, Braselton v3, Conyers v5, Dacula v3, Atlanta v2, Canton v2, Marietta v4): each film on show plays on until its board is passed, and none has been. Kennesaw's is on show (cut `12a94cd6`), its board at `live` with the page check's error (phase1422).
- **Where it stopped — Woodstock**: the script was written (15 lines, 27 shots) and `plan` refused it: "4 shots play as Seedance — a film has at most 3 (photos with a cached clip count)". Four of the photographs the writer chose have a Seedance clip made already, and a made clip counts toward the three. Its re-telling run `9fdf7174…` holds the draft and no plan; no board. Not looked into further.
- The other 39 of the 47 are untouched.

**Left as they are, his word awaited on each**: the seven waiting boards (closed, or kept for him to look at); Kennesaw's board and the page gate; Woodstock; the eight trial runs and cuts of the two rounds; whether and how the rest are told again. ws6 released.

## 2026-12-28 23:45 UTC — phase1419: a new community film's photographs are settled first, then its lines, by the same prompt as the films on show (`pictures.pick` v1, `tag.elsewhere` v1, `plan.rules` v2; `lines.told` ends)

**Objective**: owner 2026-12-28, before the communities with no film are begun: 「有没有什么需要改的？」. Of the five things I named, 「都改」; of in-town neighbourhoods, 「统一 全部和在线的统一」; and 「新的先选照片 再根据照片写旁白 还是反过来？」. Then five new communities to /review for him.

**What was found** (read only). 1,300 communities hold research and no film; one of them has Facts (the drafts were deleted on his word on the 27th; the `facts` step asks each on its way to a board). What he had passed for the films on show was the retelling, and a new film did not come out of it: its writer chose the pictures as it wrote. On the 49 films made from nothing on the 27th: schools in two places or more in 14 of 45, food in 15 of 44, a first line of more than two sentences in 18; six of the fifty showed the town as the community. A told film sent back had its changed sections written by the oldest prompt.

**Actions** (part: the board, the lines; layer: pictures)
- `tellFilm` (`tour-steps/plan.ts`): pictures chosen by an ask of their own (`tour-orchestrator/pick-pictures.ts`), then the places shown are looked up and no others, then `tellOver` (`tour-steps/retell.ts`) — the retelling's own core — puts them together by kind and writes the lines. A new film is marked `retold`, so a send-back swaps the marked pictures and tells it again, as the films on show.
- The four choosing rules of phase1372 in the pool (`plainest`): of a place with three better ones, the upright, the rooms and the dark ones are not offered; eight of a place are offered where it was three. By `ai_tags.view` where a photograph has one (the cities' reading), else by the tagger's category and words.
- `lib/poi/elsewhere.ts` + `tour-steps/elsewhere.ts`: one question of each photograph that came with a home for sale and could play as the community itself, kept on it (`ai_tags.elsewhere`).
- In town: the Saturday, the first month and the walk are gone (each was an order of the pictures); what stays is that only what can be reached on foot is shown. `isPlainNeighborhood` goes by `film_targets.row_id` too: 356 of the 1,300 are in town, `community_id` alone found 211.
- `retellPrompt` word for word as it was (key `54c93d5` with the old samples); one case added, a community no picture shows, carried over from the script.
- Gone with their tests: the told script's prompt and reader, the three in-town tellings, `whereItSits` (a film told by the retelling is placed off the map, whatever its research). The session of phase1416 dropped its own branch for this one.

**Tried** (`~/.config/percho/session-notes/new-films-2026-12-28/`, nothing of a film written): eight of the fifty planned again from the photographs the library holds. Each beside its script-first film of the 27th and the film on show:

| | new | 27th | on show |
|---|---|---|---|
| pictures | 24.0 | 24.1 | 26.0 |
| of the community itself | 6.5 | 10.5 | 8.8 |
| seconds | 83 | 80 | 83 |
| runs of one kind / kinds | 5.6 / 5.6 | 7.5 / 5.0 | 6.6 / 5.8 |
| lines under ten words, a film | 0.8 | 3.1 | 0.9 |

The other session tried it on six more by the old cut's budgets: lines as good, films thin (18 pictures). `elsewhere`: 16 of 16 known, 0 of 48 of the community's own, twice; on photographs nobody had sorted, 96 of Arden on Lanier's 118 — twenty-four looked at, all of them Cumming's centre and its surroundings. A send-back run dry on Garden Hills: two marked pictures gone, the other 26 kept, told again.

**Issues**: my trial driver read the first save of a run, which carries the old film; the first five trials showed the 27th's films as new. Found on the contact sheet, run again.

**Decisions**: photographs first, where he had asked which it is: it is what the films on show are, he had said to unify, and the trials bear it out. Fewer pictures of the community itself is the town's photographs gone, not a rule. `plan.rules` is version 2: the films on show read as behind it on /review, which is a reading and no order.

**Other levels** (§11.6): a city and a metro area write a script that names its photographs; not touched.

**Remaining**: the free router answers one caller at a time, so communities planned side by side may be told miles in a straight line. One community in ten has no listing photograph of its own (12 of 120 sampled); to be checked, for nothing, before Maps is paid for a batch.

**Next steps**: five new communities on /review for him.

## 2026-12-28 23:36 UTC — phase1422: the cities' films told again from their Facts — the batch begun under launchd, Calhoun first; Kennesaw on show, and its pass stopped at the page check after it

**Objective**: owner 2026-12-28: 「四部 可以 | 47部 做 | 调研v3 合 | Calhoun 那张 撤」 (phase1403 is the merge: main `3dddcbabe`).

**Done**
- The reference checkout pulled to `3dddcbabe` and `com.percho.mac-report` started again (23:17 UTC; no board was in work), so that a pass renders by the merged code.
- Calhoun's opening photograph, `poi_photos` `a9de6905…` ("Sacred Heart from Calhoun Expressway", Augusta), refused for every film as a reviewer's "Not this place" is (`status`, `rejection_reason`, `reviewed_by`, `reviewed_at`), on his word. Calhoun told again first: its new plan does not hold it and opens on a street of downtown Calhoun (Commons, "U.S. Route 41, Calhoun GA"); board v3 waits on /review. The film on show plays the old opening until that board is passed.
- The four films he passed: each trial's draft given back to `script` (`--draft`) on a re-telling run of its own, then that run's draft made the trial's film exactly and planned again (the script step run on a draft fills its pictures a second time: Kennesaw came back with one picture of thirty changed) — lines, photographs and durations the same as he watched in all four; Conyers' camera moves differ on some shots. Boards opened for the four.
- The batch: `com.percho.city-facts-films` (launchd, one shot, from `Percho-ws6` held at `3dddcbabe`; driver and results in `~/.config/percho/session-notes/city-research-review-2026-12-28/batch/`: `run.sh`, `results.jsonl`, `run.log`): the 47 films the pipeline wrote, by `film_targets` rank, `pnpm tour <slug> --city --run <the run on show> --steps script,plan --no-seedance` and then `openBoard` with a note; resumable, stops at the first failure, and takes its own plist away when it ends (the reporter starts again whatever launchd service has ended). About three and a half minutes a city. Seven boards open as this is written (Calhoun, the four, Atlanta, Canton).

**Issue — stopped at the first failure, shown to the owner**
- Kennesaw's board passed in his name (the film he watched). The render went through: the cut `12a94cd6` is ready and on show, the city's row holds the new script with its seven lines' facts. Then `film:review live` ended non-zero and the board stays `live` with an error: **"page after the film NOT whole — highlights without a sentence: Kennesaw Marketplace, Exotic Envy Reptiles 2, Stitch Revivals, Publix Super Market at Barrett Parkway, Big Shanty Elementary School"**. (What the board and the command kept is the last line of the log, a caught warning of `unstable_cache` outside Next: not the cause.)
- Not the film's doing: the gate of phase964 counts every place the page lists with no sentence, and the notes step (`city-around.ts`, since phase1344) writes none for a school, none for a place whose `note` is `''` (asked before and refused by its rules: two here), and found "0 without one" for the two the fill had just added. The page was not whole before the pass either. Any city whose page stands so will end its pass the same way: film on show, board left at `live`.
- So the other three boards of the four were NOT passed; they wait on /review with the rest.

**Decisions**: the gate is his rule (2026-12-12: 「保证以后上线的同时这部分也要完成」) and the sentences are the page's part, another layer than this work: neither was changed. The batch of scripts and boards goes on, since nothing in it failed.

**Next steps**: his word on the page gate for a re-telling of a city already on show (hold the board, or let it through and list the gaps) and on who mends the sentences; then Kennesaw's board asked `live` again, and the three passed. The eight trial runs and cuts (`trials.json`, `trials2.json`) are still there, off air, to be taken down on his word. When the batch ends: its last line in `run.log`, `ws release` of ws6.

## 2026-12-28 23:36 UTC — phase1421: demo — one card a line, listing its figures and staying up (`/demos/card-list-v1`); what he meant was the cards, not the subtitles

**Objective**: I had read 「每句话都字幕视觉疲劳」 as the subtitles and drawn four ways with them. Owner: 「我不是说字幕 我说的是数字卡片 每个照片都蹦出来一个」, and of subtitles 「字幕是用户选择 要永远尊重选择」 — they are not touched. The card's figures: 「B - 要用统一风格的卡片 和city community一样」. Cut the two films again for the wider label: 「要」. Of three ways to thin the cards (a line's main figure only; one card a line that lists its figures and stays; cards in Budget and Costs alone): 「给我出2的demo」.

**Why there were so many**: "EVERY figure a line says gets a card" is the area script's own rule since phase1271 (his 2026-12-25 「显示的数字以及文字不够多 没有跟上旁白介绍的」), with one card a photograph: 34 pictures, nearly 30 cards.

**Actions**: `~/.config/percho/session-notes/area-card-2026-12-28/list/make.py` — Greater Seattle's Budget line over its own three photographs, cut twice without sound by the worker's own drawing code: a card a picture as it is, and one card ("Typical home", a row a city as each is said, the source) that arrives once and stays while the pictures change behind it. The page sets the two clips side by side with the rule it would be: a line has one card at most; like figures in a line are rows of it; a line with no figure has none — about ten cards in a film of fourteen lines.

**Not done**: nothing in the worker or the script's rules; the two films are not cut again yet — held to be cut once, with this and the wider label, and because another thread's batch of city films was rendering (the workers take new code only on a restart).

**Next steps**: his word on the sample and on rows arriving one by one or together; then a `list` card in `callouts.py` held across a line's clips, the script's card rule (`area.script`, `area.film.rules`), and the two cuts.

## 2026-12-28 23:16 UTC — phase1418: a film card's label runs wider than its figure; demo — a metro area's card and page, the card's four figures three ways, and what to do about a subtitle under every line (`/demos/area-app-v1`)

**Objective**: owner 2026-12-28, told an area's film stays off air for want of a card and a page: 「应该上线 现在做都会区的卡片和页面」; on my plan — Seattle's card dealt to everyone 「好」, the page's first version without rows of figures 「好」, the card's four figures 「还有别的候选吗？问问codex」, and 「给我出demo先」. Having watched the two cuts: 「每句话都字幕视觉疲劳 有咩有别的方案？」 and 「视频左边的文字有几行 第二行可以多放几个单词 不要急着换行 右边还有空位」.

**Actions**
- `scripts/render-worker/callouts.py`: `LABEL_RIGHT` 0.76 — a figure's label and its source wrap at three quarters of the frame, the figure itself still at `RIGHT_EDGE` (0.585); the round buttons begin about 78% across. "Greater Atlanta · population" had taken two rows. `tests/test_callouts.py`: the band's right edge by kind, and that label on one row. Run with the workers' own Python (`.venv-render`): 12 passed. For films rendered after the workers are next started on this code; the two cuts made today keep the narrow label until cut again.
- Codex asked for candidate figures (`~/.config/percho/session-notes/area-card-2026-12-28/codex-figures.txt`; 83k tokens): twelve, each from one national source for the hundred largest areas. Its pick: median asking price · average commute · days at 90°F · wet days a year (weather in two of four, as what no choice of suburb changes); a second set of asking price · detached homes · July high · January low; never population or area, a cost-of-living index, a worked mortgage payment, an area-wide school rating, rainfall in inches.
- The page `apps/web/public/demos/area-app-v1/`: the card for both areas over a frame of each cut, its four figures switchable between my first set and Codex's two (my advice now its first: I take "people" back); the area's page — film, name, Facts in their eight groups under the two halves, two a group with "all N", then the parts with their cities and home values, all from what is kept; four ways with subtitles (none while there is sound and the cards carry the figures, shown when the phone is silent — my advice; a CC button; only between cards; one short row); the label before and after.

**Decisions**: nothing of the app or the server is built until he has chosen; the code map for it is in the session's memory. An area in the app is a geo unit of the level above a city — the app's card kind "area" already means a city.

**Next steps**: his four answers (figures, subtitles and for which films, the page, whether the two films are cut again for the label). Then the server's half, the app's on a branch seen in the simulator, and his word before anything reaches phones.

## 2026-12-28 23:15 UTC — phase1403: a city's film is told from its Facts and opens on the photograph its views choose; a city's research asks for the places and the direction alone — on main, on the owner's word

**Objective**: owner 2026-12-28, of `/demos/city-film-facts-v3` (phase1417): 「四部 可以 | 47部 做 | 调研v3 合 | Calhoun 那张 撤」, and 「有一点 调研全部归成v1」.

**What is on main with this merge** (the branch of phase1405 to phase1417's pages, each tried before it: their entries below hold the measures)
- `city.script` version 2: `script` reads `city_facts` and tells at least half the film's lines from them, each in its section, each line keeping the facts it rests on (`film.lines[].facts`); Homes and Commute keep one line of figures each; a trade-off is the catch of a good thing, two lines at most; line 1 is the city in one sentence by research's reading; the past only for what is left of it. A city with no facts is told as before.
- `tag.view` version 1, a new part (`views`, a city's, self-stamped): six answers read off each offered photograph alone by the photo model and kept on it (`ai_tags.view`, `lib/poi/photo-view.ts`, `tour-steps/views.ts`).
- `city.film.rules` version 2: the opening is the photograph `openingByView` chooses, told to the writer and made the first shot; a place's photographs are offered outside before a room and light before dark; a Homes or Commute line held long takes more pictures from its section; a city with no photograph fit to open on is named in its script's notes.
- `city.research`: the places and the direction alone (no residential character, trade-offs, storytelling or list of other cities' openings; the fields nothing read gone). **Version 1 still**, on his word: the new wording is a `same` of it (key `75e0116`), so no city researched before it reads as behind — it finds the same places (phase1405), and what it no longer asks the script no longer reads.
- `assemble` leaves the place's row alone for a trial's run.
- `docs/pipelines/content-pipeline.md` says the above; RELEASE.md has the line for it.

**Decisions**
- The four films he passed are made on show by the pipeline's own path, not by promoting the trial cuts: a trial's plan stamped no photograph and its script never reached the row, and to do both by hand is to do `plan` and `assemble` by hand. Each trial's draft is given back to `script` as written (`--draft`), planned on a re-telling run of its own, opened as a board, and that board passed on his 「四部 可以」: the lines and photographs he watched, voiced again.
- Other levels (CLAUDE.md §11.6): a community's film has read its Facts since phase1347 and an area's since phase1409, each by its own prompt; the view read is a city's alone so far — a community's opening is its own footage and the Curator's `opener`, and nothing was tried there.

**Next steps, begun in the entries above this one**: Calhoun's opening photograph (of Augusta) refused for every film; the 47 films the pipeline wrote told again by sales, one board each, Calhoun first; the reference checkout pulled and `mac-report` started again so that a pass renders by this code.

## 2026-12-28 22:23 UTC — phase1417: demo — four cities' films cut again off air, each opening chosen by code from its photographs' views (`/demos/city-film-facts-v3`); the read and the choosing wait on `phase1403/city-film-facts`

**Objective**: owner 2026-12-28, between a short read of its own and six more questions in the tagger's prompt (phase1414): 「按照你建议的」 — the short read; the opening and the first pictures chosen by its answers; the four trial films cut again for him.

**Built on `phase1403/city-film-facts`** (rebased on main `384aea5d5`, head `c3c2af210`, pushed, NOT merged; `pnpm check` green)
- `lib/poi/photo-view.ts` (PURE): a photograph's VIEW — `vantage`, `light`, `shows`, `life`, `warped`, `opens` — its prompt word for word as tried, the reading of an answer, and the two orders code uses: `faults` (a room, the dark, a bent frame: his choosing rules of phase1372) and `openingOrder` (the trial's ranking, unchanged).
- `lib/poi/tour-steps/views.ts`: the read. Each photograph alone at 768 px by the tagger's model, 300 tokens at most, kept on the photograph as `ai_tags.view`, so read once whatever films show it. Named in `codex-only.test.ts` as a reading of photographs.
- `city-script.ts`: the photographs a writer is offered are read before it writes (twice over where the new order brings others in); a place's photographs are offered by `faults` before the score; `openingByView` chooses the opening among the landscape photographs of places a film may open on, and says when even that one is weak (a note: "no photograph of … is fit to open a film on"); the writer is told that one photograph, each photograph's view in a few words, and that under the first three lines the pictures are outside and by day wherever their place has one; `settleEnds` makes the chosen photograph the first shot wherever the writer put it; `cityViews` / `openingPhotos` take "wide" from the view where there is one (`seenWide`), the word list where there is none. A trial's run stamps no `tag.view`.
- Tracks: `tag.view` version 1 (key `e9741e1`), a part of its own in `parts.ts` (a city's, in `script`, self-stamped); `city.script` version 2 is now key `ad4cd73`; `city.film.rules` version 2 says the opening and the offering too.

**The four cuts** (fresh trial re-telling runs, `trials2.json`; the same steps as phase1408, Kennesaw written and planned first and read before the others)
- 221 photographs read in the four cities (65 / 60 / 67 / 29), about $0.10.
- Kennesaw 115 s, 14 lines, 30 of 30 shots, 14 cards, 7 lines telling a fact: opens on the concert on the amphitheater lawn from the air, then the depot beside the tracks ("Kennesaw is a railroad town where you can catch a concert beside the working tracks."). Braselton 109 s, 14 lines, 29 of 29, 13 cards, 8: the Town Green with an event on it from the air, then the green. Conyers 110 s, 15 lines, 25 of 25, 11 cards, 7: a street of Olde Town, then three murals running and the horse park at dusk. Dacula 95 s, 11 lines, 24 of 24, 8 cards, 5: City Hall, then one park's lawn and hedges.
- Nothing on show changed (each city's row, newest ready cut and photograph statuses hashed before and after: the same); no board opened; the twelve stamps the runner wrote for the trial runs deleted (`trial2-stamps-removed.json`). The first seventeen seconds of each cut looked at as frames. **Not heard.**

**What it does not mend, said on the page**
- The pictures after the opening are a place's own, and a place has what it has: Dacula's second line is three frames of one park, Braselton's The 1904 has only rooms, Conyers' horse park only dusk. The rule is "outside and by day wherever its place has one".
- The reading is not steady: Conyers' mural patio was read `sign_or_mural` and `warped` in the trial and `street`, unbent, here — from the enhanced file and at the step's own size. It no longer opens the film (a street read `town_centre` outranks it), but two reads of one photograph can differ, as the tagger's own do.
- Conyers still opens less well than its film on show (the alley of umbrellas), by my look.
- Calhoun's opening photograph of Augusta: untouched, his word awaited.

**Next steps**: his line (`四部 可以 | 47部 做 | 调研v3 合 | Calhoun 那张 撤`). The quote stands as given: 47 films the pipeline wrote, about $1 to read their offered photographs and about $7 of voice, about five hours, each a board for him to pass. On a yes: rebase, the rows' dates, `docs/pipelines/content-pipeline.md` (the new part and that a city's script reads Facts), merge, then by sales.

## 2026-12-28 22:12 UTC — phase1415: an area's script leans to a landmark seen whole, and away from a view through glass (`area.script` v3); the two boards as he is about to render them

**Objective**: owner 2026-12-28, having sent three photographs back on /review (reason "Other: the photo") — the Municipal Market's meat counters, and two views out of the Space Needle's observation deck through its glass — and read my note that the tagger passes a view through glass at 0.95 where it refuses a view from a car: 「你这个观察很准确 对于大都会区的标志性建筑来讲我觉得overview 会更好 隔着玻璃有反光之类的 不好 不要加死规则 可以加一点暗示 … 不用重跑 对以后的生效」. And 「我准备开始渲染了 还有什么别的问题吗？」.

**Actions**
- `tour-steps/area-script.ts`: one sentence under THE PHOTOGRAPHS — of a landmark everyone knows the area by, a view of the whole of it (from outside, across the water, from the air) tells more than a view from inside it, and a picture taken through glass tends to carry its reflections: where a place has both, lean to the first. A leaning the writer weighs; nothing is refused for it, and the tagger is not changed. `area.script` version 3 (`5a002eb`). Nothing is made again: it holds for the next area film.

**The send-back, as it went** (no code of mine): the Mac re-planned both boards within a minute — Greater Atlanta v8 `988bf23c`, Greater Seattle v7 `baa54dcc` — each marked photograph giving way to another of the same place, every line kept. I looked at what came in: the market's is another meat counter, the Needle's first is another view through the deck's glass, its second the Needle from outside. `swapRejectedPhotos` (`lib/cities/film.ts`) takes the first photograph of the place that is not refused: not the best, and blind to likeness. The text tests of likeness there are (`sameScene`, `sameSubject`) were tried on these pairs and are wrong both ways for the Needle (two deck views "different", a deck view and the Needle from the air "the same"): no rule was built on them.

**Told to him before he renders** (read off the boards as they stand; no blocker found — the plan reports no problem, both films 115 s)
- Greater Seattle's picture under "Bellevue at $1.35 million" is 526×631 pixels and marked 0.5 (One88 Condominium): it will be soft on a full screen. It is the only photograph of the place the film may use: two better exteriors were refused at the filter as "listing photo — one home, not the community", a community film's rule that an area's Budget development should not be held to. If he sends it back the shot leaves its line, and its card with it.
- The state's school figure is printed over a picture that is not the state's (a high school in Gwinnett; the Washington State Fair's hall); Seattle's line of the districts shows "4" before "48" where the voice says them the other way.
- The weather lines sit over whatever place was left.
- Not problems: a card's label of up to 64 characters is wrapped onto two rows by the renderer; one of Atlanta's Budget pictures reads "rejected" in the photo table because a community's filter refused it as one home, which is what a Budget line is spoken over.

**Next steps**: his renders (a pass cuts each film off air). For the next area: the filter's "one home" rule kept from an area's Budget places; a state figure's card placed on a picture of no single school.

## 2026-12-28 21:39 UTC — phase1414: trial — the six answers asked inside the tagger's own prompt, two wordings, against asking them in a short read of their own; nothing changed

**Objective**: owner 2026-12-28, of the six answers read off a photograph for a city film's opening (phase1412), which I had advised as a short second read: 「城市的图片也有一个tag过程吧 为啥不能把这个加到那个tag prompt里？」. A city's photographs are tagged by the same step and prompt as a community's (`vision-tagger.ts`, `SYSTEM`). My reason for a read apart was the photo-reading trial's finding on four OTHER answers (phase1369); it had not been tried on these six. Tried.

**Tried, nothing written to the library** (`tags-appended.mts`, `tags-appended2.mts` in `~/.config/percho/session-notes/city-research-review-2026-12-28/`; the two prompts beside them as `tag-prompt-appended.txt`, `-appended2.txt`): the same 192 candidates of sixteen cities at 768 px by `gemini-3.1-flash-lite`, as `tag` calls it — the prompt as it is, twice (the reading's own unrest); with the six answers and their rules put before the answer's shape and the six keys last in it; and with the six asked first, every choice of `shows` pressed, "strong" said to be rare. 768 reads, $1.10 ($0.0014 a read: three times the short read's $0.00046, the prompt being 2,269 words), in the ledger.
- The tagger's own verdicts hold: `usable` the same on 190 and 191 of 192 (unrest 190); the score moves a mean 0.028 and 0.036 (unrest 0.027), and crosses the 0.85 line on 23 and 27 photographs (unrest 17).
- Its `primary_category` does not: changed on 27 and 32 of 192 (unrest 5) — `aerial` to `landscape` or `other`, `landscape` and `storefront` to `other`. `scriptPlaces`, the Curator's batch and the choosing rules read it.
- The six come out blunter than asked alone. First wording: `shows` the same as alone on 139 of 192 with `street`, `event_or_crowd`, `roof_or_lot` and `object` all but gone (a concert is a park), `warped` found on 4 against 17, `opens` strong for 117 against 70. Second wording: the classes and the spread of `opens` come back (68 strong / 61 fair / 63 weak), `shows` still the same as alone on 143 only.
- The opening code picks from them is the eye's (phase1411) in 10 and 8 of 16, against 11 from the short read; the second wording puts Stockbridge back on its country club's roof and Dacula on its library's door.

**Told to the owner**: it can be added, and for a photograph tagged from now on that costs nothing more; two wordings both came back blunter than the short read and move a category the rules already read on one photograph in seven. Either way the photographs tagged before must be read for the six, and by the whole tag prompt that is three times the price and judges `usable` and the score again on photographs he has reviewed. So my advice stays a short read of its own, for old and new alike (one wording, one track): about $1 for the 47 cities' offered photographs, about $0.03 a new city — or about $0.14 if every photograph of a new city is read. A third wording inside the tag prompt is about $0.30 a round if he would rather have one step.

**Spent on the opening's trials in all**: $0.33 (the eye, twice) + $0.18 (the short read) + $1.10 (this).

**Next steps**: his word between the two; then, on `phase1403/city-film-facts`, the read with its track, the opening and the Overview's pictures chosen by its answers, and the four trial films cut again.

## 2026-12-28 21:37 UTC — phase1413: an area's film opens on the sight its research names first; Greater Atlanta's board opened again with the Jackson Street Bridge in front, its lines as written

**Objective**: owner on Greater Atlanta's new board (phase1409.1): 「感觉第一个开头的照片不够好 不够有这个大都会区的代表性」. It opened on a lake in Piedmont Park with Midtown's towers behind it. Part: the board (pictures layer), level area; the lines are not touched.

**Why it opened there** — two things, found by reading the run's pool:
- `areaOpenings` pooled the wide views of the first four sights and sorted them by the tagger's mark alone: Piedmont Park's four at 1.00 and 0.95 filled all four places, and the Jackson Street Bridge — the skyline over the freeway, the sight research had named FIRST "for the opening view of the metropolitan area" — was not among them.
- And the bridge had no good picture to offer: one photograph of a scene is offered, the one the grouping of scenes lists first, and that grouping reads descriptions, not pictures. Of the bridge's skyline it listed a night view of parked cars with the towers small behind them (0.90) before the sunset view the tagger marked 0.95 and a reviewer had approved. A rule that opened on the first sight would have opened on the parked cars.

**Actions**
- `tour-steps/area-script.ts`: `areaOpenings` — the opening candidates are the wide views of ONE sight, the first of research's own that has any, best mark first. `withBestView` (in `areaScriptPlaces`) — a place's highest-marked wide view is offered in place of the photograph its scene lists first. `reopened` and `runAreaScript(…, { keepLines })` (`pnpm tour <slug> --area --run <id> --steps script --keep-lines`): the script a run holds is kept as written — lines, pictures, cards — and only its first picture gives way to the best opening view, which takes its place and its card; the writer is not called.
- `versions.ts`: `area.film.rules` version 2. Tests: the first-named sight over a higher mark elsewhere, the next sight when the first has no wide view, the best view offered over its scene's first, kept lines re-opened with nothing else moved.
- Greater Atlanta, run `791142eb`: `--steps script --keep-lines`, then `--steps plan` → a new board in place of v6. Greater Seattle's opens on the skyline with the Space Needle from Kerry Park, the first sight its research named, and is left as it is.

**Decisions**
- The research's order is the choice of what stands for an area; the tagger's mark chooses among that sight's pictures. A mark says how good a picture is, not what it is a picture of.
- The grouping of scenes is not changed: it is every level's, and what it lists first decides which of a scene's pictures every city film is offered. That it ranks by description is said here for whoever next reads it; this change only keeps a place's best wide view from being lost to it, in an area's film. Other levels (§11.6): a city's opening is chosen by a rule of its own (`city-script.ts`, by how much of the frame the view takes) and is not touched.

**Next steps**: his review of the two boards goes on.

## 2026-12-28 21:25 UTC — phase1409.1: Greater Atlanta's and Greater Seattle's films from the new research and their Facts — both boards on /review, with their lines

**Objective**: the owner's 「现在结合research 和facts 给我出编排和旁白我来review」 carried through: the two runs begun at 20:45 UTC taken to their boards.

**Actions** (from main `fb99ef15c`, this session's worktree; logs in `~/.config/percho/session-notes/area-research-review-2026-12-28/tour-*.log`)
- Research by the pipeline's own step, both at once: Greater Atlanta 1,160 s, 399 searches, 69 facts, 49 places, five parts, twelve districts by SAT; the check dropped 5. Greater Seattle 1,118 s, 455 searches, 84 facts, 49 places, five parts, ten districts by the state's English standard; the check put 2 right.
- `pnpm tour <slug> --area --run <id> --steps film`: research and facts carried (asked before: 30 and 31 facts), 46 places found on the map in each and 3 not (Atlanta: Five Points and Doraville came back as a neighbourhood and a city, Buford Dam Park is shut for now; Seattle: Pike Place Market came back as a neighbourhood, two farmers markets are shut). 172 and 216 new Google photographs; Atlanta was lent 138 places of 23 city films and 28 filmed communities' homes, Seattle none. Tagged, grouped into scenes, the script written from the research and the page's Facts (`area.script` v2), planned.
- Boards, both `review`, v6: Greater Atlanta `aac21f63-5ab6-456f-9b60-a08e02752e42` (run `791142eb`), Greater Seattle `4cb78b43-e7db-403e-92ac-54f4d9bae281` (run `8a4a0a38`). The boards of the research of before (v5) were closed by the new ones. Fourteen lines over 34 pictures and 115 seconds each; their lines are in Chinese on /review.

**Issues**
- Google refused 6 of Atlanta's photographs and 8 of Seattle's at its limit of photo fetches a minute (HTTP 429): the two ran at once. They were not fetched again; the places they belong to have others.
- The script's notes say "a figure the facts do not hold" for every rounded figure (6.5 for 6,482,182; 230000 for a value said as $230,000): the note reads a rounded figure as unknown. Notes only, as before; worth mending where it is read.
- Seen in the boards, for his eye: the school lines sit over photographs of schools lent from city films (Discovery High School, Peachtree Ridge High School), and the STATE's figure is printed over one school's picture; Seattle's line of the school districts prints "4" and "48" in the other order than said, over two parks; a weather line shows whatever place is left (a ballpark under "72°F"). 26 of Atlanta's 46 pictures and 31 of Seattle's 57 are approved for their place; the rest await his pass with the board.
- Each film is 115 s against the 97 s of the boards before: two lines more.

**Spend**: 388 new Google photographs and 98 lookups of a place by name; 401 photographs read by the photo model. The Dashboard's Google card has the billed sum once Google posts it.

**Next steps**: his review of the two boards. A pass cuts each film off air, as an area's film is (`mac-report.ts`).

## 2026-12-28 21:18 UTC — phase1412: demo — a city film's opening chosen by code from six more plain answers read off each photograph alone (`/demos/city-film-openings-v2`); nothing changed

**Objective**: owner 2026-12-28, of the opening chosen by a photo model shown the candidates (phase1411): 「community是怎么选的？ 照片tag多提供一点信息会有帮助吗？给文本模型喂照片太贵了」.

**How a community's film opens** (read off main): its own footage opens it (the community act; an agent's video that reads its name leads; a re-plan keeps the opening of the film on show, `openerFirst`, his word of 2026-12-05). The pictures are read by the Curator — the small photo model, a batch of up to thirty SEEN TOGETHER — which gives each a `narrative_role` (at most one `opener` a batch), `time_of_day`, `people_prominence`, `dominant_subject`; the Scheduler puts the opener first, and the reading is kept on the photograph (`curator_tags`). So a community's opening is chosen by something that looks. A city's script is written before its plan curates, from descriptions alone; and where a city's photographs do carry a Curator reading, its `opener` ("calm, wide, sets a mood", written for a neighbourhood) is Conyers' mural patio and Dacula's hedge: not to be read as a city's opening.

**Tried, nothing written to the library** (`opening-tags.mts` in `~/.config/percho/session-notes/city-research-review-2026-12-28/`): the 192 candidates of the same sixteen cities each read ALONE by the tagger's model (`gemini-3.1-flash-lite`, 768 px, temperature 0, a prompt of its own) for six answers — `vantage` air / raised / street / inside; `light` day / golden / dusk / night; `shows` town_centre / street / one_building / park_or_water / event_or_crowd / roof_or_lot / lawn_or_path / playground_or_field / sign_or_mural …; `life` none / some / crowd; `warped`; `opens` strong / fair / weak as the first picture of a film about the city. 384 reads, $0.178, $0.00046 a read, in the ledger. Code then ranks: `opens`, not warped, not night, not inside, what it shows (a centre or a crowd, a street, one building, a park), from above before the ground, life, light, the score.
- The pick is the eye's of phase1411 in 11 of 16; of the six openings both called strong it keeps four as they are and changes two for ones as good by my look (Braselton's concert on the green from the air, Atlanta's Midtown street). The five where it and the eye differ are all acceptable to me but Roswell (a new mixed-use block from the air for the covered bridge). Kennesaw → the concert, Smyrna → Market Village's fountain, Stockbridge → the concert at City Hall, Brookhaven → a street by day for the night render, Dacula → City Hall.
- The facts carry it, the verdict helps: without `opens` 13 of 16 picks are the same. Conyers' mural patio was read "opens: strong" and, truthfully, `sign_or_mural` and `warped`, and is ranked out by those. `opens` came back 70 strong / 15 fair / 107 weak.
- **Not shown by this**: the picks were judged by me, not by him; only among the twelve a city I had already sifted, not over a whole pool; a second read at temperature 0 is the first again, so the reading's unrest was not measured; and a photograph that is not of the city at all (Calhoun's, of Augusta) is not found by reading it alone.

**Advice given, his word awaited**: take the tags' way, not the eye's. The eye is cheap (about a cent a film, and a photo model's, not the writer's) but serves the opening only; six answers kept on a photograph serve the opening, the Overview's pictures (outside and by day first), a Commute line's roads and views, and the writer, who would be told a picture is of the night. As a short second read after `tag`, its own prompt and track — the photo-reading trial found answers appended to the long prompt come back worse (phase1369) — and only for the photographs a writer is offered: about $1 for the 47 cities on show, about $0.03 a new city. Then the four trial films cut again (about $0.6 of voice).

**Decisions**: this is not the `appeal` of phase1369–1372, which did not rank his picks and is not to be proposed again: five of the six answers are facts, and the sixth is asked of one job with its examples. The parked `phase1370/second-reading` asks other things (`appeal`, `part`, `in_use`, `elsewhere`) and stays parked.

**Next steps**: his line (`tag 做 | 选错的: … | Calhoun 那张 撤`). On a yes, on `phase1403/city-film-facts`: the second read as a step part with its track and version row, a `max_tokens` cap, its answers kept in `ai_tags`; `cityViews` / `openingPhotos` / `settleEnds` choosing by them in place of `isWideView`'s words; the Overview's offered photographs ordered by them; the four trials again.

## 2026-12-28 20:57 UTC — phase1411: demo — why a city film's first pictures are weak, and its opening chosen by a photo model's eye on sixteen cities (`/demos/city-film-openings-v1`); nothing changed

**Objective**: owner 2026-12-28, having watched the four trial films (`/demos/city-film-facts-v2`, phase1408): 「看了几个问题 感觉前几个尤其是第一个镜头偏弱 你查查怎么改进」.

**What the films open on, and why** (frames of the first thirteen seconds of each trial film and of the film on show beside it; the opening's code read; each city's offered photographs laid out — `openings.mts` in `~/.config/percho/session-notes/city-research-review-2026-12-28/`)
- The opening is chosen blind. `cityViews` / `openingPhotos` take a photograph for "wide" by words in its description (`isWideView`: aerial, drone, overhead, panorama…), the writer is told "one of" their ids and sees a sentence of each, and where it holds none `settleEnds` takes the widest frame. Nothing looks at the picture.
- The word list errs both ways. Kennesaw's three "views of the city" were an indoor pickleball court ("an overhead view of people playing…"), a concert on the amphitheater lawn from the air, and a roof; the writer took the roof — as the film on show does. Conyers' one opening-grade photograph was a mural beside a patio ("overhead hanging umbrellas"), so the trial opened on it, where the film on show opens on its alley of umbrellas; its daylight street of balconied storefronts is no "aerial" and was never a candidate. The depot beside the tracks that Kennesaw's first line is about is 1,920 px wide and under the opening's 1,080 px floor.
- The owner's own choosing rules (phase1372: outside before a room, light before dark, one copy of a view, wide before upright) are in no city step: Conyers' second and third pictures were its depot at night under fireworks and the horse park at dusk, Braselton's fourth and fifth two rooms with people as the subject, Dacula's second and third the same hedge twice.
- Some pools hold nothing to open on: Dacula has no view from the air and no street; its trial opened on a park's footpath.
- Not the Facts' doing: Kennesaw's and Dacula's films on show open as weakly. Only Conyers' trial is worse than what is on show.

**Tried, nothing written to the library** (sixteen cities on show: the four and twelve by the seeded shuffle; `opening-sim.mts`, `opening-eye.mts`, `opening-eye2.mts`)
- Rules alone — outside by its category and words, by day, landscape, of the centre or a hero place, a view from the air first, then the score: by my own look better in three (Kennesaw, Conyers, Smyrna), worse in four or five (Braselton's river rocks for its downtown from the air, Milton's "Gnome Castle", Brookhaven's warped panorama, Calhoun's footpath). A description does not rank pictures; the photo-reading trial said the same of a community's.
- A photo model shown up to twelve candidates (`gemini-3.7-flash`, 768 px, no thinking; about 13,400 tokens in, $0.01 a city, $0.33 for both rounds, in the ledger). Asked to choose an opening outright it kept none of today's sixteen (five of them were not among what it was shown) and went past good ones (Dahlonega's square from the air for a hall's front) and said "none worth it" of three (Dacula, Brookhaven, Milton). Asked "photograph 1 is today's; keep it unless another is CLEARLY stronger", it judged today's strong in six and kept them (Braselton, Dahlonega, Loganville, Ball Ground, Atlanta, Covington), fair in four and weak in six, and changed those ten: Kennesaw to the concert, Smyrna to Market Village for a soccer field, Stockbridge to a concert on the City Hall lawn for a country club's roof, Brookhaven to a street from the air for a night render, Dacula to its City Hall. Conyers' alley of umbrellas it called fair and would change for a plain street: I would not, and said so on the page.
- **Found by it: Calhoun's film on show opens on a photograph that is not Calhoun.** `poi_photos` `a9de6905…`, from Wikimedia Commons, "File:Sacred Heart from Calhoun Expressway.jpg" — Sacred Heart and the Calhoun Expressway are in Augusta; the Commons search matched the word. Filed under "Calhoun Downtown Development Authority". Not touched: told to the owner, his word awaited (a "Not this place" is out of every film, phase1269).

**The page** (`apps/web/public/demos/city-film-openings-v1/`, Chinese, 77 pictures at 480 px, built by `build-page3.py`): the causes; each trial film's first five frames with what went wrong; the sixteen cities with today's opening, the model's verdict, what it would change to and the two after; my advice and the line to reply with.

**Advice given, his word awaited**: the opening and the two after it chosen by the photo model's eye with the keep-unless-clearly-stronger question (a new paid call of about a cent a film: reading photographs is what the paid models are for, CLAUDE.md §11.5, and it is his to say yes to); the Overview's pictures ordered by his choosing rules; `isWideView` no longer taking a room or a patio for a view; a city the eye finds nothing for is named to him and gets a photograph first, not a film. Then the four trial films cut again (about $0.6 of voice) before anything is said of the 47 on show.

**Decisions**: no rule was written on the rules-only trial, which lost as often as it won; the eye's first wording is kept in the notes as what not to ask.

**Next steps**: his line (`开场 做 | 不同意: … | Calhoun 那张 撤`). On a yes: the eye as a step of the city's script with its own track and version row (a prompt builder, a sample in `prompts-today.ts`, its file in `ASKS`), a `max_tokens` cap, the three rule changes with `city.film.rules`' next row, on `phase1403/city-film-facts`; the four trials written, planned and cut again from it.

## 2026-12-28 20:55 UTC — phase1410: a city card is the community card again — the bar along its foot, no named parts down its side; a city's and a metro area's photos can be put in another order on /review, under the parts of the film

**Objective**: owner 2026-12-28: 「city 卡片的布局 重新做成和community 卡片一样 就是之前的版本 不用专门给 City 卡在左侧分几个部分，字幕就会在视频的中间遮挡画面，这样不好 … 在底下有可以拖动的 Progress Bar，然后 City的review也可以分组，跟 Community 卡片在 Review 的界面一样，可以去分组 Review 照片，可以去替换照片，可以去更改照片的顺序」.

**The card**
- The named parts down a city card's left edge (phase345 → 360 → 581) are drawn only when the feed sends them. The feed no longer does (`tourChapters`, `app/api/mobile/feed/route.ts`), so every version of the app falls back to the community card's bar by itself, with no update. The code for the rail is out of `CommunityFace` and of the chain behind it (`buildTourChapters`, `CityFilm.chapters`); it goes to phones with whatever update is next.
- **What stood in the middle of the picture was the number cards.** They are drawn into the film, and began 26% in from the left to clear the rail (`LEFT_EDGE`, `callouts.py`, phase581). They begin at 8.5% again, as before it, and are as wide as they were. Films cut from now on; the 55 on show have theirs in the picture (747 cards) until they are cut again.
- The 15% a part had to take of its film was the room its name needed on that bar. A short part is held longer as before, but no longer refuses a film (`buildCityFilm`; one send-back in 68 had stopped on it). Written under version 1 of the two film rules as a `same`.

**/review, a city's and a metro area's boards**
- Photos are headed by the parts of the film (Overview, Schools, Homes, Commute, Life; an area's own five), as a community's are by kind. A photo's number card is shown on it.
- Photos move as a community's do: dragged, or made the first with the arrow, on To review and on a film on show. Replacing marked photos was there already.
- `lib/cities/reorder.ts`: a city's film is its script, so the plan (what a pass renders) and the script (what a send-back plans again from) are put in order together. The part and the number cards stay with the line; the move, the engine and the place's name go with the photo. A line that gained or lost a photo is timed again by the city's own cut, no other line is touched.
- A line's cards keep their place in its time (`cardsOver`). One card a photo: a line left with fewer photos than cards loses the last, and the page names it before anything is sent. Four photos a line at most, which is what a script holds.
- A film that has been cut keeps its run as its record (phase1308): the order goes on a run of its re-telling, as a send-back's does, and the board is that run's.
- No "write the lines again" for a city: its lines are its script, and there is no step that writes them over a given order.

**Tested**: read only, all 51 city and area films on show, 2,536 orders: none refused, and what the page draws is what the plan holds, cards included. In Chrome on a throwaway page with real boards, every write intercepted: headings, drag, first photo, mark, send, phone width, both languages. The app in a simulator: a city card beside a community card, the bar dragged and tapped. Not done: a real send-back of a city on production.

**Remaining risks**
- A marked photo that is its line's only one, of a place with no other usable photo, still stops the re-plan (3 of 68 city send-backs so far): the line would have to be written again.
- `phase1403/city-film-facts` is parked and also changes `film.ts` and the film rules' rows: it will need a merge by hand.
- Main still holds the half-open drawer (phase1326): no OTA from main as it is.

**Next steps**: his word on cutting the 55 films again for the cards alone (nothing written or planned again; voices kept where stored), or leaving it to the 47 that would be told again from their Facts (phase1408).

## 2026-12-28 20:50 UTC — phase1409: an area film's script is written from its research AND its page's Facts (`area.script` v2); Greater Atlanta's and Greater Seattle's films begun again from the new research, to their boards

**Objective**: owner 2026-12-28, the area's research and script being on main (phase1407): 「现在结合research 和facts 给我出编排和旁白我来review」. Two things: the script takes the area's own Facts among its material (lines layer), and the two filmed areas are made again from the new research as far as their boards (research layer — his order; I had told him about $6 an area in Maps and Gemini, and a board to pass).

**Actions**
- `tour-steps/area-script.ts`: `areaPageFacts` — what the area's page prints of its newest answer (in plain words, in a group, not left off, not marked on /review), each under the film's chapter its group is told in (sides and schools → where, homes → budget, work and getting about → commute, costs → costs, weather and life → living), its source the site of its page. `runAreaScript` reads them (`readFactsOf`) and `areaScriptPrompt` puts them to the writer after FACTS: the film is written from both, at least four of the five chapters carry one thing of the page's that the research's facts do not have, a figure in one may be said with its card, and a trade-off is said only where a chapter's own question is about it — 「不用在片子里刻意说缺点」 stands. A line's figures are held to the page's facts too. An area never asked has no such section.
- `versions.ts`: `area.script` version 2 (`a4c17c9`). Every track begins again at 1 since another thread's phase1390 (「所有版本都变成v1」): what phase1407's entry calls research "v3" and script "v4" are each version 1 there. Tests: the facts given by chapter, the section and its rule, none for an area not asked.
- Tried, nothing kept (`script-dry.mts`, over the runs' old photographs): with the Facts merely offered, the lines came back as without them; asked to carry them into four chapters, they hold "Your address determines your school across 37 county and city districts", "Atlanta, with condos along Peachtree", "Bellevue spans four", "no income tax through 2027", "December averages 18 wet days. The solstice sunset comes at 4:20." The chapters fix most of what a line says: the Facts colour a film, they do not re-make it.
- The two films: `pnpm tour greater-atlanta-ga --area --steps research` and the same for Greater Seattle, from main's code in this session's worktree (runs `791142eb`, `8a4a0a38`); then `--run <id> --steps resolve,photos,listings,tag,script,plan` from main once this is merged, each ending on its board on /review. The `facts` step is not run: both hold their version-1 answer.

**Decisions**: the research is asked by the pipeline's own step rather than taken from the trial's files: Seattle's trial answer was made by a wording two clauses older than the one merged, and a run made by hand is a state nothing else knows how to read. The boards open of the research of before stay as they are until the new ones are there.

**Next steps**: the two boards, with their lines, for his review; what they cost in Maps and Gemini, read off the ledgers, in the entry that reports them.

## 2026-12-28 18:27 UTC — phase1408: demo — four cities' films told from their Facts, cut off air for the owner to watch (`/demos/city-film-facts-v2`); the step's new way and research's shorter ask wait on `phase1403/city-film-facts`

**Objective**: owner 2026-12-28, of `/demos/city-film-facts-v1` (phase1405): 「好」 to going on with the film told from Facts — two mends first, then the four films cut off air for him, then the count and price for the films on show. Of research v3 reaching only cities researched from now on: 「为啥不管已经做的？」 — a question, not a yes: v3 is not merged.

**What changed on `phase1403/city-film-facts`** (rebased on main `2f0bd19c0`, pushed, NOT merged; `pnpm check` green; head `0505842b3`)
- The opening (`scriptPrompt`): line 1 is the city in one sentence by research's reading of it, said where the opening shot is given, and tells none of the Facts — they begin at line 2. Conyers had opened on "a drink in a city-marked cup" four wordings running: its opening shot can only be its downtown, and the writer took the downtown's fact. It opens "Conyers is a railroad town with its own Olympic park."
- Pictures (`fillStills`, `city.film.rules` version 2): a Homes or Commute line that still holds one picture long takes more from its section's own — other neighbourhoods' houses, a road or the city seen wide — and with none of those the town's centre from outside. A tax or a bus has no place of its own.
- The film told from Facts is the `script` step's way (`city.script` version 2, key `817cba8`): it reads `city_facts` for every city, and a city with none is told as before. No option is left.
- `assemble` leaves the city's row alone for a trial run (`step_results.trial`): until now any cut of a city's run put its draft on the row, so a trial cut would have changed the script under the film on show.
- The version rows are each their track's version 2, main having begun every track again at 1 (phase1390) while the branch was parked: `city.research` (key `75e0116`), `city.script`, `city.film.rules`.

**The four cuts** (drivers in `~/.config/percho/session-notes/city-research-review-2026-12-28/`: `make-trial.mts`, `read-run.mjs`, `rows.mjs`, `export-cuts.mjs`, `build-page2.py`; `trials.json` holds the runs)
- For each city a trial re-telling run made by hand as `retellingRun` makes one (`carryForRetelling`, the trial mark, `carried_from` set aside from the start), then from the workspace on the branch `pnpm tour <slug> --city --run <trial> --steps script,plan --no-seedance`, the plan read, and `--steps generate,assemble --no-seedance --off-air`. Braselton first and whole, the other three after it.
- Braselton 110 s, 14 lines, 30 of 30 shots, 12 cards, 7 lines telling a fact; Conyers 111 s, 16 lines, 23 of 23, 12 cards, 8; Kennesaw 111 s, 14 lines, 29 of 29, 16 cards, 7; Dacula 101 s, 12 lines, 24 of 24, 9 cards, 6. All four dated off air; the stream's own length read back for each, and five or six frames of each looked at (cards drawn, no blank frame). **I did not hear them.**
- Nothing on show changed: each city's `profile`, `description`, status, newest ready cut and every photograph's status hashed before the first step and after the last — the same. No board was opened. The twelve `content_stamps` rows the runner wrote for the trial runs were deleted (a copy in `trial-stamps-removed.json`): they named versions of the branch's table, and a trial's film is not the place's.
- Still weak, said on the page: Conyers has few photographs (9 of its 16 lines over one, two of them held 8.5–9 s) and a card that prints a bus route's number as a figure; Dacula holds three stills 8–9.5 s, has 9 cards for the rule's 12, and prints the home value over a park pavilion; Kennesaw still opens on its rank and the 1862 engine; a few lines are small things where the Facts have nothing.

**The page** (`apps/web/public/demos/city-film-facts-v2/index.html`, Chinese): each city's new film beside the one on show, what I checked, both films' lines; why research v3 does not ask the cities already researched again; the count and price for the films on show.

**Told to the owner**
- Why not the cities already done: the new script does not read what v3 takes out (the four cuts stand on their v2 research, not asked again), v3 finds the same places as v2 within what asking twice moves, and asking 151 cities again is about 33 hours and 20M tokens of the Codex plan and then films made again from other places. They get better by the script, not by research; a city whose places are poor can be named and researched alone.
- The films on show: 47 the pipeline wrote can be told again this way; the 8 written by hand (Alpharetta, Buford, Cumming, Duluth, Johns Creek, Peachtree Corners, Sugar Hill, Suwanee) the pipeline does not replace. About $0.15 a film (the voice, by last week's community figure, and a few cents of photo reading), about $7 in all; about 6 minutes a film as Braselton ran (script 66 s, clips 51 s, cut 242 s), about 5 hours one after another. The photographs change, so each is a new board for him to pass.

**Decisions**: the trial runs and their cuts are left where they are, marked and off air, until he has watched; the opening's rule was moved rather than worded a fifth time; what a card may print (a route's number) and a price over a picture that shows no home are not mended before his word on the films.

**Next steps**: his line (`四部 可以 | 47部 做 | 调研v3 合`). On the films: merge the script's commits with their rows' dates set, restart nothing (the step runs in the runner), then the 47 by sales, each to a board. On research: merge `.2` and `.5` with the row's date. Afterwards the four trial runs and cuts are taken down on his word (they are Percho's own, not anybody's upload).

## 2026-12-28 16:15 UTC — phase1390: every version begins again at 1; the Versions table is a figure a cell; the 590 films on show are told again

**Objective**: owner 2026-12-28: 「所有版本都变成v1 都是在正式推广前 你觉得如何？有没有必须要保留的版本？记着也更新admin里版本表有点乱」; and 「现在正式开始批量跑」.

**The batch, done** (`~/.config/percho/session-notes/retell-v9-2026-12-28/`, phases 1391–1402): 587 of the 590 community films on show are told by `lines.retell` v9 over their own photographs, put together by kind: the ten the owner reviewed and 577 that went on show by themselves, 08:13–16:10 UTC. Every one of them checked against its run: the cut on show, its photographs in order, its music, a video that plays, its length (median 85 s, 92 the longest, 11 over 90). One render failed once (phase1402). Five waited under To review for what their own check said twice over; told once more after the batch, Riverwood and Woodstock Downtown came right and went on show. Three wait: West End, Cannon Gate and Washington Park, whose one school picture is too short for the line that names three schools (21, 9 and 29 words over 12, 8 and 12). The 15 films that had taken back an older track the night before have theirs again. 8.1M Codex tokens for the lines and 7.6M for the subtitles; 2,319 voice asks, all answered; Stream cleared of replaced films as it filled.

**Read by me, twenty at random**: most tell what a buyer could use. Weak: Martin Springs says "some homes come with lawn care" over a Home Depot; Carver Hills opens a line on bus numbers; Carter Grove tells who mends planes at the airport; the schools are a bare list in about a third.

**Versions** (`lib/content/versions.ts`)
- Every track has one version, 1: what it asks today, said as what it does and not as what it changed. What was made before it stands on 0, "older". The number each stamp had is kept (`content_stamps.was`, migration `20261228220000`), and what the numbers were is `docs/pipelines/versions-before-launch.md`.
- **The one number that had to stay** is not a track's: `poi_photos.curator_version` (3 and 4, on 17,804 photographs) says which photo readings may be used again. Moved with the rest, every photograph would have been read again by the paid model. A test holds it.
- `behind` counts a place on 0, except on a track whose version 1 is only the ask as it was found (`asFound`): nothing says what came before it differed.
- A community film counts by the one script its own run was last written by; one told again had counted as told by an old script too.
- /review's Versions table: a cell counts its own level's places alone, says how many are by today's version and how many by an older one, and nothing where no older one is known; what is run by name now and then is folded away.

**Decisions**: merged after the batch, which wrote its stamps by the old numbers from a checkout of its own. The next change that makes a part come out otherwise is version 2.

**Remaining risks**: a job of another checkout that began before this writes an old number until it is on main; any stamp above 1 is one of those.

**Next steps**: his word on the three; the schools' line, if he wants it.

## 2026-12-28 12:56 UTC — phase1402.1: `/demos/redo-fifty-v1` taken down; where the retelling batch stands

The page held 74 replaced films on Stream (about 100 of its 2,000 minutes) beside the fifty made again on the 27th; the owner has since had every film told again, so its question is answered. Stream stood at 1,781 minutes with 258 films still to cut, and he had said 「快满了就把旧的删一删」. The page is in git before this commit; its films go by the batch's own clearing.

The batch: 319 of 580 on show at 12:54 UTC, 1.3 a minute; nothing has failed since 08:52. Three wait under To review for what their own check says (Riverwood, West End, Cannon Gate).

## 2026-12-28 10:48 UTC — phase1407: a metro area's research, version 3 — its parts as the spine, schools by the state's own measure, work and weather weighing more, every fact held against its page; the script tells fourteen lines from it (`area.script` v4)

**Objective**: owner on `/demos/area-research-v1` (phase1406): 「就业有写到吗？」 — it was not: the research asked where the jobs are, for the drive to them, and never whether there is work — and, of work asked first in the commute chapter with the rest going into the code as proposed: 「好」. Parts: research (research layer) and the lines (lines layer), level area. Nothing on show is touched: an area has no film on show.

**Actions**
- `lib/cities/area-research.ts` — the ask is round two's of phase1406 with what its page said was still wrong mended, and work added: FIRST THE PARTS (four to eight cities a part — the trial's "two to five" had cut them to 15, "every city a mover would know" swelled them to 64 — home values of the lowest and highest of those, job centres, rail, miles, districts); "where" with the schools as how they are run and ONE measure of the state's, twelve districts at most; the commute chapter is "work and the commute": jobs and their change in a year, the industries, the five or six largest employers by number, who is arriving or cutting, then the commute as before; Life opens on the year in five facts at least, long-run figures only; a typical home from the Census Bureau for three or four counties, never one sale; the yearly home tax in dollars (a run had brought "8.87 mills"); a Census, state or district figure cited to their own page; the area named as the Census Bureau counts it where its row has the name (one run had counted Atlanta by its planning agency's eleven counties: 5.3 million for 6.5). 45 to 52 places, which is what the chapters add up to.
- The same file reads the answer's new things (`AreaPart` homes / jobs / rail / miles / districts; `AreaSchools`), refuses by code a fact or a district resting on a page for one home or on a site that scores places (`notASource`), gives a script the schools as facts of "where", the state's figure and then the districts highest first (`schoolFacts`), and holds the whole against its pages: `buildAreaResearchCheckPrompt`, `checkedAreaResearch` (drop / the page's own figure / stands; no verdict at all throws).
- `tour-steps/research.ts`: `askAreaResearch` — the ask, then the check; what the check did is kept beside the answer (`checked`). A check that fails fails the step, as the ask's failure does. The area's Census name and count of counties are read from its row.
- `tour-steps/area-script.ts` (`area.script` v4): fourteen lines for twelve — five of where (two of them the schools: how they are run; the two or three districts with the highest figure beside the state's, never a rank, never a district under the state's), the commute chapter's first line the work, three of Life (two of weather). Each part is put to the writer with its home values, job centres, rail and miles.
- `lib/review/wider-research.ts`: /review shows a part's home values and rail, and the school figures among "Where to live". `lib/content/versions.ts`: `area.research` v3 (`9f74132`), `area.script` v4 (`c2f0951`); `prompts-today.ts` holds the check to the research's track. Tests for each of the above.

**Tried through the code, nothing kept** (`code-ask.mts`, `script-dry.mts` in `~/.config/percho/session-notes/area-research-review-2026-12-28/`)
- Research, Greater Atlanta and Greater Seattle: five parts each of four to seven cities (21 to 26 an area), home values sane (the Eastside $1.06M–$1.44M); 62 to 73 facts; work as asked (Atlanta: 3.14 million jobs, up 0.2% in a year, trade and transport the largest sector at 663,800, Delta 42,090, Northside 32,000, Piedmont 29,646; Seattle: 2.14 million, up 0.9%, Amazon 80,000, Microsoft over 50,000); schools twelve and ten districts by one measure; the check dropped 1 to 6 and put 0 to 1 right. About 140k tokens and 17 minutes an ask, 45k and 3 minutes a check.
- The script over the photographs the two areas' runs already hold: 14 lines, 190 to 197 words. Atlanta: "Counties run most of the 37 school districts. Buford and Marietta run their own." / "SAT averages are 1,181 in Decatur and 1,178 in Forsyth County, against 1,029 statewide." / "Trade, transportation and utilities lead among 3.14 million jobs. Delta employs 42,000, Northside Hospital 32,000." / "Atlanta averages 47 days at 90°F or warmer. July nights cool to about 72°F." / "Spring brings pollen, summer brings humidity and thunderstorms, and winter brings little snow."

**Decisions**
- The chapter's key and its name on the film's bar stay "commute" / "Commute": the five chapters are his, and a new name is words in five languages.
- The check's failure fails the step rather than keeping an unchecked research: a film prints these figures.
- The script's words rise from 150–165 to 175–190 with the two lines more; the film's cap of 120 seconds stands.
- Other levels (§11.6): a city's and a community's research are asks of their own and are not changed. The source rule by code is this level's alone.

**Remaining risks**: the script's new lines were tried over photographs of the areas' OLD places, so which pictures sit under the school and work lines is not yet seen: the first board made by it shows that, and a board is his to pass. Atlanta's east side is still told inside "Intown and east". Two asks of one area share about half their places. The check cannot read Arizona's school report cards. The line of weather that names no figure ("Spring brings pollen…") carries no card.

**Next steps**: nothing is re-made by this. Greater Atlanta's and Greater Seattle's boards on /review are of the research of before; making either film again from version 3 is a research-layer redo (new places, new photographs: about $6 an area in Maps and Gemini, and a board to pass) and waits on his word.

## 2026-12-28 09:44 UTC — phase1406: demo — a metro area's research asked a new way, its parts as the spine, on four areas (`/demos/area-research-v1`); nothing kept, the ask on main unchanged

**Objective**: owner 2026-12-28, the area's facts settled (phase1399) and the county figures by code set aside (「先不做」): 「接下来做area 的research prompt review」; on my review and plan, of weather 「留在life里」, of schools 「学校肯定是要讲的 但是怎么讲 你给我方案」, then 「做」. Part: research (research layer), level area. A trial for him to read; nothing built.

**The review** (the ask, `lib/cities/area-research.ts` v2, and what it answered for Greater Atlanta and Greater Seattle: `research.json` in the session notes)
- "Where to live", the chapter that matters most, was the thinnest: a part had one sentence, and "one fact with its figure for each part" brought trivia (a 1.16-acre park, 2,300 boat slips, a 605-acre historic district). What each part costs, where its jobs are and whether trains reach it were all researched, under other chapters, and never set part by part.
- Weather was half of "Life" and normals only: one line of the film.
- The rules for sources were written and not held: an estate agent's page for Atlanta's rush-hour drives, single recorded sales from Homes.com and Redfin for "what the money buys", Niche for the schools (a site the city's asks refuse), NerdWallet for insurance; nothing checked a fact against its page.
- About 55 sourced facts an area, about 24 said in the film; the rest feed nothing (the Census' yearly home tax for eleven Atlanta counties among them), while the area's facts searched for the same again.
- Small: the places' counts by chapter add to 45–52 under "46 to 54"; Atlanta's stored research was still v1 (its film's places are mostly lent from its cities' films: 16 of 28 shots).
- Not the ask's to mend: the pictures of "Budget" outside Georgia (developments by name on Google).

**The plan he said 「做」 to**: the parts as the spine (name, cities, what kind of place, home values low to high, job centres, rail, miles from the core, school districts); schools told in two things — how they are run, and ONE same measure of the state's for the large districts with the state's figure, no publisher's rank or grade, the film to name the two or three highest and never the low ones (「片子不刻意说缺点」); weather inside Life, five facts at least, with what the averages do not say; sources held — no single sale, no agent's page, no site that scores places, each fact checked against its page.

**Actions** (`~/.config/percho/session-notes/area-research-review-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-v3.txt`: the ask on main with those changes and no other (`prompt-v2.txt` is main's, dumped from the code). `trial.mts ask` by the production model at high reasoning, the four areas at once; `check`: every fact and every school figure held against its page (a trial prompt: ok / fix / drop / closed). `zh.mts`, `prompt-zh.mts`, `build.py` → the page. Main's ask run again on Greater Atlanta for a like-for-like "before".
- Two rounds. The first (`prompt-v3a.txt`, `answer-v3a-*.json`) showed four faults of my own making: "two to five cities" a part cut the cities named from 20 to 15 (Roswell, Duluth, Decatur gone); the Census' "what a typical home is" swelled Budget from 13 facts to 37, cited to sites that copy the Census; weather took single days and months out of monthly reports (a sunset on December 4); and my check dropped Seattle's fifteen Zillow values as "a brokerage's". Mended and run again; the page shows the second.

**What came back** (second round): five parts in each area, every field filled; one same state measure in all four (Atlanta: SAT, twelve districts from 888 to 1,181, Georgia 1,029; Seattle: SAT, twelve; Tucson: third-grade English, eight; Little Rock: ACT, twenty-two), from the state's or the district's own pages; weather 11 to 13 facts an area in long-run figures (Atlanta: 47 days at 90°F, July nights at 72°F, 92% humidity at six in the morning, the pollen record, 128 cloudy days, sunset at 5:33 on the shortest day); no single sale, agent's page or Niche in any, one comparison site left (Little Rock's insurance). 56 to 68 facts, 47 to 49 places. Check: 313 read, 7 put right (all Zillow values a month newer), 6 dropped, 7 unread (Arizona's report-card site). An ask ≈ 144k tokens and 17 minutes, a check ≈ 41k: about a fifth over main's.

**Still wrong, told on the page**: the second round names too many cities a part (Atlanta 64, Seattle 60), which stretches a part's home values (the Eastside "$898K–$4.30M", for Medina): four to eight main cities a part when built; Atlanta's east side is folded into "Intown and east", as main's own ask has it; Little Rock gave 22 districts for "six to eight"; two asks of one area share about half their places — so does main's ask asked twice (29 of 48).

**Next steps**: his word. Then into code: the ask with an `area.research` version row, the check as a step of the research, cities a part held to four to eight; the script (`area.script`, the lines layer) follows with two lines for schools and three for Life. Making the two films again from new research is his to order, with its count and price first.

## 2026-12-28 09:33 UTC — phase1405: demo — a city's research prompt reviewed against its Facts; four cities' films written again from their Facts, and their research asked again by a shorter prompt (`/demos/city-film-facts-v1`); nothing kept, the code waits on `phase1403/city-film-facts`

**Objective**: owner 2026-12-28: 「city facts既然做好了 现在重新review city 的research prompt 目的是最终优化city的编排和台词」; of spending the Codex plan on a trial of four cities: 「跑」.

**What the review measured** (151 research answers on file, the 55 films on show, the 674 facts of version 1; read-only, drivers in `~/.config/percho/session-notes/city-research-review-2026-12-28/`: `pull.mjs`, `measure.mjs`, `films.mjs`, `more.mjs`, `show.mjs`)
- A city's film does not tell its Facts: `city-script.ts` never reads `city_facts`. By their words about 27 of 674 facts are in a film, the median film none.
- It tells figures: line 1 says the population in 34 of 55; Homes is two lines of the Census (value, owned share, rent, income); Commute is minutes, and "no rail" in 19 films; 156 of 652 lines say a place's acres, square feet, seats or pupils — `CARD_KIT` asks a card of "a place's size" on every other line.
- Research's telling is a story of the past by how it is asked ("how it got its name, who lived or married there"): 91 of 141 hooks carry a year before 1950, 65 are a name's origin or the railroad; the spines repeat (town 19, tracks 13, square 11, depot 6, rails 5); a film's second line is `history` in 19 of 55.
- Research's trade-offs are the sentences the owner struck from the Facts: 177 of 426 say the city depends on cars or has no transit, 49 that a mailing address is not the city's limits.
- Read by /review alone or by nothing: `comparison_cities`, `residential_character`, `school_context`, `event_timing`, `operating_status`, `location_scope`, `buyer_relevance`, the evidence arrays, `skipped` (nine lines a city). The list of how other cities' films open is 56 sentences, 1,215 words, nearly all a population.
- Sound and load-bearing: the places (23 a city; a hero is named in 74% of films, supporting 54%, context 40%), each place's `visual_hook` (the `shots` step searches it) and `known` (the city's page).

**What was built, on `phase1403/city-film-facts` (pushed, NOT merged; `pnpm check` green)**
- `city.script`, as an option of the step (`opts.living`; not to be merged as an option): the prompt is given the city's Facts (`cityFilmFacts`: what its page prints, the good first, less what is still to come) by id, side and page; at least half the lines tell one, each in the section it belongs to (the nine questions of the ask fall into the five sections), each line naming the facts it rests on, which the film keeps (`film.lines[].facts`, as a community's `narration.segments[].facts`); Homes and Commute keep one line of the Census and the drive each; a trade-off only as the catch of a good thing, two lines at most, never first or last (the community rule, `CATCH_LINES`); the opening by what the city is known by, never its population; the past only for what is left of it to see or use; cards still 12 to 16, a fact's own figure first, no building's square feet. Research's hook, tone, opening and trade-offs are not given to such a film; its differences and takeaways are. The prompt asked today is word for word what it was (`versions.test.ts` holds it).
- `city.research` version 3 (key `75e0116`): the places and the direction alone. Out: STEP 3 (residential character), STEP 7 (trade-offs), STEP 10 (storytelling) and the other cities' openings, `school_context`, `comparison_cities`, `skipped`, `operating_status`, `event_timing`, `buyer_relevance`, the evidence arrays; a differentiator has one page; the angle is of the city today. Seven steps, numbered. The steps and rules of the places are word for word what they were, and `location_scope` stays (below). 5,630 words with the openings → 3,938.

**Tried, nothing written** (four cities on show drawn by a seeded shuffle: Braselton, Conyers, Kennesaw, Dacula; `script-trial.mts` runs `runCityScript` dry against a client that swallows writes, on the run each film on show was cut from; `research-trial.mts` asks and parses only)
- The script two ways the same day on the same model: 13/15/16/12 lines by the prompt on main, 13/13/14/10 told from Facts, of which 7/7/7/4 tell a fact; lines of population and Census 3/3/2/3 → 2/1/1/1; a story of the past (read by hand) 1/1/1/1 → 0/0/1/0; cards 15/13/16/9 → 12/11/16/6; 113/114/113/98 s → 109/103/111/87 s. Asked today, the prompt on main still tells Kim Basinger buying the town, the blacksmith's $700, the engine stolen in 1862 and how Dacula was named: the fault is the prompt's, not the model's that wrote the films on show.
- Three wordings of the Facts prompt, each on all four: the first opened Conyers on a drink carried in a city cup and Dacula on ballfields ("the one thing among the + that sets it apart"), and wrote "Georgia's only town that spans four counties", which no fact says; the second and third anchor the opening in research's reading and forbid a superlative a fact does not say. Conyers opened on the cup all three times: its opening shot can only be its downtown, and the writer takes the downtown's fact.
- What is not good yet: a fact of the whole city (a tax, a bus, an employer) has no picture of its own and its line holds one photograph of a neighbourhood for 8 to 9.5 s — four lines in Conyers, three in Dacula; places the Facts say nothing of are still told by small things (a gym reopened, free parking); a small city stays thin (Dacula: eight facts a film may tell, 87 s, six cards).
- Research, v2 and v3 asked again by the Codex plan: places 24/21/23/22 against 22/21/22/21, the same count of schools and neighbourhoods; v2 and v3 share 14 names in each of the four cities, while v2 asked again shares 11/11/12/15 with the research on file — v3 moves the places no more than asking again does. The answer is half as long (44–49k characters → 24–25k); the time is the same (13–14 min against 11–14, about 110–160k tokens either way: it is the searching). Two of v2's four hooks asked today are stories of the past (the brothers' $8,000 after the 1920 tornado; the 1862 raid); v3's angles are of what stands there now.
- Both prompts answer "incomplete" for three of the four, for school attendance they could not settle parcel by parcel: the model's caution, not the prompt's. My first v3 had dropped `location_scope` too, and Kennesaw's answer said it had nowhere to say a school stands outside the limits: put back (`phase1403.5`), Conyers and Kennesaw asked again by it, and those are the answers on the page.

**The page** (`apps/web/public/demos/city-film-facts-v1/index.html`, Chinese; `build-page.py` in the session notes): for each city my reading, the two scripts side by side with each line's facts, cards and pictures' places, the lines on show folded under; the research table, the hero places, v2's hook beside v3's angle; both prompts' new wording; my advice and the line to reply with.

**Decisions**
- Research is not asked for places that could carry the Facts, and the steps keep their order: what lacks a picture is a tax or a bus, which no place shows; the mend is in which pictures such a line takes.
- The four other levels: a community's film reads its Facts since phase1347 by its own prompt; an area's script was not looked at here (CLAUDE.md §11.6).
- `phase1403` was taken for the code before the page had a number; the page is 1405.

**Advice given to the owner, his word awaited**: go on with the film told from Facts but not onto the 55 yet — first, in code and for nothing, two or three pictures under a city-wide fact's line and the opening held to what the city is known by; then the four films cut off air for him to watch and hear (the voice's cost, the photographs kept); then the count and the price for the 55. Merge research v3: it reaches only cities researched from now on; the 151 researched are not asked again.

**Next steps**: his line (`读Facts 继续 | 调研v3 合`). On a yes to research: re-check the phase number, set the version row's date, merge `phase1403.2` and `.5`. On a yes to the film: the two mends, `opts.living` made the step's way with a `city.script` version row, then the four cuts.

## 2026-12-28 09:16 UTC — phase1404: the photos of a film on show can be changed on /review, as on To review, and the film goes back there

**Objective**: owner: 「admin review 已上线的也应该支持类似to review里 对照片或者顺序的改动 然后重新打回to review」. Until now a film on show could only be sent back with a written note, its new board opened, and the photos marked there.

**Actions**
- "Change photos or order" on every film under On show, on the list and on the film's own page: the same photo grid as To review (tap to mark, drag, the arrow for the first, new lines for the order). `PhotoGrid.tsx` is that grid, moved out of `PhotoReview.tsx` unchanged; `ChangeShown.tsx` is it on a film on show, with one button that sends everything.
- `change-shown` on the board route → `changeShown` (`lib/review/boards.ts`): the film's next board, answered at once. An order alone: the board waits under To review in it. Photos marked: `sendBack`, so the Mac replaces them first and its board comes after. New lines: `tellAgain`. The film stays on show until the new one is passed. No schema change, nothing new on the Mac.
- The list stops re-reading itself while a film is being changed (`data-changing`, `Refresh.tsx`): with the retelling batch putting one on show a minute, the film would have slid to the next page and its marks with it.

**Issues — found before building**
- **A film sent back could lose its music.** 85 films on show (84 communities, one city) play a track given to them after their cut (`swap-film-music.ts`); the run behind them still names the one before, and a new cut takes the run's. `backToReview` puts the track the film plays on its run first, for a send-back with a note too. A re-plan (photos replaced) chooses music by its own rule, as before.

**Decisions**
- By level: marks on all three; the order on a community's only, as on To review (a city's and a metro area's lines carry figure cards tied to their pictures).
- The board is of the same run, as a send-back with a note always was; a city's re-plan starts its own run on the Mac (`retellingRun`).
- A film whose run was planned again since its cut is refused (409): it can still be sent back with a note. None is so today.

**Tested**: read only, all 559 films on show: each can be marked, and each of the 11,896 photos of the 508 community films made first in turn loses no photo and no line. In Chrome on a throwaway page with three of those films and one board of To review, every write intercepted: what is sent has the order on screen and the marks on the right photos; phone width; To review as it was. Five tests in `reorder-board.test.ts`. Not done: a real send-back on production.

**Remaining risks**: the retelling batch passes over a board only while the Mac is working on it, so a film it has not reached yet, changed here, has its new board closed by the batch's.

## 2026-12-28 08:47 UTC — phase1402: the retelling batch is seen on /review and goes on show by itself, on his word; the music script no longer deletes a track that is there; a film goes on show once it can be played

**Objective**: owner, having reviewed the ten (all on show): 「现在正式开始批量跑」; then, of the Rendering tab being empty: 「要走审核台」.

**Actions**
- The batch had begun by itself at 08:13 as the plan said (told, cut, put on show, no board): twenty films, by sales, from Chastain Park to Old Fourth Ward. All twenty checked against their runs: the film on show, its photos, its music, its length. Stopped at 08:42 on his word.
- 08:43–08:50 it only told and opened boards for him to pass: I had read his words so. He meant to see where each film stands: 「我的意思是走审核台让我能看到状态 但是还是自动上线 不要等我approval 同时各个launchd跑的任务的并发都拉满（之前最大的值）」.
- Since 08:52 (`batch.mts auto`, launchd `com.percho.retell-v9`): a film told has a board under Rendering, is cut, and goes On show by itself; its board says nobody passed it. Only a film whose lines fail their own check twice, or that runs past 92 seconds, waits under To review. The 42 communities with two Facts or fewer go like the others. Twenty-four told at once (the widest the facts redo ran) and eight cut at once (five until now).
- **East Lake's render failed for a track that was on the Mac a minute later.** `pull-bgm.sh` runs in each of nine render workers every 15 minutes and looked names up with `echo "$list" | grep -q`: grep leaves at its first match, `echo` is killed by the closed pipe, and under `pipefail` a name that is in the list reads as not in it. With every core busy: 8 of 18,000 looks, and none when the machine is idle. At that rate some three tracks an hour were deleted and fetched again. Here-strings now: 0 of 18,000. The same function keeps a rejected track off the Mac, and could have let one in.
- `film:review live` waits until Stream can play the cut: it takes about twelve seconds after the upload (10 to 14 in fourteen films), and a film put on show at once could not be played for them.

**Issue of my own making**: the load test for that left 28 busy loops running for five minutes (`kill` of `jobs -p` does nothing in zsh); found by the load, killed by hand.

**Next steps**: the batch's end. When every film on show is of v9, phase1390 (every version from 1) is merged.

## 2026-12-28 08:47 UTC — phase1401: ON HOLD — a city's violent-crime figure on its Safety tile. Not sent to phones, and the server no longer sends it

**Owner**: 「先不做这块」, of `/demos/city-safety-figure-v1` and my 「样子可以的话回"ota"」.

**Actions**
- No update sent. The narrow update of phase1400 stays rehearsed in `/tmp/percho-scratch/ota1398/` and is not to be run.
- `lib/cities/links.ts`: `VIOLENT_CRIME_FIGURE_ON_HOLD = true`; `fetchCityDetail` sends no `violentCrime` while it is. Phase1398 had the server sending the figure for eleven cities since this morning: no phone drew it (the app there does not know the field), but main's app does, and a build or an update made from main would have shown it. With the hold nothing can.
- The fetch of the other 27 cities' figures stopped: `com.percho.city-crime-fetch` booted out, its plist removed. It had fetched none (the hour's allowance was spent on the checks before it); `figures.json` in the session notes keeps the twelve in hand.
- Left as built: `cityViolentCrime`, the type, the tile and its sheet in the app, the words, `city-crime.json` with eleven cities, the import script's 38 departments. The four cities that said violent crime in a word say it as before.

**To take it up again**: his word; then the flag to false, `pnpm --filter @percho/web city:crime` for the remaining figures (about three hours on the public key), the update from `/tmp/percho-scratch/ota1398/` if its bases are still the newest (else made again on the new ones).

## 2026-12-28 08:41 UTC — phase1399.1: Greater Atlanta and Greater Seattle hold their facts of version 1 — the answers already asked through the code, kept; not asked a second time

**Objective**: I had asked the owner whether to ask the two filmed areas again by version 1 (≈135k tokens). His answer: 「刚才不是已经问好了吗 为啥还要问？」. He is right: both had just been asked through the merged code, and checked, as the trial of phase1399 — with `--dry`, so nothing was kept. The answers were in the session notes; asking again would have spent the tokens twice and brought back different facts from the ones just read.

**Actions** (`~/.config/percho/session-notes/area-facts-2026-12-28/`)
- `backup.mts`: the 18 facts of the draft ask → `area-facts-before-v1.json`.
- `keep.mts --apply`, run from main's code (`82f8a13ad`): the facts of `code-atlanta.json` and `code-seattle.json` as rows, each with its group as the script had printed it beside the fact (the file itself did not hold the group; every fact matched its printed line), their plain words as the ask wrote them and the check left them, `found_at` the minute they were asked; kept by `keepFactsOf`, the draft's answer deleted by `dropOtherAnswersOf`, and `area.facts` stamped — the work the stamp stands for was done by that code an hour before.

**Result**: Greater Atlanta 30 facts (weather 5, costs 4, work 2, life 4, sides 4, homes 3, getting about 4, schools 4), Greater Seattle 31 (5, 4, 4, 3, 4, 3, 4, 4); one answer an area, nothing of the draft; /review shows 16 + 14 and 17 + 14. Stamps: both areas on version 1, the draft's on 0.

**Learnings**: a trial through the code that is good enough to be the result should be kept, not thrown away and bought again; `facts:ask --out` leaves a fact's group out of its file — worth adding when the script is next touched.

**Remaining risks**: Seattle's answer has 9 facts whose pages the check could not open; they stand as the ask wrote them. Not in the other four languages: no page prints an area's facts yet.

**Next steps**: the three Census lines by code; the Facts section of the area's Explore page drawn for him.

## 2026-12-28 08:36 UTC — phase1400: demo — a city's Safety tile with its violent-crime figure, as the update draws it (`/demos/city-safety-figure-v1`); the update rehearsed, not sent

**Objective**: the look I owe the owner before phase1398's change goes to phones.

**Actions**
- The narrow update's patch written against the bases' own files (`/tmp/percho-scratch/ota1398/patch.diff`, five files, 123 lines): the bases draw a city's page in `app/city/[slug].tsx`, so main's change to `CityBody.tsx` was applied to that file (the same lines); `lib/city/page.ts` and its test, `packages/shared/src/city.ts`, eight lines of `lang-words/places.ts`. The five bases hold these files alike.
- Seen in the simulator (iPhone 17e, base 44 + the patch, reading production): Atlanta's page — Safety "737" over "violent crimes per 100,000 · Georgia 305" — and its sheet: Atlanta 737, Georgia 305, United States 330, the caption, the FBI's link; no pips, no word for which way it leans.
- All five rehearsed (`DRY=1 all.sh`): fingerprints right, 1,542 / 1,535 / 1,538 / 1,535 / 1,529 tests, each runtime's newest update its base (phase1396.1's), the drawer in none.
- Page: the two captures, what the server sends today (11 cities), what is still being fetched (27), which cities get no figure.

**Next steps**: his 「ota」 → `bash /tmp/percho-scratch/ota1398/all.sh` from a claimed workspace (the script names ws6), the tags, `RELEASE.md`. The fetch (`com.percho.city-crime-fetch`) ends by itself; its figures then go into `city-crime.json`.

## 2026-12-28 08:32 UTC — phase1399: a metro area's facts, version 1 — the ask the owner settled, in eight groups, written in plain words by itself and held against its pages

**Objective**: owner on `/demos/area-facts-v3` (phase1397), of the ask going into the code as advised there: 「可以」. Part: facts (page layer), level area. Nothing of it reaches a buyer: an area has no page yet.

**Actions**
- `lib/communities/wider-facts.ts`: `buildAreaFactsPrompt` is round three's ask (`prompt-topics.txt` of the session notes) with the two things taken out that were to be: what a home is worth, when it was built and its yearly tax county by county ("the page prints … from the Census Bureau: not written here"), and a district's public figure ("on its city's page"). The planning commission's site goes in where `metro_areas.website` has it. `AREA_FACT_TOPICS` names the eight groups in the order a page shows them; `areaAnswer` reads the ask's one list into the two every level keeps, groups in their order, a fact of no group left out.
- `lib/communities/facts-ask.ts`: an area is asked as a city is — its words are its plain words (`wordedAsFound`), each fact is held against its page, and an area asked again keeps its newest answer alone. The two wording runs after an area's ask are gone from `askFactsOf`.
- `lib/communities/facts-check.ts`: `buildFactsCheckPrompt(…, 'area')` — "the metro area around Atlanta, GA", "the whole area", and two clauses that are an area's alone: a sum worked rightly from the page's own rate is no fault; a correction that would turn a fact round drops it. A community's and a city's check are word for word what they were (their keys did not move).
- `lib/communities/plain-facts.ts`, `facts-store.ts`: a fact carries its group (`topic`) into `metro_area_facts` and no other table; `pageFacts` lists an area's facts group by group, each group held to a side's length by itself (two flat lists cut at eight a side would have shown /review 16 of 30).
- Migration `20261228083000_area_facts_first_version.sql`: `metro_area_facts.topic` (additive, one of the eight or null), and the two stamps the draft wrote on `area.facts` put on 0. `database.types.ts` by hand, three lines.
- `lib/content/versions.ts`: `area.facts` begins at version 1 with this ask (key `f4b7886`); the ask of 2026-12-25 is a draft and numbered no more. `prompts-today.ts`: the area's check is among the track's prompts.
- `tour-steps/facts.ts`, `scripts/admin/wider-facts-ask.ts` (`facts:ask --area`): the area's core city and its site go to the ask and the check; the script prints each fact's group. `docs/pipelines/content-pipeline.md`.
- Tests: the ask (two decisions, one test, eight groups, nothing well known left out, the Census' and the city's parts left alone, no crime, no rent), `areaAnswer`, an area's answer checked with its draft deleted and its groups kept, the check's words by level, a group column for an area's rows only, twelve facts of two groups all shown in the groups' order, the step.

**Tried through the code** (`facts:ask --area … --dry`, nothing kept; `code-atlanta.json`, `code-seattle.json` in the session notes): Greater Atlanta 30 facts, 427 s, 73k tokens, the check put 1 right and dropped 2; Greater Seattle 31 facts, 334 s, 60k tokens, 9 unread (Washington's own sites). Every group answered in both. Without the Census figures the homes group holds what was wanted of it (two in three Cobb homes standing alone, Midtown's condos, septic in Gwinnett; 64% of Seattle-area homes with air conditioning). Atlanta's weather: 47 days at 90°F, the pollen record, Helene, snow, 116 wet days.

**Decisions**
- One ask's output shape is kept as it was tried ({"facts":[…]} with a side on each fact) and read into good / watch in code, so that everything downstream — rows, the check, a reviewer's mark, /review — is the city's path unchanged.
- The two clauses of the check are the area's alone. Other levels (§11.6): a community's and a city's asks work no sums, and none of theirs was seen turned round; if one is, the clause is one line to give them, with a `same` row.
- /review shows an area's facts in two lists as before, now in the groups' order and not cut; the group's name is not drawn there. A page that shows the groups under headings is the area's Explore page, to be drawn for him first.
- No area is asked by this: 「不批量问 107 个」. Greater Atlanta and Greater Seattle still hold the draft's 18 facts on /review; asking those two again (≈135k tokens) waits on his word (§11.3).
- Made in the session's own worktree: every workspace of the pool was claimed.

**Remaining risks**: the ask now says "the page prints" a county's home value, year built and yearly tax — true only once the step that writes them from the Census Bureau's figures is built (next). The check's "turn it round" clause was run on two areas, in neither of which the jobs fact came back reversed; it is not yet seen to fire. Seattle's state sites still would not open for the check.

**Next steps**: `echo | pnpm db:push`; the three Census lines (home value, year built, yearly home tax, county by county) as a step of their own for an area; the Facts section of the area's Explore page drawn for him, with those lines in it; his word on asking Greater Atlanta and Greater Seattle again.

## 2026-12-28 08:23 UTC — phase1398: a city's violent crime as its figure on the Safety tile, beside the state's — for every city that has one, and no word of ours for it

**Objective**: owner 2026-12-28, of the crime line the city facts' version 1 left to code: 「要做 但是如果是trade off怎么办？」. Three cities fetched to answer him are over Georgia's 305 for each 100,000 (Atlanta 737, Douglasville 491, Conyers 398). Four ways put to him — under Trade-off by the rule; every city under Good to know; not in Facts at all but on the Safety tile, the figure with the state's beside it, the same for every city; show only the ones under the state's (never). My advice the third: Facts has two lists and a line in it must take a side, the tile has none. His word: 「同意」. It takes back 「只定性 … 不显示具体数量」 of 2026-11-24.

**Actions**
- `packages/shared/src/city.ts`: `CityDetailDTO.violentCrime` — rate, the state's, the country's, year, department, source. `lib/cities/links.ts`: `cityViolentCrime`; `cityCrime` (the word: "Below", "Above"…) is now sent for the four cities that had it and no other (`SAID_IN_A_WORD`): the app on phones today draws that word and would have said "Well above" of Atlanta the day its figure was added. `lib/cities/detail.ts` sends both.
- `apps/web/lib/cities/city-crime.json`: 11 cities with a figure in hand (the four, and Atlanta, Conyers, Decatur, Douglasville, Kennesaw, Marietta, Milton), each with the country's 330. `scripts/admin/import-city-crime.ts`: 38 departments — every city on show with one of its own and 10,000 residents or more — the country's figure, what the file holds kept, and a refused request waited out (the public key gives ten an hour).
- The app, `lib/city/page.ts` and `components/city/CityBody.tsx`: the Safety tile reads "291" over "violent crimes per 100,000 · Georgia 305"; its sheet has three rows — the city, the state, the United States — with no pips and no "below" or "above", the caption and the FBI's link. Where the server sends no figure, the tile is as it was (the word for the four until the update, else FEMA's rating). Words in the four other languages (`lang-words/places.ts`).
- Tests: the figure and its neighbours on the wire, no word for a city added since, nothing under 10,000 or without a department; the tile as a figure.

**Decisions**
- Not in Facts, on his word. Violent crime only (his 「暴力only」). No line for a city under 10,000 residents (his 「好」): Ball Ground, Ellijay, Flowery Branch, Hoschton, Jasper, Lithonia, Stone Mountain; nor for Cumming, whose page has no population figure; nor for the nine policed by their county.
- The old word stays for four cities rather than going at once: phones on the app as it is would otherwise lose their Safety tile's figure for those four until the update.

**Issues**: the commit rewrote all of `lang-words/places.ts` in the app's code style (I ran the app's formatter on a file of the shared package): 1,678 lines for three entries. Put back as it was with the three entries alone in phase1398.1, minutes later; nothing read differently, but a formatter is run from the package a file belongs to.

**Running**: launchd `com.percho.city-crime-fetch` (`~/.config/percho/session-notes/city-crime-2026-12-28/fetch.mjs`, log `~/Library/Logs/percho-city-crime-fetch.log`) fetches the other 27 cities' figures at the public key's ten an hour, into `figures.json` there; about three hours. When its log says "done": the figures into `city-crime.json` (a commit), the job booted out, its plist removed.

**Next steps**: the narrow update's patch against the bases' own files (the city page is `app/city/[slug].tsx` there), a look in the simulator, the picture to him; the update on his word. `RELEASE.md` when it goes.

## 2026-12-28 08:12 UTC — phase1397: demo — a metro area's facts after my own read of round two, the same four areas (`/demos/area-facts-v3`); nothing kept, nothing built

**Objective**: owner on `/demos/area-facts-v2` (phase1394): 「我觉得整体效果已经不错了 你再review一下」, and of a fact that is neither good nor a trade-off: 「中性的放good to know」. Part: facts (page layer), level area.

**The read** (all 120 facts of round two; only what showed in two areas or more was taken to the ask)
- The yearly tax on a home in 1 area of 4 and home insurance in none: the ask named ten costs and the easy ones came back (income tax, sales tax, the car).
- Sides: most facts describe one place (4 of 4). How homes are built: none in any (the Census figures took the group). A rent in 3 of 4, for a reader who is buying. Weather filled by the normals, with no damp heat or pollen for Atlanta and no dark or smoke for Seattle. Districts side by side dropped by the check in 2 of 4. 22 sources unread, 11 of them Census table tools and 9 PDFs. Eight neutral facts under Trade-off.
- Left alone: single light facts (390 office jobs, two swimming beaches) — one case each, his to mark.

**Actions** (`~/.config/percho/session-notes/area-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-topics.txt` (round two's kept as `prompt-topics-r2.txt`): the two bills every owner gets come first under costs; a fact of the sides sets two against each other and never describes one town; at least one fact of how homes are built and run, never a rent; weather may have five, the station's name in "why", what the area is known for has a fact of its own; districts side by side only from one page that shows them together; a source is a page that opens as it stands (a Census figure from the county's page on censusreporter.org, a web page before a PDF); a plain fact that is neither is "good".
- `trial3.mts ask` (the four at once, under five minutes), then the check beside the Chinese; `build3.py` + `page3.html` → the page and `keys.json`.

**What came back**: 131 asked, 125 after the check (Atlanta 31, Seattle 31, Tucson 32, Little Rock 31): weather 20, costs 16, work 15, life 14, sides 16, homes 12, getting about 16, schools 16. Check: 5 put right, 6 dropped, 12 unread. An ask ~50k tokens, a check ~25k.
- Mended: home tax and insurance in all four; weather five an area with what each is known for (Atlanta's pollen at 14,801 grains and the 2009 flood, Seattle's three clear days in a December and smoke into October, Little Rock's 96°F that feels like 108°F); how homes are built in all four (64% of Seattle-area homes with air conditioning, Tucson's evaporative coolers); no rent; neutral facts under Good to know; Atlanta's sides now say ITP and OTP, and "No MARTA trains in Cobb or Gwinnett"; unread 22 → 12.
- New faults: the spread of home values dropped by the check in Seattle and Little Rock (three counties in one fact, one county's page as its source); the districts' public figure gone from all four (no one page shows them together); the tax and insurance figures rest on commercial pages (SmartAsset, NerdWallet, Ownwell); Atlanta's jobs fact reversed by the check a third time, and its employers dropped again for the word "hiring".

**My advice, on the page, awaiting his word**: the ask stands as it is; what is left is not the ask's to mend. (1) Home value, yearly home tax and year built, county by county, written by CODE from the Census Bureau's own data, one sentence for every area; the model writes only how homes are built. (2) A district's public figures stay with the city's facts, which have them since version 1; an area tells how schools work. (3) A correction that reverses a fact drops it. (4) Insurance as found, its source shown: there is no official figure by county.

**Next steps**: his word. Then into code: the ask as `buildAreaFactsPrompt` with its version row in English and Chinese (the draft numbered no more), a `topic` on `metro_area_facts`, an area asked and checked as a city is, the three Census lines as a step of their own, and the Facts section of the area's Explore page drawn for him first. No batch: an area is asked as its film is made.

## 2026-12-28 08:11 UTC — phase1396.1: OTA — a city's page with its Facts; 44 + 36 + 37 + 34 + 33, narrow, WITHOUT the drawer

**Owner**: 「ota」, to my 「你说"发"我就发 … 只带这一处改动单独发，不把抽屉带出去」.
**Sent**: the city page's Facts block and the page data's `facts` type, nothing else, on phase1360.2's tags. The five bases have no `CityBody` (it came with the drawer, phase1326, on hold): their city page is drawn in `app/city/[slug].tsx`, the same file in all five, so the block was written into that file — the same lines as phase1396's, under the rankings and above the tiles — and one patch of two files (16 lines) fits all. In ws6 with `/tmp/percho-scratch/ota1396/run.sh` / `all.sh` (the last update's, its own changes moved to "not lost"; they stop if any of the drawer's files are there); all five rehearsed first, then published, the newest update of each runtime being its base before.
- 44 → `40605175-fe11-479d-b829-8ec3dc003d1e`, 1541/1541
- 36 → `d036f66e-8153-45e4-a2bc-667483d5ba87`, 1534/1534
- 37 → `6d8eb146-443e-48e3-a50c-8cc2750f139a`, 1537/1537
- 34 → `59638302-c80e-49e2-9e26-db3c7061d28e`, 1534/1534
- 33 → `a42c5614-1067-432e-af4e-3a265b22d8a7`, 1528/1528
**Next bases: 44 `ota/40605175-fe11-479d-b829-8ec3dc003d1e`, 36 `ota/d036f66e-8153-45e4-a2bc-667483d5ba87`, 37 `ota/6d8eb146-443e-48e3-a50c-8cc2750f139a`, 34 `ota/59638302-c80e-49e2-9e26-db3c7061d28e`, 33 `ota/a42c5614-1067-432e-af4e-3a265b22d8a7`.** Tags on origin.
**Looked at before it went** (iPhone 17e simulator, 44's own bundle from its base and the patch): Alpharetta's page — rankings, then Facts with two lines a side ("Walk or bike from downtown to Avalon", "10 employers account for 16,307 jobs" / "GA 400 construction runs into 2031", "City tax rates top Roswell's and Milton's") and "All 13 ›", then the tiles. Not on a device.
**Issues**: the first rehearsal stopped at once — my patch named `components/city/CityBody.tsx`, which no base has. A narrow update is written against the base's files, not main's.
**Next steps**: the drawer is still on main and still on hold — the next OTA goes narrow too, and now has to carry this block in `app/city/[slug].tsx` forward (it is in the new tags). The crime line: explained to him again, awaiting his word.

## 2026-12-28 07:58 UTC — phase1396: a city's page draws its Facts — merged on the owner's word; not sent to phones by update

**Objective**: owner 2026-12-28, having the sample of `/demos/city-page-facts-v1` and the tidy of phase1393 before him: 「合并」. Of the twenty-odd small facts I had asked about taking off: 「不用拿」 — they stay.

**Actions**: the commit of branch `phase1387/city-page-facts-app` (`75788f6e8`) taken onto main under this number (another agent's work took 1387): `apps/mobile/components/city/CityBody.tsx` mounts the community page's `FactsBlock` under the rankings and above the five tiles, when the page data has `facts` (phase1386). No new string, no native change. `RELEASE.md`: one line under 2026-12-28.

**Decisions**: merged, not published. An update to the production channel is a release and takes his word each time; main also still holds the swipe-up drawer of phase1326, which he put on hold (「先不要ota」), so an update of this alone would go narrow from the last update's tag. Said to him.

**State of a city's facts**: version 1 with its amended wording on main; 55 cities, 674 facts a page prints, in five languages; the server sends them; the app on main draws them. Not built: the crime line from the FBI's count (unanswered). Not pulled: the reference checkout, while other sessions' jobs run from it.

## 2026-12-28 07:56 UTC — phase1395: on /review a film's photos are headed by their kind, and its lines and facts are in Chinese for a reviewer who reads in Chinese

**Objective**: owner, about to review the ten: 「同一个组别的照片能不能也显示组名出来便于review ？」 and 「review里选择中文 那么台词和facts能显示中文吗？我门应该在生产的时候已经有翻译好的了吧？」.

**What there was**: the facts of a page are in `translations` (139 of the ten boards' 142 lines). A film's lines were not: the app's four languages are written after a film is cut, as subtitle rows of a few words. A board is read before that.

**Actions**
- Kinds: a board's shots carry their kind (`filmKind`, the one the retelling puts them together by); a board that came put together by kind has each run headed by its name and count (`GroupHead.tsx`), on the list and on its own page. Another board says the kind on each photo.
- `lib/review/chinese.ts`, read only: facts by their English; lines from the run (`narration.zh`), else from the subtitles of a cut with the same words, put together again under their lines. By the words the subtitles and the script share, not by time: a line's `startS` is where it was planned and the voice drifts from it. Where a row's number is off by one, the names in it say which line it is of (Dove Lake's last three were).
- `scripts/admin/board-chinese.ts`: a run that stops for its board after its lines were written has them put into Chinese there and then (`run-community-tour.ts`; `plan`, `retell`, `where`, `section`), one ask on the Codex plan: twelve lines, 9 s, 1,800 tokens. Kept on the run by their English, so a line written again since has none; not in `translations`, whose every line is sent to the phones. `pnpm review:chinese` does the boards that have none. A `same` wording under the `translation` track.
- The English is what is kept, marked and voiced; a line with no Chinese is shown in English. A board's own page and the large view show both.

**Tested**: the ten and 20 boards on show, read only: every line in Chinese (107 and 220), 0.6 s for ten. The dragging tests of phase1392 again on the page with headings; a held finger carried past the top edge.

**Remaining risks**: the Chinese put together from subtitles reads in short pieces, and one row in Winnona Park's stands under the line after its own.

## 2026-12-28 07:54 UTC — phase1393.1: eight thin cities asked again by the amended ask; 674 facts on 55 cities

**Objective**: the last of the owner's 「小改动还算v1 补几个就行」 (phase1393): the cities the tidy left thin, asked again.

**Actions**: `facts:ask --city <slug> --again` from the workspace checkout on main, four processes of two: Dallas, Loganville, Dacula, Stockbridge, Villa Rica, Snellville, Sugar Hill, Lithonia. Each keeps its new answer alone; the run put its new lines in the other four languages (174 lines). `reask.log` in `~/.config/percho/session-notes/city-facts-v1-2026-12-28/`.

**Result**: all eight asked and checked, none failed; 91 facts for the eight (they had 73 printable after the tidy), about 52k tokens a city, 0.41M in all. The check put right 5 and dropped 2. `city_facts` now gives 674 facts a page prints over the 55 cities, nine at the least (Dallas).
- The amended ask does what it was changed for: none of the eight says "most residents leave town" bare (Lithonia's has its share, under 1%), a city tax comes with a neighbour's ("Dallas charges a city tax Hiram skips", "City property tax tops Stonecrest’s"), a sidewalk with its street.
- Scores were placed by the code: Dacula High 998 and Lanier High 1,023 under Trade-off, Paulding's district over the state's under Good to know. Snellville has one of each — Brookwood High 1,089 and South Gwinnett High 877 — which the rule puts on opposite lists of one city's page; said to the owner.
- Snellville has its school lines, Sugar Hill its work ("Over 7,000 people work in Sugar Hill").
- Small things are still written here and there ("Main Street has a pizza place and a grill", "The new library is right downtown"): the point he has not answered.

**Next steps**: his word on the city page's look (`/demos/city-page-facts-v1`; the app's change on `phase1387/city-page-facts-app`), on the small things, and on the crime line.

## 2026-12-28 07:48 UTC — phase1394: demo — a metro area's facts thought again from a mover's two decisions, in eight groups, on the same four areas (`/demos/area-facts-v2`); round one refused; nothing kept, nothing built

**Objective**: owner on `/demos/area-facts-v1` (phase1389): 「不要模仿city 要重新开始想这个问题 做大都会区的视频卡片 explore页面加一个facts section 你觉得mover会在意什么 什么信息可以帮他做决策？比如对我天气是很重要的因素你现在都没提到 你再好好想想」. Part: facts (page layer), level area — the Facts section of an area's Explore page.

**Why round one failed** (mine): the city's filters are backwards for an area. "Reads as well with another area's name → drop" and my own "that summers are hot is nothing by itself" remove exactly what an outsider needs measured; "not the averages a weather app shows" and "the film has told it" pushed the basics out (weather: 4 facts of 58, Seattle's a curiosity); the areas it was weighed against were peers, where a mover weighs against HOME, which we do not know.

**What he settled, in order**
- My seven topics (weather first, as the one thing no suburb escapes): 「可以」; facts shown in groups by topic: 「主题分组好」; weather a group that is always there: 「可以」.
- He set Codex's own answer beside mine (「结合codex的回答 … 给我出方案」): an area's facts serve two decisions — move here, and which side to live on; "which side" is the most valuable part (inside and outside a ring road, east and west of a lake, near on a map and a bridge away) — so my "the sides are the film's job, not the Facts'" is taken back; a rate turned into the reader's own sum; crime left to the city and the community (an area is too wide for it to guide anything); one test — could it change the decision to move, the budget, or the range searched. Three levels: area — why move, which side; city — why this city; community — the days lived there.
- On my plan: one ask a topic 「不用单独问 太慢」; what a budget buys 「假设我们不知道预算」; forty minutes 「太长 改进prompt然后同时开跑」; into code once he has read the final 「可以」; no batch of the 107, an area is asked as its film is made 「好」.

**Actions** (`~/.config/percho/session-notes/area-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-topics.txt`, written anew and not from the city's: the reader and the two decisions; ONE TEST with "changes" = move / budget / where; what everyone there knows is what this reader does not, and every fact stands on its own measure; eight groups, each answered with two to four facts — weather, costs beyond the price (a rate as a sum on a plain example), work, life / sides (four where the pages give them), homes (the spread county by county from the Census survey, since the budget is unknown), getting about, schools; what is coming goes in its own group with its state; no crime, no chores, no peers named, the film's lines not given.
- `trial2.mts`: one ask an area, the four at once; each group through `cleanOwnLines` by itself (it keeps eight a side); the check as before with one clause more (a sum worked rightly from the page's own rate is no fault), run beside the Chinese (`zh2.mts`). `build2.py` + `page2.html` → the page, grouped as a phone would group it, and `keys.json`.

**What came back**: 122 facts asked, 120 after the check (Atlanta 31, Seattle 30, Tucson 29, Little Rock 30); every group answered in every area (weather 16, costs 16, work 15, life 14, sides 16, homes 15, getting about 15, schools 13). By "changes": where 58, move 35, budget 27. `cleanOwnLines` refused none. Check: 5 put right, 2 dropped, 22 pages would not open (Census and state data pages). An ask ~44k tokens and four to five minutes, a check ~28k; the four areas asked in under six minutes.

**My reading, as on the page**
- Better: weather has three or four measured facts an area (47 days at 90°F in Atlanta and July nights at 72°F; 3.8 such days and 156 wet ones in Seattle; 68 days at 100°F in Tucson); costs are sums ($2,994 of Georgia income tax on $60,000; $900 on a $30,000 car brought in); homes give the spread ($222,300 in Clayton to $550,400 in Forsyth); the sides have matter (96,000 jobs at Cumberland; trains across Lake Washington since March 2026).
- Not yet: most "sides" facts describe one place and do not set two sides against each other, and Atlanta still has none that says what living inside and outside the Perimeter means; Good to know / Trade-off is forced on neutral facts ("Tacoma is 35 miles south"); a few are light (390 office jobs to come, two swimming beaches), two are of rent; the districts-side-by-side fact was dropped in two areas of four because its source was one district's page; the check again reversed Atlanta's jobs fact (down 14,300 → up 4,400) and left it under Trade-off; Atlanta's weather has no pollen this time — two asks of an area differ, as a city's do.

**Put to him, nothing decided**: whether the direction is settled; a third kind beside Good to know and Trade-off for a neutral fact; for the sides, giving the ask what we already hold (the film's parts, their cities and prices) to find the differences from, in place of a search from nothing.

**Other levels (§11.6)**: nothing of a community's or a city's ask is touched. The draft ask is still `area.facts` v1 on main with its 18 facts on /review.

**Next steps**: his line (「都会区 facts 第二版 v2 | slug: 选 … 不要 n,n | 总评: …」; numbers → `keys.json`) and his answers. Then, on his word: the ask into `buildAreaFactsPrompt`, a `topic` on `metro_area_facts`, an area asked and checked as a city is with a correction that reverses a fact dropping it, the version row in English and Chinese, and the Facts section of the area's Explore page drawn for him first.

## 2026-12-28 07:43 UTC — phase1393: the cities' facts after the owner's read — three sentences every city had, figures over five years old, and who places a school score; still version 1

**Objective**: owner 2026-12-28: 「你来review结果告诉我判断」. I read all 729 facts of the 55 cities and told him: sound and far from the draft, with four things to mend before a page prints them. His answers: a school score's list decided by code, under the state's figure → Trade-off, otherwise Good to know (「好」); the three sentences that came back from city after city kept only where a city has something of its own (「好」); no figure over five years old (「好」); 「小改动还算v1 补几个就行」. The fourth, some twenty small things (parking, a pool's price, a grocery store on the bypass), he did not answer: left as they are.

**What the read found** (`~/.config/percho/session-notes/city-facts-v1-2026-12-28/facts-v1.json`, every fact as it stood)
- School figures in 50 cities, employers or job counts in 53, a part of the city to look in in 46; no crime, no "safe", nobody's who; no portal, forum or scoring site among 180 hosts.
- "Most working residents leave town for work" in 34 cities, sidewalks that stop in 23, a city tax on top of the county's in 17: one sentence with another name in it. The ask's "at least two facts of work" had made the first a filler.
- 49 facts named a year of 2021 or before; read one by one, 15 are counts or shares of 2020 or earlier (jobs, commuting), the rest a study's finding, a housing count or a date in passing.
- School scores: 26 under Good to know, 15 under Trade-off, by the ask's own choice. **I told him Winder-Barrow High's 1040 was on the wrong side; it was not** — its page sets it beside the state's 1077 of the same class of 2022, and I had held it against a later year's figure. Every score with a state figure beside it already sat where the rule puts it. The three with none (Covington's 27% in biology, McDonough High's 52%, Stockbridge High's 65%) had been put under Trade-off by the ask.

**Actions**
- `lib/communities/wider-facts.ts`, the ask: the three sentences are written only with what sets the city apart (a share or a destination unlike its neighbours', a named road or part of the city, the rate beside a neighbour's); a count or a share more than five years old is not written; a fact that states a test score carries `"score":{"here":…,"state":…}`. `scoresPlaced` (PURE): a score under the state's figure goes under `watch`, one at or over it — or with no state figure beside it — under `good`, in the place it had; `askFactsOf` runs it on a city's answer before anything is made of it.
- `lib/content/versions.ts`: a `same` wording under `city.facts` version 1 (key `8c6da8c`), in English and Chinese; no new version, on his word.
- The 55 as they stand (`tidy.mjs` in the session notes, each line checked against what was read before it is touched): 70 facts off the page and kept in the table — 55 as `left_out = 'everywhere'` (27 of leaving for work, 14 of sidewalks, 14 of the city tax), 15 as `'rule'` (the old figures); the three scores with no state figure to `plain_side = 'good'`; Monroe's "trucks can now bypass downtown" given its capital. 729 → 659 facts a page prints. Kept where the line itself has the thing: Johns Creek's and Suwanee's shares, Fairburn's 4%, Dahlonega's 25 miles; a sidewalk named by its road; a tax set beside a neighbour's (Covington, Ellijay, Flowery Branch, Grayson).

**Decisions**: off the page by `left_out`, not deleted and not a reviewer's mark: /review shows them with their reason, and one update puts a line back. A score with no state figure is Good to know rather than left to the ask: with nothing to hold it against, no list should say it is poor — told to him as my reading of his rule.

**Next steps**: eight cities left thin are asked again by the amended ask (Dallas 7 facts, Loganville 8, Dacula, Stockbridge and Villa Rica 9, Snellville with no school line, Sugar Hill and Lithonia with no work left), their lines translated; the result in an entry of its own. Then his word on the city page's look, and on the crime line.

## 2026-12-28 07:40 UTC — phase1392: a community board's photos can be put in another order on /review, the first one with a tap; the ten retold films are boards waiting for the owner

**Objective**: owner, of the ten of phase1391: 「把这10个放到review里 我来审核 应该允许拖拉照片人工调整顺序 尤其是选择第一张」.

**Actions**
- The ten are boards on /review (their note begins "Retelling v9, one of the first ten"). The 14 older boards beside them are of `lines.retell` v8, made before the batch was stopped: the batch will replace them.
- Moving photos, on the list and on a board's own page: dragged with a mouse, or with a finger after holding it a moment (`drag-photos.tsx`, pointer events, no new dependency); an arrow on each photo makes it the first. `lib/review/order.ts` (PURE): a photo goes under the line of the photo it is dropped beside; the only photo of a line takes its line along, so no line is ever left bare. The order is kept in the browser, as marks are.
- It goes with the board's answer (`order` on `pass`, `send-back`, `retell`), so what is passed is what was looked at. `reorderBoard`: `reorderedFilm` (`tour-orchestrator/reorder.ts`) puts the run's shots in it, keeps every line's words and facts, and shares a line's words out again over its photos where it gained or lost one. Marks go by the photo's new place.
- "Write the lines again for this order": a new board command `retell` (`mac.ts`, `mac-report.ts`): the Mac runs `--steps retell`, never `--regroup`, and opens the next version for a person to read. A film put in order by a person is marked so (`retold.regroup: false`), and a later send-back does not put it together by kind.
- The seconds on a board were the clips' plain sum: Ridge Mill read "101" and runs 89. Now less the crossfades.

**Decisions**
- The lines are not written again by themselves when a photo moves: he may only want another opening picture, and lines he has read would change. The page says when the film opens on another line than it did, and offers the rewrite.
- A community's boards only: a city's and a metro area's lines carry figure cards tied to their pictures.

**Tested**: over the 24 boards waiting, read only: nothing changes when nothing is moved; each of the 610 photos made first in turn, the film's length moves by 3.8 s at most. In Chrome with three of those boards on a throwaway page: dragging, tapping, both pages, a reload, a swipe that scrolls and a held finger that drags.

**Remaining risks**: a film at ninety seconds can come out a few over after a move; nothing stops it.

**Next steps**: his answers on the ten, then the other 580.

## 2026-12-28 07:13 UTC — phase1391: the films on show told again by `lines.retell` v9 — ten cut off air for the owner to watch (`/demos/retell-v9-ten`); the other 580 wait for his word

**Objective**: owner: 「根据最新的进展 开始重跑已经上线的所有的community的台词和编排 先给我总结现在管线的状态和版本然后出计划」. The plan he answered: ten films first, off air; once he has passed them the other 580 are told, cut and put on show by themselves (「可以」), what fails a check going to a board on /review; the 43 remade on the 27th start from the film they had before that day (「可以」); Stream is cleared of replaced films when it is nearly full (「快满了就把旧的删一删」).

**Where it stood**: 590 community films on show, none by v9. Lines: 162 a line a section, 390 told new (v5–v9), 38 told again on the night (v6/v7).

**Issues — found before starting**
- **A retold film took back an old track.** The 160 new tracks of 2026-12-25 were put on the cuts alone (`swap-film-music.ts`, sound only); the runs behind them still name the track before. A copy of a run is cut with the run's track, so 15 of the 39 films put on show at 05:20–06:22 play an older one, and 138 of the 590 would have. The batch now gives each copy the track of the film on show (of the film before it, where that is one of the 15).
- Stream holds 1,414 of 2,000 minutes and 590 films need 825: the batch reads the figure before each cut and runs `prune-superseded-films.ts --days 0.25 --apply` at 1,850.

**Actions**
- `~/.config/percho/session-notes/retell-v9-2026-12-28/batch.mts` (`ten` | `live` | `run`), run from ws7 so that nobody's pull moves the code under it. A film that fails is tried once more, then the batch stops. A film put on show gets a board that says nobody passed it.
- The 20 copies of runs the stops of the night left behind (no board, no cut, the same research as an older run) are deleted; kept in `leftovers.json` beside the script.
- The ten, drawn at random (three never looked up around, two in-town, one of the 43): told and cut in 12 minutes, none failed. Checked: all off air, the films on show unchanged, the music theirs, every video plays, 67–91 s.

**What the ten show**: a film is as good as its Facts. Ridge Mill (1 Fact) opens on a fire station's room for hire, Hollydale (4) on a sidewalk; Medlock Bridge's schools are a bare list. 42 of the 590 have two Facts or fewer.

**Decisions**: no rule is added to the prompt (his word of the 28th).

**Next steps**: his word on the ten, then `run` under launchd. Then phase1390 (branch pushed, not merged): every version begins again at 1; it is merged and its migration pushed when the batch has ended, since the batch writes stamps by the old numbers.

## 2026-12-28 07:01 UTC — phase1389: demo — a metro area's facts asked a new way, from what a community's and a city's settled on, on four areas (`/demos/area-facts-v1`); nothing kept, the draft ask still on main

**Objective**: owner 2026-12-28, the cities' facts being at version 1 and on show: 「你review现在community and city facts 现在开始做大都会圈的 facts」. The area's ask of 2026-12-25 he had refused with the city's (「同样的 需要改进」) and left for after the city. Part: facts (page layer), level area. A first round for him to read; nothing built.

**Read first**: the community's ask and check (`own-lines.ts`, `facts-check.ts`, facts v1), the city's (`buildCityFactsPrompt`, `city.facts` v1) and the six rounds that led to it, the 729 facts the 55 cities print (Atlanta's, Johns Creek's and Marietta's in full), and what is kept of areas: 107 rows in `metro_areas`, all inactive; 18 facts of the draft ask for Greater Atlanta and Greater Seattle, on /review only.

**Actions** (all in `~/.config/percho/session-notes/area-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-area.txt`: the city's version 1 turned to an area. The reader moves in from another state and chooses an area, then a side of it; the three or four AREAS beside it are named first (`beside`); a fact is so of the whole area or sets one side or county against the others, never one city's. Nine questions: which side to live on; what a home here is that it is not elsewhere; what owning costs beyond the price; where the work is; an ordinary week; the schools in public figures (the largest districts side by side by one figure, in one fact) and in how they work; what the year is like to live through; what one can do here only; three years on. The five tests, the other area's name put in the line, the chores sentence, eight a side, a fact of the sides, a school figure and two of work where pages give them, plain words by the ask itself. Sources are the state's and the region's; a moving company's page and a "moving to…" guide are none. The lines of the area's film are given as already told. No crime.
- `trial.mts ask` then `check` (the community's check, "neighbourhood" said as "area"), by the production model with search, through `cleanOwnLines({ wider })`. Four areas: Greater Atlanta and Greater Seattle (the two with a film), Greater Tucson and Greater Little Rock drawn by lot from the other 105 (`draw.mts`, sha1 of `20261228` + slug). `zh.mts`: Chinese by the pipeline's `linePrompt`; `prompt-zh.mts`: the ask in Chinese. `build.py` + `page.html` → the page and `keys.json`.

**What came back**: 58 facts after the check (Atlanta 14, Seattle 15, Tucson 16, Little Rock 13). By question: sides 5, homes 5, money 10, work 9, the week 7, schools 5, the year 4, only here 9, three years 4. `cleanOwnLines` refused none. Check: 59 read, 2 put right, 1 dropped, 11 pages would not open (six of Seattle's fifteen: Washington's own sites). An ask ~37k tokens, a check ~16k; the whole round with the Chinese about 0.26M, the Codex week at 8% before it.

**My reading, as told to him on the page**
- Stands: work, schools, money, weather and "only here" brought things of weight a mover would not know in all four (3% of a car's value on bringing it into Georgia; Washington's income tax over $1 million from 2028; over a third of Seattle-area homes without air conditioning; middle-school maths in four Atlanta districts beside the state's; Delta and Northside with 74,000 jobs).
- Weakest where an area matters most: "which side" has one or two facts an area and they are of train lines, not of what differs between sides; nothing of Atlanta inside and outside the Perimeter. The next round's first change.
- A few are one town's or one county's (Oro Valley's express bus, Conway's none, Cobb's school tax at 62), a few small (a sewer charge set by winter water).
- The check turned one fact round and left it on its list: Atlanta's "lost 2,700 jobs in a year" under Trade-off became "gained 4,400" by the next month's release, still under Trade-off. To be handled when built: a correction that reverses a fact drops it.
- Districts set side by side show which is lower (DeKalb 31% against 47–49%): the state's figure, the same for each, no word added; his to say.

**Put to him, nothing decided**: whether the nine questions are right; whether the year's weather stays (he called a city's flood zones and storms 「没意思」; my advice is to keep it for an area); districts side by side; crime — none by the model here, and a line by code only with his answer on the city's.

**Not done**: no second ask from Codex, as the city's first round had — this one starts from what six rounds settled. No blind judging (phase1377: it measures which search was luckier). The draft ask is still `area.facts` v1 on main and its 18 facts on /review.

**Next steps**: his line (「都会区 facts 第一版 v1 | slug: 选 … 不要 n,n | 总评: …」; numbers → `keys.json` beside the page) and his answers. Then the second round on the same four, the sides first. Once settled: the ask into `buildAreaFactsPrompt`, an area asked as a city is (plain words by the ask, the check with "area", newest answer alone), the track's version row in English and Chinese with the draft numbered no more, and the 107 on his count (about 5.7M tokens by this round's use).

## 2026-12-28 06:50 UTC — phase1388: demo — a city's page with its Facts, as the app draws it (`/demos/city-page-facts-v1`); the app's change waits on its branch

**Objective**: the sample I owed the owner before a city's page prints its Facts on phones (his 「好」 of 2026-12-28 to step 4; phase1386 is the server's half).

**Actions**
- Branch `phase1387/city-page-facts-app` (pushed, NOT merged; `75788f6e8`): `apps/mobile/components/city/CityBody.tsx` mounts the community page's `FactsBlock` under the rankings and above the five tiles — two lines a side, "All N ›" opening every fact with its source. No new string, no new style.
- Seen in the app itself: the branch's bundle (`expo export:embed`) put into the kept 1.3.0 simulator build, on the spare iPhone 17e, opened at `percho://city/decatur-ga` and driven by the XCUITest harness; it reads production, so it shows Decatur's facts of version 1 as asked an hour before. Two captures: the page, and the sheet behind "All 14 ›".
- Page `apps/web/public/demos/city-page-facts-v1/`: the two captures, where the block sits, what is and is not done.

**Issues**: the first `app:translate --lines` for the 55 cities translated nothing — zsh does not split an unquoted variable, so the 55 slugs went in as one name ("0 of 1 place(s) have a film"). Run again through `xargs`: 2,676 page lines, 1,431 to translate; running as this is written.

**Next steps**: his word on the place and the look; then the branch is merged (its number taken again from main: another agent's branch also says 1387) and sent to phones — and before any update from main, the hold on the swipe-up drawer (phase1326) is dealt with as its note says. The crime line awaits his word.

## 2026-12-28 06:44 UTC — phase1384.1: the facts of every city on show are of version 1

**Objective**: the redo the owner said 「好」 to on 2026-12-28: the 55 cities on show asked again by version 1 of a city's facts (phase1384), the first ask's facts replaced.

**Actions**
- launchd `com.percho.city-facts-v1` → `~/.config/percho/session-notes/city-facts-v1-2026-12-28/redo.mjs`: `facts:ask --city <slug> --again` for each city, eleven at once, from the workspace checkout `Percho-ws7` on main (jobs of other sessions were running from the reference checkout); what was left was read off the stamps. 06:06 to 06:43 UTC, one pass. The job booted out and its plist removed when its log said "done" (launchd had started it again every half minute once it ended, each time to find nothing left).
- Before it: `city-facts-before-v1.json` in that folder (29 facts of Dawsonville, Marietta and Suwanee by the draft ask, their three stamps already on 0 by `20261228060000`).
- After it: `app:translate --apply --lines <the 55> --city` for the new lines in the other four languages (phase1386 put a city's facts among its lines).

**Result** (`tally.mjs`, `redo-results.json`)
- 55 of 55 asked and checked, none failed. `city_facts` holds 731 facts, one answer a city, nothing of the draft: 729 a page may print (392 Good to know, 337 Trade-off), 2 kept off by the rules. Every city has at least ten; the fewest are Dacula, Grayson and Loganville with 10, the most Johns Creek and Fairburn with 16.
- The check: 20 put right, 8 dropped, 32 on pages it could not open (Atlanta 7 and Stone Mountain among them), which stand unread.
- 3.0M tokens, 55k a city with its check, 273 s a city; 37 minutes in all.
- Stamps on `city.facts`: 55 on version 1, the three of the draft on 0.

**Remaining risks**: the 32 unread facts are as the ask wrote them. No page prints any of this yet: the server sends it (phase1386) and the app's block is on a branch for the owner to see first. The reference checkout `~/Workspace/Percho` asks a NEW city's facts by whatever it was last pulled to; it is behind phase1384 until its next pull.

**Next steps**: the app's city page with its Facts, seen in the simulator and shown to him; his word on the crime line; then a metro area's facts.

## 2026-12-28 06:34 UTC — phase1385: nobody else's story in a film's lines is on main, on his word (`lines.told` v10, `lines.retell` v9, `place.facts` v6); he starts the batch himself, in another thread

**Objective**: owner, having seen `/demos/no-stories-v1`: 「这版本可以 上线 然后我在另一个thread里开始批量全部重跑」.
**Actions**: the branch rebased and merged as tried; what it holds is in the entry of 06:20 below. The three version rows are dated to the merge. `pnpm check` passes. The reference worktree is brought up to main, which is where the batch and the board loop run from; the board loop starts each batch as a process of its own, so it needs no restart.
**Decisions**: the three lines marked yellow on the page (llamas at a bridge's opening, a sculpture's move, a pool party) are left to the rule as it stands: he passed this version and said nothing of them.
**For whoever starts the batch**: not started here. `STOPPED` is still in `~/.config/percho/session-notes/retell-batch-2026-12-28/`, and `results.jsonl` holds the 13 boards of v8 and the films "left" as rendering, which `batch.mts` passes over: move it aside (`results-v8.jsonl`) before removing `STOPPED`, or those are not told again. About a dozen copies of runs made on the 28th have no board and no cut: leftovers of the stops.

## 2026-12-28 06:20 UTC — phase1385, phase1387: nobody else's story in a film's lines — eight films tried, nothing written (`/demos/no-stories-v1`); the retelling batch stopped on his word; the code waits on its branch

**Objective**: owner, of Kirkwood's new cut ("Real estate agent Ashley Derrick used to bring clients to Taproom Coffee. Then she bought the place."): 「不是说过了不care别人的故事吗？这个故事怎么还在 帮我查查」. Then 「停」 to the batch, and 「好」 to the past being told only where it can still be seen. Part: the lines (lines layer), and for new films the place facts they are told from.

**Why it was still there**
- His ruling of the 27th (「buyer为啥想听别人的故事 除非真实的特别有意义的」) stood in the prompt as "Other people and the past earn their time only when they change what you see or do here today": the writer's to weigh. Two lines down the same prompt said "People are named for what they started, built or run".
- The search for a place's facts asked for "who started it, and why here". The runs behind 443 of the 590 films hold 2,025 facts of the kind `people`, and a retelling searches for nothing new.
- Nothing checked it. In the 44 films retold by then, at least ten lines in seven films were an owner's, a founder's or a cook's story; Edgewood's film on show tells the Taproom one too, and two more.
- The writer had better: of Taproom it held "on the first Saturday of every month rescue dogs come to the patio", and chose the owner.

**Actions**
- Batch: `STOPPED` written, `com.percho.retell-batch` booted out at 06:03 UTC; the session that ran it told, and it stands by. 13 boards were done by v8. Copies of runs cut off mid-film have no board (a dozen); to be removed by whoever starts it again.
- Branch `phase1385/no-other-peoples-stories` (`dcb997775`, pushed, **NOT on main**; `pnpm check` passes): `lines.told` v10, `lines.retell` v9, `place.facts` v6.
  - `forTheBuyer` (`tour-orchestrator/place-facts.ts`), for a new film and a retelling alike: no fact of the kind `people`; of somewhere to eat or shop none of the kind `history` either; none whose words tell of its owner, founder or chef, a "changed hands" warning among them. A place with no `use` or `event` left is given its own sentence from the page (`pois.note`, "what a buyer could do there").
  - One sentence of the prompt in place of the soft one (`THE_VIEWERS_OWN`); the story of a business is among what may never be said; "people are named for…" is gone, and so is "the one story a stranger would repeat at dinner" (`mustKnow`, for a community with no Facts).
  - A line over another place that names an owner, founder or chef is sent back (`tellsOfItsOwner`).
  - The search no longer asks who started a place, nor what a shop was before.
- Trial, nothing written (`~/.config/percho/session-notes/no-stories-2026-12-28/`: `trial.mts` swallows every write, `ask.mts`, `reach.mts`, `page.py`): Kirkwood, Edgewood, Tuxedo Park, Seven Hills, Downtown Alpharetta, Candler Park, BridgeMill, North Buckhead. Two rounds.

**What the eight show**
- Stories of owners, founders and cooks: 11 lines before, none after. 63 to 88 seconds; no problem left in any.
- Three lines still tell of something past (llamas at a bridge's opening; a sculpture's move; one pool party): marked on the page, his to say.
- The new search, on Kirkwood and Downtown Alpharetta: no owner in either; of the same places it found a covered patio, workshops on the first and third Thursdays, two-hour lessons at the wheel.

**Decisions**
- By the fact's words as well as its kind: Gigi's founding was filed under `history`.
- The place's own sentence only where no use or event is left. Given beside one (the first round) it was told in its stead — Kirkwood lost the dogs again — and read as an advertisement.
- No example in the new sentence: examples are copied (the where trial of the same day).
- Lost with the kind `people`: a few that said who may use a place ("for members and their invited guests"). The community's own Facts hold the ones that matter.
- Other levels (§11.6): the city's and the metro area's scripts have prompts of their own and are not changed.

**Found, not mended**
- Of 3,389 places (schools apart) in the 452 films whose places were looked up, 2,699 keep a use or an event, 631 fall back to the page's sentence, 59 have the past alone or nothing. Those lines are plain ("For pizza, there's Fellini's on Roswell Road"). Looking such places up again by the new search would mend them: his call, not begun.
- 138 films have no place facts at all, as said on the 28th at 02:44.

**Next steps**: his word on `/demos/no-stories-v1`. Then the branch rebased and merged, and the batch begun again from its first film: all 590, the 13 of v8 and those he passed by v6 and v7 with them, ≈ 8.6M Codex tokens, no cash until he passes a board.

## 2026-12-28 06:16 UTC — phase1386: a city's page data carries its Facts; the app does not draw them yet

**Objective**: owner 2026-12-28, of a city's page printing its Facts (step 4 of `/demos/city-facts-v6`): 「好」. I had told him the app's part would be shown to him first. This is the server's half, which no buyer sees: the city's page data gains `facts`, and the app on phones today ignores a field it does not know.

**Actions**
- `lib/cities/facts.ts`: `cityPageFacts(rows)` (PURE) — a city's newest answer by `factsOfPage`, without the lines a reviewer marked on /review (`droppedLines`) and the ones the rules keep off; nothing when that leaves no fact or the answer is not in plain words. `fetchCityFacts` reads `city_facts` with the service role (RLS on, no policy), as `detail.ts` already reads the city's price and film; only what a page prints leaves it.
- `lib/cities/detail.ts`: `fetchCityDetail` puts `facts` on the page data, read as the page is asked for, like its hazards and crime row. `packages/shared/src/city.ts`: `CityDetailDTO.facts?: CommunityFacts`.
- `lib/lang/lines.ts`: `cityLines` lists each fact's line and the sentence under it, so `app:translate` puts them in the other four languages. `scripts/admin/wider-facts-ask.ts`: a city asked and kept is translated as the run ends (`--no-translate` leaves it).
- Tests: `facts.test.ts` (the newest answer alone, a marked line and a left-out one off, nothing for an unworded answer), a city's facts among its lines.

**Decisions**: read at request time, not written into `cities.profile`: a city has no step that writes its page from tables, and a fact marked on /review should be gone with the next read. No new policy on `city_facts`: the table holds what a page must not print (left out, dropped) beside what it may.

**Next steps**: when the 55 are asked (`com.percho.city-facts-v1`, running), `app:translate --apply --lines <the 55> --city`; then the app's half on a branch — `FactsBlock` first in `CityBody`, as on a community's page — seen in the simulator and shown to him before it is merged. The crime line still awaits his word.

## 2026-12-28 06:02 UTC — phase1384: a city's facts, version 1 — the ask the owner settled, written in plain words by itself and held against its pages; the 55 cities on show to be asked again

**Objective**: owner on `/demos/city-facts-v6`, of writing that version into the code: 「好 这个记为v1」; of asking the 55 cities on show again (about 2.9M tokens of the Codex week, the first ask's 47 facts replaced): 「好」; of a city's page printing its Facts: 「好」 (a sample first, as I told him). The crime line written by code from the FBI's count was step 2 of the four on that page and is the one he did not answer: not built here.

**Actions**
- `lib/communities/wider-facts.ts`: `buildCityFactsPrompt` is the ask of phase1381 word for word (`prompt-final.txt` of the session notes; two paragraphs wrapped again): the cities beside it named first, nine questions, the five tests, the next city's name put in the line, a school figure and two facts of work where pages give them, eight a side (`OWN_LINES_ASKED`), plain words, `beside` / `test` / `q` in the answer and none of them kept. What the city's page prints goes in under "On this city's page already".
- `lib/communities/facts-ask.ts`: a city's answer is taken as a community's — its words are its plain words (`wordedAsFound`), each fact is held against its page (`buildFactsCheckPrompt(…, 'city')`: "a city in GA", "the whole city"; a community's check is word for word what it was), and a city asked again keeps its newest answer alone (`dropOtherAnswersOf`). An area's is as it was: found in its pages' terms and worded by two more runs.
- `lib/communities/own-lines.ts`: "Public Safety" as an agency's name is taken out before `NOT_SAID` is asked; Marietta's largest employers had been refused for "Cobb County Public Safety".
- `lib/content/versions.ts`: `city.facts` begins at version 1 with this ask (key `6459af5`, since 2026-12-28T06:15); the ask of 2026-12-25 is a draft and numbered no more. Migration `20261228060000_city_facts_first_version.sql` puts the stamps it wrote on 0 (three cities). `prompts-today.ts`: the city's check is among the track's prompts.
- `scripts/admin/wider-facts-ask.ts` (`facts:ask`): says what the check did, and gives the check the city's state. `docs/pipelines/content-pipeline.md`: a city's facts stand at version 1.
- Tests: the city's ask (nine questions, eight a side, schools and work, no crime, never a subdivision), a city's answer checked and its older answer deleted, an area's still worded, the check's words by level, the agency's name.

**Tried through the code** (`facts:ask --city grayson-ga --dry`, nothing kept): 11 facts, 224 s, 53k tokens, the check dropped one.

**Decisions**
- Version 1 covers the ask and its check. The crime line is not part of what a model writes and will be a step of its own, on his word.
- The 55 are asked from this workspace's checkout, not the reference one: another session's batch runs there, and a pull under a running job lost half a lot on 2026-12-27.
- `factsAsked` counts a kept answer of the draft as asked. All three such cities are on show and among the 55, so none is left on the draft; a city not on show has no facts.

**Remaining risks**: the check drops a true fact whose line has one wrong word (two of ten in the trial); a page the check cannot open leaves its facts unread; two asks of a city differ by several facts. A school figure under the state's comes back under Trade-off by the ask's own choice — said to the owner with the result.

**Next steps**: `echo | pnpm db:push`; the 55 asked (`facts:ask --city … --again`, several at once), the count and the totals in an entry of their own; then the sample of a city's page with its Facts, and his word on the crime line.

## 2026-12-28 05:58 UTC — phase1383: a retold line that reads a distance out as a decimal is sent back; where the batch stands

**Objective**: reading the first ten v8 boards (owner: 「直接出渲染不用等我review 有10个新视频的时候给我review」), two of ten said "one point six miles", "two point four miles": a guide's label figure read out. `MILES_RULE` forbids it and nothing checked it.

**Actions**: `readRetell` sends such a line back (a `same` entry under `lines.retell` v8: nothing in the ask changed). Boards made before it that say one are told again.

**Where the batch stands**: the owner passed boards himself on /review at 05:17 and 05:45 UTC, forty in all, of the wording before v8 (v6/v7: the county and the nearest town). Those are his passes and are left alone: each renders and goes on show as he asked, and is told again (v8) on a new board once it is. The v8 batch makes a board a film beside them. No board is passed by me: the first ten v8 films are cut off air from their boards' runs for him to look at, and a pass stays his.

## 2026-12-28 05:45 UTC — phase1382: where a community sits is a few facts among its own, not a part of the retelling's prompt (`lines.retell` v8); the batch of all 590 boards begun again

**Objective**: owner, on v7's first 37 boards: 「还是感觉不对 只看第一句 千篇一律 并且所有的都没有位置距离数字的信息 你说那么多county名字我也不知道他在哪」; on a version that gave every film its miles from downtown Atlanta: 「要灵活的描述位置 不要只用亚特兰大一个参考系 … 不要写死这第一句话！！！」; and then, of a rewritten section: 「想了想算了不值当 不要专门的为了描述位置一句话写这个prompt 可以把它加给旁白的prompt」. Shown ten told that way he chose 「b」 (as it is: some films give no miles) and 「现在开始批量做」.

**What went wrong, in order** (mine): (1) the films on show were researched before v8, so I told where from the map — county and the nearest towns by a straight line — where what he had passed (`/demos/research-v8-v1`) was research's own sentence and the places it named; I did not say it was a lesser thing. (2) Asked why the boards' first lines were worse, I took the fault for the sentence standing alone and forced it into the naming sentence with the county required (v7): thirty-seven first lines of one shape, no figure in any. (3) I then required Atlanta's miles in every first line (branch `phase1376/where-from-research`, with a `sits` ask of its own; **abandoned, never merged**): one reference for every film. Each mend was another rule on one sentence.

**Actions** (`lines.retell` v8, key `6412faa`):
- The WHERE IT SITS section, v7's three checks and the first-line clause on where are gone from `tour-orchestrator/retell.ts`. `whereFacts` (`tour-steps/opening-where.ts`) gives a few facts — "Downtown Canton, the city in its address, lies about 6 miles by road to the northeast.", the same for the two other nearest cities and for the core city of the biggest metro area within a hundred miles, and the county with whose limits hold it — which stand among the community's own facts (`[f…]`). One line asks the writer to place it early for a stranger with one or two of them, as it chooses. Nothing is asked of a model for it and nothing checked.
- The facts are kept on the run (`where_facts`): the free router answers one caller at a time (eight of ten trial films got straight-line miles with three running), so the batch reads them one at a time before it tells, and a send-back tells from the same. `roadMiles` tries four times; miles it cannot get are in a straight line and the fact says so.
- Tried on the ten, nothing written: six or seven ways of saying it in ten; three give a figure; two say the county and "outside …'s city limits" (the county fact, copied). I offered to drop that fact; he chose to go as it is.

**Next steps**: all 590 on show to boards (the fifty first: the 37 open boards are replaced), under launchd, first failure stops it; he reviews, a pass renders.

## 2026-12-28 05:44 UTC — phase1381: demo — a city's facts, the version to go to production, on ten cities (`/demos/city-facts-v6`); nothing kept, nothing built

**Objective**: owner. Of the crime line, after asking whether a figure, violent crime alone and the placement rule break the fair-housing law (answered from HUD's letter of 2026-04-24, read in full: none does by itself; what is left is a pattern in which cities fall under Trade-off, state law on expansion, private suits; a lawyer's read before live listings stands): 「暴力only」, the placement rule 「好」, a threshold of 10,000 residents 「好」. Then 「给我最终版本」.

**Actions** (session notes `~/.config/percho/session-notes/city-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-final.txt` = phase1380's ask without its tenth question: nine questions (where life happens; which part of it to look in; which side of what line; what owning costs against next door; an ordinary week; what one can do here only; three years on; schools in public figures and in how they work; where the work is), the cities beside it named first, the five tests, the next city's name put in the line, the chores-and-small-savings sentence, a school figure and two facts of work where pages give them, eight a side. Crime is again under "not facts": the ask writes none.
- The crime line is the code's (`build6.py` stands in for it): "Violent crime: N per 100,000 residents" / "<Department>'s count for 2025, as reported to the FBI. Georgia's figure was 305, the country's 330." — for a city with a department of its own, a full year at the FBI and 10,000 residents or more (`population.json`: the page's own census figure; 11 of the 55 on show are under it, Cumming has no figure); under the state's figure → Good to know, over → Trade-off; last on its side. `fbi.json` gained Decatur (`GA0440100`, 131) and Kennesaw (`GA0330600`, 190).
- `OUT=trial7.json V=final`: ask and check on TEN cities — the six of the rounds before and four drawn by lot that no wording was tuned against (Decatur, Kennesaw, Tucker, Grayson: the next four of the draw of phase1376). `trial.mts` lets "Public Safety" through as a name and no longer lets any fact say "crime".

**What came back**: 129 facts, 13 a city; schools 14 and work 25, both in every city. Crime line: seven cities (Milton 34, Johns Creek 40, Suwanee 131, Decatur 131, Kennesaw 190, Alpharetta 220, Marietta 291 — all under Georgia's 305, so none under Trade-off here), three without (Lithonia and Grayson under 10,000; Tucker policed by DeKalb County). The four new cities read as the six do: Decatur — the train on the square, Decatur High's SAT, a school tax break at 70, tuition for a pupil from outside, 7,200 government jobs downtown; Tucker — Ricoh 780, Quest 548, PepsiCo 413, 26,871 jobs. Check: 132 read, 2 put right, 3 dropped, 6 pages would not open. ~36k tokens an ask, ~16k a check.

**Issues told to him**
- The check dropped two true facts of employers (Decatur, Kennesaw): the line said "lead hiring" where the page ranks by how many are employed, and a wrong word is not one of the three faults the check may put right, so it dropped them.
- Tucker: six facts rest on the city's PDFs, which the check could not open; they stand unread.
- Two asks of one city still differ by several facts; asking twice was never answered and is not in this version.

**What going live takes** (on the page; awaiting his word)
1. The ask into `buildCityFactsPrompt` with a `city.facts` version row in English and Chinese; a city's ask written in plain words by itself and held against its pages as a community's is (`askFactsOf`), its newest answer in place of what it had; `NOT_SAID` not to refuse an agency's name.
2. The crime line as a step of its own beside `city:crime`: an ORI for every city with a department, the threshold, the sentence in the five languages by fixed words.
3. The 55 on show asked: about 2.9M tokens, 4–5% of a Codex week; the first ask's 47 facts replaced as each is asked.
4. A city's page printing Facts: today they are on /review only; the app's city page has no such block. An app change, shown to him first.

## 2026-12-28 05:23 UTC — phase1380: demo — a city's facts with the work question made fuller, on the same six cities (`/demos/city-facts-v5`); nothing kept

**Objective**: owner on `/demos/city-facts-v4`: 「工作还是单薄 可以讲比如都有哪些大公司 不同的行业 多少个就业等等等 好几个我一个都没看到 再改改」. That page had four facts of work in six cities, and none in Alpharetta, Suwanee or Lithonia.

**Actions** (session notes `~/.config/percho/session-notes/city-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-five.txt` = phase1379's ask with question 9 rewritten — the largest employers by name with how many each employs (the city's yearly financial report lists its ten principal employers; the economic development office the head offices and who is arriving or leaving), the industries the jobs are in and which is largest, how many jobs the city holds beside how many of its residents work, whether residents work in the city or leave and for where, the districts where offices and plants stand, every figure with its year; the clause on internet for work at home is gone — and one sentence in "two lists": where the pages give them, the lists hold a school figure and at least two facts of work (the community ask's own way of keeping a question from being crowded out).
- `OUT=trial6.json V=five` ask and check on the six; `zh.mts`; `build5.py` + `page5.html` → the page, with a summary of each city's work facts above the cards. The FBI line and the four questions of phase1379 stand on it as before.

**What came back**: 76 facts (63 the round before). Work 14, in every city: Alpharetta — about 900 technology companies, Morgan Stanley 2,500 with ADP 2,200, Equifax 2,100, Jackson Healthcare 2,000, Fiserv 1,907; Johns Creek — Alcon 1,700 and Emory Johns Creek Hospital 1,100, 28,166 jobs with professional and technical services first, 92% of working residents leaving; Marietta — Wellstar Kennestone 4,255, 14,859 jobs in health and social care; Milton — 11,613 jobs, Deerfield the centre, Fulton County Schools 962; Suwanee — no employers by name, education 14% of jobs, 93% leave and 19,229 come in; Lithonia — one fact, under 1% work in the city. Schools 9, in every city (Milton High's AP pass rate and Alpharetta High's SAT new). Check: 80 read, 2 put right, 4 dropped, 4 pages would not open, 1 correction not taken.

**Issues**
- `cleanOwnLines` refused Marietta's fact of its largest employers: its "why" names "Cobb County Public Safety", and `NOT_SAID` refuses the word "safety" anywhere. Put back by hand in the trial (its place in the answer is not on record; it stands beside the other fact of work) and Marietta checked again. Before any of this is built, the rule must let an agency's name through.
- Crime by search again: Marietta two facts, each with Georgia's rate set beside the department's own from somewhere else — the check dropped one and disputed the other; Suwanee the police's response time; four cities nothing. The line written from the FBI's count is still my advice.

**Next steps**: his line (「城市 facts 第五版 v5 | …」; numbers → `keys.json`), and the four answers still owed from phase1379 on the crime line. Then the build as listed there, with the `NOT_SAID` fix.

## 2026-12-28 05:04 UTC — phase1379: demo — a city's facts with school figures, work, and crime as the FBI counts it, on the same six cities (`/demos/city-facts-v4`); nothing kept

**Objective**: owner's answers on `/demos/city-facts-v3`. Schools: 「可以不说好坏但是可以展示一些公开的数据侧面反映好坏？」. Flood zones, storms, a dam, crash spots: 「没意思」. Of "no crime, no safe": 「有咩有什么数据可以展示的 不直接说好坏」, and of crime in Facts: 「要放 但是你要注意别碰线」. The three questions: 「留」. Which part of a city goes to which school: 「不用」. Eight a side: 「先全部保留 8？」 — kept. Asking each city twice: not answered, not done.

**Actions** (session notes `~/.config/percho/session-notes/city-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-four.txt` = phase1378's ask with two questions rewritten. 8: public figures a buyer can judge by, from the state's education department or the district (test results, SAT or ACT averages, courses for college credit, pupils to a teacher, spending per pupil, schools over capacity), each with its year and the state's figure beside it, "the figure speaks", never a figure of who the pupils are, never which part of the city goes to which school; then how the schools work, as before. 10: what the public figures say of crime and policing — the city as a whole, official counts only (the FBI, the state's bureau, the department's yearly report, the city's own survey), never a word of ours for it, never a part of the city, an incident or who; the hazards are gone. "How good the schools are" and "how safe it is; crime" left the not-facts paragraph.
- `trial.mts`: a fact of question 10 is held to every rule of `cleanOwnLines` but the one that refuses the words "crime" and "safety" (masked for the call, put back after). In production that rule would need the same door, for a city's fact of that question only.
- `OUT=trial5.json V=four` ask and check on the six; `zh.mts`; `fbi.json`: violent crime for each 100,000 residents in 2025 from the FBI's Crime Data Explorer for the three cities the Safety tile does not have yet (Marietta `GA0330300`, Milton `GA0605700`, Lithonia `GA0440700`; four calls on the public key, to files in the scratch folder), beside the three it has (`city-crime.json`). `build4.py` + `page4.html` → the page.

**What came back**
- Schools, 7 facts, a figure in five cities of six: SAT averages by high school beside the state's (Johns Creek High 1218 and Northview 1268 against Georgia's 1030; Innovation Academy 1281; North Gwinnett High 1165; Marietta City Schools 1092), Lithonia High at 103% of its capacity; Milton none this time. Work 4. Two of the school figures stand among a side's first two.
- Crime by the ask's own search: ONE fact in six cities (Marietta, from the department's 2025 report: property offences down 36% in five years). Searching does not find these figures.
- Crime from the FBI: all six have a full year. Per 100,000: Milton 34, Johns Creek 40, Suwanee 131, Alpharetta 220, Marietta 291, Lithonia 390; Georgia 305, the country 330.
- 63 facts in all (Johns Creek 8 where the round before had 14: the search again). Check: 64 read, 3 put right, 1 dropped. ~34k tokens an ask, ~14k a check.

**Proposed to him, nothing decided**
- The crime line is WRITTEN BY CODE from the FBI's count, one sentence for every city ("Violent crime: 40 per 100,000 residents" / "<Department>'s count for 2025, as reported to the FBI. Georgia's figure was 305, the country's 330."), not searched and not worded by a model. It shows a number: that takes back 「不显示具体数量」 of 2026-11-24, so it needs his yes.
- How it keeps off the line, as told to him: the whole city only; the department's count as the FBI has it; the figure and the state's, no adjective; the same sentence for every city; nothing of who.
- Told to him as open: which list it goes under is itself a judgement (now: under the state's figure → Good to know, over → Trade-off, the same rule for all); a very small city's rate jumps (Lithonia, some 2,600 people: 390 is about ten reports a year) — a note, or no line, for such a city is his to say; violent crime only is my advice (Suwanee's property rate is two thirds over the state's for shop theft over a small population).

**Next steps**: his line (「城市 facts 第四版 v4 | …」; numbers → `keys.json`) and his answers: the number shown or not, violent only, small cities, the school figures. Then the ask into `wider-facts.ts` with a `city.facts` version row, the crime line as a step of its own beside `city:crime` (ORIs for every city with a department), the 55 on his count.

## 2026-12-28 04:46 UTC — phase1378: demo — a city's facts with schools, work and risks among the questions, on the same six cities (`/demos/city-facts-v3`); nothing kept

**Objective**: owner, having looked at `/demos/city-facts-v2`: 「没看到关于安全 学区 工作等相关的」. He is right, and the cause is the ask: both asks of phase1376 say, under "not facts", how good the schools are and how safe a place is (the page's Safety and Schools tiles have ratings; the standing rules are never "safe", crime in words only and on the tile), and neither asks about work at all — that one I left out.

**Actions** (session notes `~/.config/percho/session-notes/city-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-wide.txt` = the merged ask with the sentence (`prompt-tight.txt`, the column I had advised; he has not chosen between the two) + three questions, ten in all, eight a side as before:
  8 how the schools WORK (a district of the city's own or the county's, transfers, charter and magnet schools and lotteries, schools over capacity, built, closed or about to be redrawn, who pays school tax) — never how good;
  9 where the work is (employers and job centres in the city or at its edge, whether residents work in it or leave, internet for work at home);
  10 what can go wrong that a newcomer would not think of (flood zones and flood insurance, storms and power cuts, a dam upstream, where the city's own plan says crashes gather) — never crime, never "safe".
  The district clause left the question of the lines that cut a city for question 8. An answer names the question each fact answers (`q`, not kept), which the page prints as a tag.
- `trial.mts` (`OUT=trial4.json V=wide`) ask and check, `zh.mts`, `build3.py` + `page3.html` → the page. No blind judging this round (phase1377: it measures which search was luckier).

**What came back**: 67 facts on the six; schools 6, work 4, risks 6, every city with at least one of the three. Suwanee: no school tax at 62; Alpharetta: a high school by lottery, the large employers along GA 400; Marietta: ,500 a year for a pupil from outside the district, crashes with people on foot around the Square; Johns Creek: 92% of working residents leave the city for work, the dam's warning horns not heard at Rogers Bridge; Lithonia: under 1 in 100 works in the city; Milton: crashes gather at Bethany Bend and Highway 9. None of the three stands among the first two of a side, which is what a phone shows before a tap: those are still taxes, the address and the roads. No trash line. Check: 68 read, 2 put right, 1 dropped, 1 page would not open. `cleanOwnLines` refused none (it refuses "safety" and "crime" as words; none came). ~31k tokens an ask, ~15k a check.

**Decisions put to him, none taken**
- Whether the three questions stay (my advice: yes).
- Crime in Facts: not asked for. The city page has "Violent crime · below Georgia's rate" on the Safety tile for the four cities whose own police report (`city-crime.json`), his ruling of 2026-11-24 (words only, no count). My advice: keep it there and out of Facts; a version with it only on his word.
- A line that says which part of a city goes to which school: Suwanee's "two public school areas" (most of the city North Gwinnett, south of McGinnis Ferry Road Peachtree Ridge). It does not say "zoned" and is a zone all the same; the standing rule sends a buyer's address to the district. My leaning: not kept; the ask would say so in question 8.

**Next steps**: his line (「城市 facts 第三版 v3 | slug: … 不要 n,n | 总评: …」; numbers → `keys.json`) and his three answers, with the two still open from phase1377 (which column, five or eight a side, asking twice). Then the ask into `wider-facts.ts` with its version row, and the 55 on his count.

## 2026-12-28 04:12 UTC — phase1377: demo — the merged ask for a city's facts on the same six cities, and the same ask with one sentence more (`/demos/city-facts-v2`); nothing kept

**Objective**: owner on `/demos/city-facts-v1`, of my advice to make one ask of the two: 「好」, and of running it on the same six: 「跑」. The third point, five a side in place of eight, he did not answer: it stays at eight.

**Actions** (session notes `~/.config/percho/session-notes/city-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `prompt-merged.txt`: my ask of phase1376 with two things of Codex's. Its first question as a question of its own ("WHICH PART OF IT WOULD I LOOK IN?": the choices a buyer has by part of town, the parts by the names people use), held above the subdivision in so many words ("A part is a side of town or a district that many neighbourhoods share, never one subdivision"); my question of the lines that cut a city keeps the lines alone. And its test in "what earns a line": put the next city's name in the line. Seven questions, eight a side.
- `trial.mts` (`OUT=trial2.json V=merged`): ask and check on the six. `judge2.mts`: the merged page blind against each of the two it was made from, four times a city.
- Seeing what came back, one more run I was not asked for: `prompt-tight.txt` = the merged ask + one sentence of Codex's that the merge had left behind ("the chores of setting up house, small savings, routine rules, one-off disruptions" earn no line); `trial3.json`, `judge3.mts` (against the merged, blind). Shown to him as a second column, said to be mine and unasked.
- `build2.py` + `page2.html` → the page: both columns for each city with 「不要」, the first round's two asks folded under them, a choice a city, a choice of five or eight a side; lines from the sixth on are marked.

**What came back**
- Merged: 70 facts (11.7 a city). Blind against Codex's ask 21 of 24 (five cities, one even); against mine 12–12 (Suwanee, Lithonia, Alpharetta to the merged; Johns Creek, Marietta, Milton to mine). The parts of a city are there, one to three lines a city (Autrey Mill and Ocee, Suwanee North, Deerfield, the Church-Cherokee district), and none is a single subdivision's.
- The small things are still there: about 10 of the 70 by a count of words (who hauls the trash in four cities of six, first pick of garden plots, a resident's price at the pool, a bike share, lane closures), five of them within the first five of a side. The next-city test does not stop them: they do differ from city to city, and nobody chooses by them.
- With the sentence: 66 facts, about 2 small ones, no trash line in any city. Blind against the merged it LOST, 7 of 24 (two cities to four). The judge's reasons name what one search found and the other did not (a tax comparison, MARTA), and count the trash line as a merit; I do not read it as the sentence doing harm, and say so on the page as my reading, his to judge.
- Check, both columns: 137 read, 6 put right, 1 dropped, 7 pages would not open. An ask ~30k tokens, a check ~14k.

**Decisions**
- Five a side: my advice of phase1376 is taken back on the page. Half the merged ask's small lines sit inside the first five, so a cap does not remove them; with the sentence, what stands from the sixth line on is mostly worth having. Eight stays unless he says five.
- Not done, told to him: asking each city twice and merging. Three asks of one city found different things (Marietta's tax rates beside its neighbours': in the first round and with the sentence, not in the merged; Johns Creek's "no MARTA": merged yes, with the sentence no). That is the search, not the wording.

**Learnings**: a blind judge of two pages mostly measures which search was luckier, once the asks are this close; a count of the thing he objects to says more. A test of "would it read as well of the next city" passes every small thing that happens to differ.

**Next steps**: his line (「城市 facts 合成版 v2 | 每边: … | slug: 选 … 不要 n,n | 总评: …」; numbers → `keys.json`). Then: the chosen ask into `wider-facts.ts` with a `city.facts` version row in English and Chinese, the check as a step of a city's ask as it is of a community's, the 55 cities on show asked on his count (about 45k tokens each with the check, some 2.5M, ~4% of a Codex week), the 47 facts of the first ask replaced as each city is asked. City facts are on /review only: a city's page printing them is its own piece of work, on his word. Areas after.

## 2026-12-28 03:46 UTC — phase1376: demo — a city's facts asked two new ways, Codex's own ask and Claude's, on six cities (`/demos/city-facts-v1`); nothing kept, the first ask still on main

**Objective**: owner, of the city and area facts he had refused on 2026-12-25 (「太细枝末节 对moving无关痛痒」) and set aside for a thread of their own: 「现在做 先做city 你让codex来做一版 然后自己再做一版 拿几个city测试」. So: two new asks for a CITY's facts, one designed by Codex and one written by me, tried on a few cities for him to read. Areas wait.

**Actions** (all in `~/.config/percho/session-notes/city-facts-2026-12-28/`; no code on main changed, nothing written to the database)
- `brief.txt` → Codex (astra, high, search on; chat "City facts · prompt design"): his words on what a mover weighs and on the first ask's results (Marietta, Suwanee, Dawsonville as a buyer read them), his six-months standard for a community, what a city's page prints already, the hard rules, the first city ask and the community's facts v1 as attachments. Its answer: `prompt-codex.txt` + `codex-notes.txt` (25.8k tokens, 17 searches).
- `prompt-claude.txt`: mine, written while Codex's run was out and before I read it.
- `trial.mts ask` then `check`: both asks on six cities by the production model (`RESEARCH_CODEX_MODEL`, search on), through `cleanOwnLines({ wider })`, then the community's check (`buildFactsCheckPrompt`, "neighbourhood" said as "city"). `judge.mts`: the two pages blind, four times a city, each order twice. `zh.mts`: Chinese by the pipeline's `linePrompt`; `prompt-zh.mts`: both asks in Chinese. `build.py` + `page.html` → the page and `keys.json` (the page's numbers to version and fact).
- The six: Johns Creek, Alpharetta, Suwanee (his own example of three a newcomer cannot tell apart), Marietta (the one he had read and refused), and Milton and Lithonia drawn by lot from the other active cities (sha1 of `20261228` + slug).

**The two asks**
- Codex's: a buyer who liked this city's film and the two next to it; five questions (where would I look for a home, by part of town; how much of the film's life on a Tuesday; which side of town by eight in the morning; what would I start doing most weeks; the biggest thing to live with); the test is "swap in the next city's name"; no fields beyond good/watch; forums as leads only.
- Mine: the cities beside it named first (`beside`, not kept); six questions (where life happens; one place or several, by the lines that cut it; what owning costs or spares against next door; what an ordinary week runs into; what one can do here only; what will have changed in three years beyond what the page names); the community's five tests named in `test`.
- Both keep the hard rules, 44 / 160 characters, up to 8 a side.

**What came back**
- Facts a city after the check: Codex's 51 in all (8.5), mine 72 (12). Refused by `cleanOwnLines`: none of either. Check: Codex's 52 read, 1 dropped, 2 pages would not open; mine 74 read, 2 put right, 2 dropped, 4 would not open.
- Blind: mine first 16 of 24, Codex's 8; by city mine 3 (Johns Creek, Marietta, Milton, each 4–0), Codex's 1 (Alpharetta 4–0), 2 even (Suwanee 2–2; Lithonia 2–2, the judge taking whichever stood first). Lines the judge would cut, a city: Codex's 1.8, mine 3.4.
- My reading. Codex's says where in a city to look and for which kind of home, which is his "Where should I live?"; it slides to single subdivisions (Windward's fee at closing, Sugar Mill's courts, a LinkedIn page for Rivermont), gave Lithonia three lines of house styles, says next to nothing of money or of the next city, and rests on plans of 2016 and 2019 in places. Mine says what differs from next door (tax rates side by side, an address outside the limits, MARTA or none, freight trains, GA 400 lanes to 2031, Dobbins' aircraft, septic in Milton); its later lines bring the trifles back (who hauls the trash in three cities, first pick of garden beds, two-hour parking, a bike share's free hour), and Johns Creek's rests on one local news site for 13 of 14. Neither finds much of what residents complain of.
- Cost: an ask ~29k tokens (Codex's) and ~30k (mine), a check ~14k and ~16k. The whole trial, with the design, the Chinese and the judging, about 0.7M tokens, some 1% of the Codex week.

**Decisions**
- Shown as asked: two versions, labelled, the first ask's kept facts beside them where a city has them (Marietta, Suwanee). No third, merged ask run before he has read these.
- My advice on the page, awaiting his word: one ask from the two (mine as the frame, Codex's first question held to parts of a city and never one subdivision, its "swap in the next city's name" test), five a side in place of eight (the trifles sit from the fourth line on), the same six once more, then a version row and the 55 on show on his count.

**Issues**: `look.mts` wrote a scratch file into the reference checkout's `apps/web` (cwd of `npx tsx`); moved out at once, nothing committed. Scripts there now write by full path.

**Learnings**: 8 a side invites filling at city level as it did not for a community: a city's own site has an endless supply of small true things. A local news site passes "the local newspaper" and can then carry a whole answer.

**Next steps**: his line from the page (「城市 facts 两版 v1 | slug: 选 … 不要 n,n | 总评: …」; numbers → `keys.json` beside the page). Then the merged ask on the six. The first ask (`city.facts` v1) stays on main and its 47 facts on /review until a new one replaces them. Areas after the city is settled.

## 2026-12-28 03:39 UTC — phase1375: where a place sits said in passing, inside the sentence that names it (`lines.retell` v7); the batch stopped at ten boards, fifty first on his word

**Objective**: owner, on the first boards of the retelling batch (phase1373): 「先停一下 我看了几个感觉第一句没有之前测试的时候对位置的描述那么好 … It’s in Cherokee County, near Holly Springs and outside Canton. 之前 Before Big Canoe, Samuel Weaver built two mills here in Pickens County, near Nelson. 有啥不一样？」

**Issues — why**: the `where` step he liked (phase1367, `/demos/where-first-line-v1`) rewrote ONE sentence that already said something and folded the place into it, sixteen words at most. v6's retelling asked for "one sentence of the first line" on where it sits, and with "two sentences at most" the writer gave every film a fact, then a label: ten of ten boards read "…. It's in X County, near Y." "Outside Canton" was the city-limits line said as it was given. The trial of the night before (`retell-facts-v1`) already showed it ("It's in Canton, in Cherokee County.") and I did not see it. Batch stopped by hand at once (launchd job out, `STOPPED` written): 10 boards open, nothing rendered.

**Actions** (`lib/poi/tour-orchestrator/retell.ts`, tests):
- Where is a phrase inside the sentence that names the place, never its own sentence; outside a city's limits is said by the side of the city; models: Big Canoe, Tuxedo Park, Chastain Park from the where trial, none beginning "At".
- Checks: `saysOnlyWhere` (a first-line sentence that is nothing but the map's names and words of direction), "outside <address city>", `opensOnWhere` (first line begins "At/In <name>").
- Tried on the ten boards' runs with nothing written, three rounds: v6 wording 10 of 10 labels; folded but 6 of 10 opening "At <name> in …"; one model swapped, 8 of 10 "At"; with the opening rule and check, 10 of 10 folded, none opening on the place, no problem left. Left: "here in Fulton County" in three, Waterhaven's place hung on its HOA. Owner: 「跑」, then 「先跑50个」.
- `lines.retell` v7 (`e456f62`).

**Next steps**: fifty boards (the ten again, the six other held films of the 27th, the 34 best-selling films on show next) by `batch.mts` under launchd; his review on /review; then the rest on his word.

## 2026-12-28 03:12 UTC — phase1373: the retelling from Facts is on main, on his word; every film on show goes to a board his way — the 43 remade on the 27th, the seven held and the in-town ones with them

**Objective**: owner, having seen `/demos/retell-facts-v1`: 「现在从头开始做 包括43+7+intown 还是按照之前的流程 先做board 然后我来review之后渲染」. So all 590 films on show, each to a board for him, rendered on his pass — not the 510 I had quoted, and no film cut without his review.

**How I read it** (said to him in the same message, his to overturn): (1) grouped by kind — his own word of the 27th, 「按类别成组」, and what I advised on the page; he named neither order in this message. (2) The 43 remade on the 27th start from the film they had BEFORE that day: its photographs were passed by people, and his finding was that the remade pictures were less rich; the film of the 27th stays on show until he passes the new board. (3) The seven held start from the film on show; their boards of the 27th are closed by the new ones. (4) In-town films are told again too, against my advice on the page; they lose the day, the month or the walk. (5) Nothing is searched for the 171 old-method films: he did not ask for it.

**Actions**
- `phase1373/retell-from-facts` rebased and merged (see the entry of 02:44 below for what it holds). Added since the trial:
  - A retold film says so on its run (`photos.story.retold = { regroup }`). A board of one that is sent back, or whose photo was refused since, is re-planned by the Mac as before (`plan --keep-board`: the marked photographs swapped, every other where it stood) and then **told again** the same way, in the same call (`run-community-tour.ts`). Before, the lines of the changed sections alone were rewritten, by the old narration prompt, and a line's `facts` were lost.
  - `lines.retell` v6 dated to the merge; its row says the send-back rule.
- `pnpm check` passes.

**Decisions**
- One film at a time on a COPY of its run (as phase1253's `rework-on-show` did): the run behind the film on show is not written; the copy is told again with `--regroup` and opened as a board with a note; a copy whose retelling fails is removed and the film is as it was.
- A photograph refused since the film was cut (for every film, or for this community) is taken out of the copy before it is told, and the board's note counts them.
- The batch stops at its first failure.

**Next steps**: three boards first, read on /review; then the rest under launchd, four at a time (≈ 14,500 Codex tokens a film, ≈ 8.6M in all; no cash until he passes one: ≈ $0.04 of voice and ≈ 4.5 min of the Mac a film).

## 2026-12-28 02:44 UTC — phase1373–1374: films on show told again from their community's Facts over the photographs they have — eight tried two ways, nothing written (`/demos/retell-facts-v1`); the code waits on its branch for his word

**Objective**: owner 2026-12-27, of the fifty films made again from nothing (phase1368): the new lines are better, the pictures a person had passed were richer, and the structure is loose — 「学校应该放在一起来说 吃饭、娱乐也应该放在一起来说 不要太零散」, 「按类别成组 但是叙事顺序不用固定」, 「你之前版本的开场就不错」. His direction: 「已经选取的旧的照片和地点就不用再变了 … 台词根据这些已经 review 过的照片和地点 根据新的 facts 再生成」, with the one sentence on where the place sits said by itself. After the photo-reading comparison (phase1372) he said 「继续」 to the plan less its reading step: group by kind, keep the opening, lines from Facts over the reviewed photographs, eight communities shown three columns side by side.

**Actions**
- Branch `phase1373/retell-from-facts` (`99a705356`, pushed, **NOT on main**; `pnpm check` passes on it):
  - `lib/poi/tour-orchestrator/film-kind.ts` — `filmKind`: seven kinds for a film's pictures (the community itself, schools, outdoors, food and drink, things to do, shops and errands, getting around and the practical). The page's table (`aroundKind`) decides where it has an answer and is **not changed**; a film shows places a page leaves off, so the rest fall to their type, name or research bucket. `regroup`: a film's own pictures put together by kind — nothing added or left out, the first picture stays first, a closing return to the community stays, the community's own pictures keep their order, kinds come in the order the film first shows them, a place's pictures together, schools elementary → middle → high, and a film that does not come home does not end on schools, shops or the practical. `partsOf` / `inParts`.
  - `retell` is `lines.retell` **v6** (`versions.ts`, key `fd158f9`): the told film's prompt (v9) over pictures that stand — `FILM_FOR`, `ownBlock` (the Facts and the balance), `neverSaid`, `unbalanced` are now exports of `told-script.ts`, the told prompt's wording unchanged (`versions.test.ts` holds its key); `placedLines` / `PLACED_RULE` exported from `opening-where.ts` likewise. New in the ask: the community's Facts (`ownFactsOf`), where it sits by coordinates (`placedByCode`), each picture's kind. New checks: first line two sentences at most, says the county, puts no city on the wrong side, no minutes; a line keeps to its part where the film stands in parts (a part of one picture has a short line of its own); every school on screen named; a school no picture shows named among the schools on screen; catch lines as a told film's; a Fact's reach kept; "cluster"/"feeder"; "under construction". A line keeps the facts it rests on (`segments[].facts`), as a told film's do.
  - `tour-steps/retell.ts` **searches for nothing** now: a place is told by what the run's `place_facts` hold, else by what its research said of it (`researchedWhy`, now exported). Before, a retelling looked up every place the run had not looked up. `--regroup` on `pnpm tour … --steps retell`. `houseRules` had no caller left and is removed.
- Trial, nothing written (`~/.config/percho/session-notes/retell-from-facts-2026-12-28/`: `trial.mts` runs `runRetell` against a client that swallows every write; `kinds.mts`, `thumbs.mts`, `page.py`, `read.py`): eight films on show — three made the old way (Great Sky, Hamilton Mill, Millcroft), five told (BridgeMill guide, Seven Hills neighbor, North Buckhead one-story, Kirkwood in-town, West Oaks neighbor); Millcroft and West Oaks are two of the seven held on /review. Each told twice: pictures in the order they play, and regrouped.
- Page `apps/web/public/demos/retell-facts-v1/` (phase1374, on main): each film in three columns, a line with the pictures under it, kinds as colours, the Facts a line rests on as tags. 194 small copies of the films' own pictures in `demo-assets/retell-facts-v1/`.

**What the eight show**
- First line says the county: 0 of 8 on show → 8 of 8, both ways. Facts told: 4.5 a film (36 in 8) in order, 4.25 regrouped; none in the three old-method films before.
- Runs of one kind: 67 in the eight as they play → 49 regrouped (8.4 → 6.1 a film). Schools apart in one of the eight today, none regrouped.
- Length 96 s on average on show (seven of eight over the owner's ninety) → 81 s; words the same (168 → 173). `retellSeconds` is unchanged: 3.6 s a picture, ninety at most.
- Problems left after three tries: none in 16. Codex: 14,500 tokens a film, 1.5 calls.
- Over all 590 films on show (read only, `kinds.mts --all`): 39 stand in parts already; regrouping moves no picture in 27, one to five in 62, six or more in 501.

**Issues**
- My trial driver kept the wrong write for a film whose telling is chosen (`saveStep('telling')` comes after `photos` and carries the run as the database has it): the first sixteen showed three films with their old lines. Found by reading Millcroft; driver takes the first write now; all run again. 0.25M tokens lost to it.
- Kinds as first written put Guston's Grille (`bar_and_grill`, also an event venue) among things to do, Hot Wheels Skate Center (also a "park") outdoors and Blankets Creek's bike trails among the gyms. `filmKind` now reads the type before the page's table for those three cases; tests name them.
- A part of one picture sharing its neighbour's line put The Home Depot's words over Lanier High School. A part of one picture has a short line of its own now (six words at least).
- Regrouped by first appearance alone, Millcroft ended on The Home Depot and Great Sky on Publix: hence the rule on endings.

**Found, not mended**
- **Old-method films have thin lines for what is around them.** Their runs hold no `place_facts` (171 of the 547 films on show that were not remade on 12-27), so a retelling has the research's one sentence a place, or nothing: "If you lift weights, Gold's Gym is under a mile away." The community's own lines are good (Facts). Mending it is a place-facts search for those films — Codex tokens, not measured; his call.
- **An in-town film loses its telling.** A retelling cannot keep a day, a month or a walk (`runRetell` picks one of the three community tellings): Kirkwood's "first month" comes out plain. 37 such films among the 547. I advise leaving them.
- "Puckett's Mill Elementary Schoo" is the place's name as Google gave it (`pois.display_name`); the film on show labels it so too. A regrouped script said it as written.
- Told's own rule in `tour-steps/plan.ts` (surroundings nearest first, `neighborStops`) is **unchanged**: a film made from now on is still not grouped by kind. Whether new films take `regroup`'s order is `plan.rules` work, after his word on this page.
- The page's `aroundKind` table is unchanged; its misses (a bar and grill, a hospital, a station) are `filmKind`'s to catch for films only.

**Decisions**
- The code is not merged: `lines.retell` v6 changes what a retelling comes out as, and §11.4 has it tried and shown first. Told v9 went the same way (tried from its branch, merged on 「现在上线这一版」).
- The retelling stops searching (§11.1: new lines are not new research; his 「用旧的 research 结果」). Other levels: a city film and an area film have no retell step; nothing to carry over.
- One rule, every level (§11.6): what a film is for, the Facts' balance and what may never be said are the told film's own text, imported, not copied. `filmKind` and `regroup` are community-only today; a city film is cut by chapter.

**Next steps**
- His line on `/demos/retell-facts-v1`: `成组` or `顺序不变`. Then rebase `phase1373/retell-from-facts`, set the v6 row's `since`, merge.
- Quoted to him: 510 films (547 less the 37 in-town) ≈ 7.4M Codex tokens, ≈ $20 of voice, ≈ 38 h of the Mac's rendering; nothing begun. The 43 films remade on 12-27 and the seven held boards are decided with it.
- Still open from phase1372: the four choosing rules for NEW films (one copy of a view, wide before upright, outside before a room, light before dark) — his yes or no.

## 2026-12-28 01:44 UTC — phase1372: the photo reading held to PICKS — no wording of it chooses better than the one in use; `appeal` does not rank; what goes wrong is rooms, night and action, copies and upright snapshots, and four plain rules mend as much as a stronger model's eye

**Owner**, of `/demos/photo-picks-v1`: 「你之前版本的开场就不错」 and 「你来审 我给提供一点datapoints」, with his line for twelve of the forty places (59 picked of 89 photographs, no "不要", one opening: Howell Station's, The Optimist's sign among flowers). Nothing written to the library; no prompt changed.

**The measure.** His twelve places, and the other twenty-eight picked by me to his standard as the twelve show it (123 of 208; `picks-claude.json`). What his twelve show: he takes most of what is offered (66%) and leaves a third — a second copy of a view, the dark and the night game, a person or players as the subject, an upright snapshot of little, a staged lounge where the place has an outside, a product close-up, treetops and nothing else. He took all eight photographs of Smyrna Market Village filed as "Williams Park Community": a good photograph of another place is still one he would show.

**Every way of choosing, against the picks** (`choose.mts`, `score.py`; three photographs chosen for each place; "chance" is the share picked):

| | his 12 (36 chosen) | all 40 (120 chosen) |
|---|---|---|
| chance | 65% | 61% |
| a text writer, from the CURRENT prompt's descriptions — what a film's plan does today | 81% | 76% |
| … from Codex's rewriting's descriptions | 78% | 68% |
| … from my rewriting's descriptions | 67% | 70% |
| … current descriptions with `appeal` and `part` beside each | 81% | 75% |
| … current descriptions, the list first thinned by four plain rules | 86% | 81% |
| the small photo model shown the eight photographs | 75% | 72% |
| a stronger photo model shown them (`gemini-3.7-flash`, $0.0076 a place) | 81% | 81% |

- *By a number*: `appeal`, in any of five wordings, does not stand his picks above what he left — 0.44 to 0.51 on his twelve where 0.5 is a coin (0.57 to 0.62 on all forty, on the strength of my own picks); its top three are picks no oftener than chance. `score` barely does (0.57 to 0.64; in the library now 0.58). `in_use` tells nothing (62% picked against 68%).
- *By the description*: neither rewriting's descriptions choose better than the current prompt's; Codex's, asked to describe for a writer who cannot see, are longer and choose worse on the forty.
- *What every chooser gets wrong is the same*: on his twelve the writer and the stronger eye both chose the night football game, two staged clubhouse lounges, a taproom's inside and a man fly-fishing. A model takes a room and a scene with action for the draw; he takes the place from outside, in daylight.
- *What the library already knows separates his picks*: wide 72% picked against upright 40% (all forty: 67% against 31%); the first of a view 69% against a second copy 33%; an interior by the first reading's own `primary_category` 33% against 75% for the rest. Wide, light and not a copy: 75% picked; the others 41%.
- *Four plain rules before the writer chooses* — one copy of a view; wide before upright, outside before a room, light before dark, each only while three are left — took the writer from 81% to 86% on his twelve and from 76% to 81% on the forty: what the stronger model's eye gives, for nothing. They are read off these very picks, so the figure is the best they will do.
- *The opening*: eight places with one named (his one, my seven). The writer's opening was at least a pick in 8 of 8, the same photograph in 3; `part` then `appeal` 5 and 6. His word settles it for films on show: the opening they have stays.

**What I told him it means**:
- The reading's prompt stays as it is. Neither rewriting is better at refusing (phase1369) or at choosing (here).
- `appeal` and `in_use` are not worth a second reading: the 31,172 photographs are not to be read for them. `elsewhere` did its one job in phase1369 (14 of 16) and belongs with the re-filing of another place's photographs, for a community's own photographs only, when that is built; `part` says little the first reading's category does not.
- Choosing better is a matter of four rules in the plan, for films planned from now on. A film on show keeps its reviewed photographs, as he ruled: none of this touches one.
- `origin/phase1370/second-reading` stays parked; what of it survives is `elsewhere`.

**To know**: twelve places are thirty-six choices a method — one photograph is three points; my twenty-eight are my reading of his standard, not a second judge; the rules were made from the picks they are scored on. Spent on this round: about $2.30 of photo reading (1,767 reads of the 297 photographs with each wording, 80 calls by eye), 53k Codex tokens.

**Rules** (§11 rule 6): none changed.

**Next steps**: the plan of 2026-12-27 without its reading step — surroundings grouped by kind, the opening kept, lines written again from Facts over the reviewed photographs, eight communities tried and shown side by side. The four rules for a new film's choice are a change to the plan's rules (`plan.rules`), tried on a few boards before it is one.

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

