/**
 * The community card's immersive full-bleed layout, asserted as text.
 *
 * ── What this file used to be ────────────────────────────────────────────────
 *
 * A fit check for the OLD community panel: a `HERO_RATIO` (61.8%) hero over a
 * 38.2% panel capped at 190pt, seating a 38pt name, a 2-line blurb, three 52pt
 * glass tiles with a statistic line, and a 44pt CTA. It existed because the
 * first attempt at that panel OVERFLOWED SILENTLY — the CTA had
 * `flexShrink: 1`, so it yielded and rendered at 16pt, 29pt below the card.
 *
 * ── What it is now (2026-08-14 → 2026-08-16) ─────────────────────────────────
 *
 * 2026-08-14: `CommunityFace` was rebuilt on `ListingFace`'s layout — media
 * `flex: 1, minHeight: 0` with the shared `media` inset, and a natural-height
 * text block under it. So the arithmetic here was the listing card's
 * arithmetic with the community card's rows, against the same
 * `TEXT_BLOCK_TARGET`. The overflow guard was still the reason the file
 * existed: the block was 189pt against a 190pt target, ONE point of headroom.
 *
 * 2026-08-16 (Tia): the community card became an immersive full-bleed card
 * like the CITY card — media fills the entire card, the white text block is
 * gone, and the name + chips + CTA sit on a bottom scrim. The text-block
 * arithmetic is obsolete (there is no block), so this file now asserts the
 * new composition as text: full-bleed media, the scrim, the white-on-photo
 * info, the kept COMMUNITY badge and bookmark, and the shared tap target.
 *
 * The parity assertions read `CommunityFace.tsx` as text rather than importing
 * it — the mobile vitest suite is deliberately react-native-free (see
 * `redline-type.test.ts`), and the component pulls in `StyleSheet` / `View`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SRC = readFileSync("components/cards/CommunityFace.tsx", "utf8");
const AREA = readFileSync("components/cards/AreaFace.tsx", "utf8");
/** The face arms the tap target; the FEED is what acts on it. */
const FEED = readFileSync("app/(tabs)/feed.tsx", "utf8");

describe("community card immersive full-bleed layout (2026-08-16)", () => {
	it("fills the card with media — no white text block below", () => {
		// The old face split card into media + white block; the new face has
		// ONE absolutely-filled media layer with the info overlaid. The white
		// container (geo.block / textBlock) must be gone — from the STYLES,
		// not from the history notes in the header.
		// `place\b` — the white block's city/state LINE, not phase174's
		// `placePill` in the top-left corner, which is a different thing that
		// happens to start with the same six letters.
		expect(SRC).not.toMatch(/styles\.(block|row1|divider|blurb|tile|place\b)/);
		expect(SRC).not.toMatch(/\.\.\.(textBlock|mediaGeo)/);
		expect(SRC).not.toContain("textBlock as geo");
		expect(SRC).not.toContain("media as mediaGeo");
		expect(SRC).not.toContain("flex: 1, minHeight: 0");
		expect(SRC).toContain('overflow: "hidden"');
	});

	it("carries a bottom scrim like the CITY card", () => {
		expect(SRC).toContain("LinearGradient");
		expect(SRC).toContain("rgba(0,0,0,0.5)");
		expect(SRC).toContain("locations={[0.55, 0.78, 1]}");
		expect(AREA).toContain("locations={[0.55, 0.78, 1]}");
	});

	/**
	 * phase174. The COMMUNITY tag came DOWN to sit above the community name, the
	 * top-left corner went to the place the film is on, and the bookmark came
	 * back beside the mute — it had been removed on 2026-08-20 only because the
	 * tour video burned its place pill under that disc, and the video does not
	 * draw one any more.
	 */
	it("puts COMMUNITY above the name and the place pill top-left", () => {
		expect(SRC).toContain("COMMUNITY");
		// The tag is an eyebrow in the bottom block, not a badge in the corner.
		expect(SRC).toContain("styles.tagRow");
		expect(SRC).toContain("styles.badgeLabel");
		// Top-left draws the place, from the tour's own segments.
		expect(SRC).toContain("styles.placePill");
		expect(SRC).toContain("place.distance");
		// It is absent, not blank, when the film has no structure to name.
		expect(SRC).toContain("{place && !!place.name && (");
	});

	it("carries BOTH corner controls, at the badge's own inset", () => {
		expect(SRC).toContain("<CardCorner");
		expect(SRC).toContain("SAVE_TAP_TARGET");
		// Filed as a community unless the face is drawing a city (phase329).
		expect(SRC).toContain(
			"toggleSaved(card.id, saveKind, undefined, card.name)",
		);
		expect(SRC).toContain('saveKind = "community"');
		// No community-specific offset survives: the control sits where the
		// listing card's does, which is the whole point of the change.
		expect(SRC).not.toContain("COMMUNITY_SOUND_TOP");
	});

	/**
	 * The assertion above is HALF the bookmark, and on its own it passed for
	 * four days while the button did nothing.
	 *
	 * Under `tapSlot` — i.e. everywhere in the feed — `CardCorner` disarms the
	 * control's own `onPress` and the release is dispatched by the feed instead,
	 * so `toggleSaved(card.id, "community")` on this face is dead code there. The
	 * feed's `SAVE_TAP_TARGET` branch enumerated `listing` and `area`, and
	 * phase174 gave this face its bookmark back without adding the third kind.
	 * The same omission had already killed the CITY card's bookmark once.
	 *
	 * So the branch now names the one kind that draws NO bookmark rather than
	 * listing the ones that do: the savable kinds are exactly `SavedKind`, and
	 * with the guard inverted `tsc` is what holds the two files together — a kind
	 * that is not savable cannot reach `toggleSaved` without failing to compile.
	 */
	it("is actually saved by the feed, not just by its own dead onPress", () => {
		const branch = FEED.slice(FEED.indexOf("target === SAVE_TAP_TARGET"));
		const guard = branch.slice(0, branch.indexOf("toggleSaved"));
		expect(guard).toContain('top.kind !== "tradeoff"');
		// Enumerating kinds here is the shape of the bug, whichever kinds it lists.
		expect(guard).not.toMatch(/top\.kind === "/);
	});

	it("has its subtitles button pressed by the feed, as the speaker is", () => {
		expect(SRC).toContain("arm(SUBTITLES_TAP_TARGET)");
		const branch = FEED.slice(FEED.indexOf("target === SUBTITLES_TAP_TARGET"));
		expect(branch.slice(0, branch.indexOf("return;"))).toContain(
			"toggleSubtitles()",
		);
	});

	it("draws nothing beside the name, and keeps a long name whole", () => {
		// Owner 2026-11-21: "去掉community name旁边的小label 没啥用". The signal
		// glyphs that sat right of the name since 2026-08-22 are gone, and so is
		// the measuring that kept them snug to a wrapped name.
		expect(SRC).not.toContain("signalIcons");
		expect(SRC).not.toContain("RedlineIcon key");
		expect(SRC).not.toContain("onNameLayout");
		// One line, and a long name gives up size before letters (owner,
		// 2026-11-27: 「名字太长两行不好看 控制在一行」; 2026-09-07: smaller
		// size, not a cut). It wrapped to two lines from 2026-08-22.
		// The one thing here with two is a photograph's line (phase1554).
		const names = SRC.split("styles.name}").slice(1);
		expect(names).toHaveLength(2);
		for (const after of names) {
			expect(after.trimStart()).toMatch(/^numberOfLines=\{1\}/);
		}
		expect(SRC).toContain("minimumFontScale={NAME_MIN_SCALE}");
	});

	it("has no pill row left", () => {
		// The pills were replaced, not moved: nothing on this card renders a
		// label in a box any more.
		expect(SRC).not.toContain("MAX_COMMUNITY_PILLS");
		expect(SRC).not.toContain("PILL_HEIGHT");
		expect(SRC).not.toContain("chipLabel");
	});

	it("renders no statistic line on the card", () => {
		// The glass tile carried a `fact` sub-line and the pill that replaced it
		// could not; the glyph that replaced the pill certainly cannot. The
		// facts live on the community explore screen, which is where the CTA
		// goes.
		expect(SRC).not.toContain("r.fact");
	});

	it("does NOT render the authored blurb/description row", () => {
		// Owner, 2026-08-15: 「删除 description」 — no paragraph on the card.
		// The blurb style is gone with the row it drew.
		expect(SRC).not.toContain("card.blurb");
		expect(SRC).not.toContain("styles.blurb");
	});

	it("makes Explore and the deck two round buttons over the name's right end", () => {
		// Owner, 2026-12-02 (phase580): 「explore page 太隐蔽了 根本找不到 单独
		// 做成button和另外一个button放在右下角」, then "b" off
		// `/demos/card-explore-button-v1`. The name still opens the page
		// (phase404.9) but its disc is gone.
		expect(SRC).not.toContain("styles.nameDisc");
		expect(SRC).not.toContain("styles.ctaPill");
		expect(SRC).toContain("styles.actions");
		expect(SRC).toMatch(/>\s*Explore\s*<\/Text>/);
		// Explore is the white one, and the lower of the two (phase583).
		expect(SRC).toMatch(
			/actionDiscWhite: \{ backgroundColor: "rgba\(255,255,255,0\.92\)" \}/,
		);
		const explore = SRC.lastIndexOf("arm(EXPLORE_TAP_TARGET)");
		const deck = SRC.indexOf("arm(DECK_TAP_TARGET)");
		expect(deck).toBeGreaterThan(SRC.indexOf("styles.actions"));
		expect(explore).toBeGreaterThan(deck);
		// A card with nothing one level down draws no second button.
		expect(SRC).toContain("{!!deck && (");
		// And the feed answers the deck's tap.
		const screen = readFileSync("app/(tabs)/feed.tsx", "utf8");
		expect(screen).toContain("target === DECK_TAP_TARGET");
	});

	it("keeps routing Explore through the shared tap target", () => {
		expect(SRC).not.toContain('Why people love it">');
		expect(SRC).toContain("arm(EXPLORE_TAP_TARGET)");
		// The feed must actually send that target somewhere, or the link is dead
		// in the stack (a Pressable inside the pan gesture never fires — RNGH
		// #3172), which is exactly how the old inert heart shipped.
		// Since phase1326 the page is inside the card, and it goes there — where
		// a card has one (`PAGE_IN_CARD`); where none has, to the place's own
		// page, a community's by its slug.
		const feed = readFileSync("app/(tabs)/feed.tsx", "utf8");
		const branch = feed.slice(feed.indexOf("target === EXPLORE_TAP_TARGET"));
		const toCity = branch.slice(0, branch.indexOf("router.push(`/city/"));
		expect(toCity).toContain("drawer.setOpen(true)");
		expect(toCity).toContain("router.push(`/community/${top.slug}`)");
		expect(toCity).toContain("router.push(`/area/");
		// The deck is handed the drawer, and its swipe up, only with the switch on.
		expect(feed).toContain("{...(PAGE_IN_CARD ? { drawer } : {})}");
		expect(feed).toContain("tapSlot={args.tapSlot}");
	});

	it("seeks a tapped bar when the touch ends, however it ends", () => {
		// Learned on device, 2026-08-23, from "if you drag it will move, if you
		// click, it will not": a TAP is a pan that never travels, so the deck's
		// own tap wins it and it may never reach `onFinalize`. The seek came off
		// the touch-DOWN until phase1326; the bar lies along the film's foot,
		// where a swipe up to the page starts, and that swipe moved the film. So
		// it seeks as a city card's rail does (phase416): on the lift, on a
		// cancel, or at the last — whichever comes first — and only for a touch
		// that has not gone up or down.
		const scrub = SRC.slice(SRC.indexOf("let gesture = Gesture.Pan()"));
		expect(scrub).toContain(".onTouchesUp(finishBar)");
		expect(scrub).toContain(".onTouchesCancelled(finishBar)");
		expect(scrub).toContain(".onFinalize(finishBar)");
		expect(scrub).toContain(".failOffsetY(");
		const begin = scrub.slice(
			scrub.indexOf(".onBegin("),
			scrub.indexOf(".onTouchesMove("),
		);
		expect(begin).not.toContain("seekTo.value");
	});

	it("releases the bar only once per touch", () => {
		// Three callbacks call `commit` and the first one wins, or a second seek
		// fires against a `progress` that playback has already moved on.
		expect(SRC).toContain("if (!scrubbing.value) return;");
	});
});
