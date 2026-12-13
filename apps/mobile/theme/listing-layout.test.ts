/**
 * The listing card's 2026-08-18 immersive full-bleed layout, asserted as text.
 *
 * Sibling of `community-panel-fit.test.ts` (the community card's full-bleed
 * composition). On 2026-08-18 the listing card joined the ONE card system:
 * media fills the ENTIRE card, price/specs/address sit on a bottom scrim, and
 * the white text block under the media is GONE.
 *
 * This file reads the faces as text rather than importing them — the mobile
 * vitest suite is deliberately react-native-free (see `redline-type.test.ts`),
 * and the components pull in `StyleSheet` / `View`.
 *
 * `ListingFace.tsx` itself — the August card this file was first written
 * for — was removed in phase1028: nothing had rendered it since the home card
 * became `HomePhotoFace`. What is asserted below is what the other faces and
 * the shared corner still owe each other.
 *
 * ── The three fixed elements (owner, 2026-08-18) ────────────────────────────
 *
 * City / Community / Listing must carry IDENTICAL type label, save disc, and
 * Explore CTA — same position, size, colour, style. The parity assertions
 * read all three faces and compare the shared numbers:
 *
 *   · badge        top 12 / left 12, padding 7/10, dark glass (phase367.2)
 *   · save disc    top 12 / right 12, 40px, rgba(255,255,255,0.75)
 *   · explore      white 15/500 "Explore →", right-aligned
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const AREA = readFileSync("components/cards/AreaFace.tsx", "utf8");
const COMMUNITY = readFileSync("components/cards/CommunityFace.tsx", "utf8");
/**
 * The shared top-right control (phase140). The bookmark art and the disc
 * geometry moved here when the mute joined it in one capsule, so the parity
 * assertions below read it rather than each face.
 */
const CORNER = readFileSync("components/cards/CardCorner.tsx", "utf8");

describe("listing card immersive full-bleed layout (2026-08-18)", () => {
	it("carries a bottom scrim like the CITY card", () => {
		// All three faces now share the DEEP gradient (owner 2026-08-19: 底部渐变
		// + 信息文字条) — same 0.55 start, deep 0.92 end. The listing card led,
		// then AreaFace and CommunityFace followed in the same pass.
		expect(AREA).toContain("locations={[0.55, 0.78, 1]}");
		expect(COMMUNITY).toContain("locations={[0.55, 0.78, 1]}");
	});

	/**
	 * phase174: the badge is GONE from this face — owner 2026-09-05, "remove the
	 * listing tag from top left of the card, since it is obvious". The bookmark
	 * is untouched.
	 */
	it("draws the bookmark in the shared corner control", () => {
		expect(CORNER).toContain('name="heart"');
	});

	/**
	 * phase140 (owner pick "G2"): the corner holds ONE object. Two stacked
	 * discs — a mute above the bookmark — was the shape the owner rejected
	 * (「右上两个 button 很奇怪」), so one container replaced them, and a face
	 * with only one control renders it as a disc.
	 *
	 * phase175 (owner pick "H1") kept the one-object rule and fixed the two
	 * things that made it look wrong: the container is now the LISTING badge's
	 * height and fill instead of a 37pt / 0.85 capsule, and both glyphs come
	 * from the Phosphor subset instead of being drawn from bordered `View`s.
	 *
	 * phase393 ends the one-object rule. With share in it (phase335) the pill
	 * was three 15pt glyphs in 26pt — owner 2026-11-24: 「贴在一起 又小又难看」.
	 * Every control is its own 36pt disc; phase394 (owner pick "C") keeps all
	 * three in one row in the top-right corner.
	 */
	it("draws every control as its own disc, all three in the corner", () => {
		expect(CORNER).not.toContain("styles.pill");
		expect(CORNER).toContain("export const CORNER_DISC = 36");
		expect(CORNER).toContain('name="share"');
		expect(CORNER).not.toContain("CardActions");
		const corner = COMMUNITY.slice(
			COMMUNITY.indexOf("<CardCorner"),
			COMMUNITY.indexOf("<LinearGradient", COMMUNITY.indexOf("<CardCorner")),
		);
		expect(corner).toContain("save={{");
		expect(corner).toContain("share: {");
		// Real glyphs, no hand-built art: a `View`-drawn speaker is what the
		// owner saw as "weird" at 17pt.
		expect(CORNER).toContain('name={sound.on ? "soundOn" : "soundOff"}');
		expect(CORNER).not.toContain("function SpeakerIcon");
		expect(CORNER).not.toContain("function BookmarkIcon");
	});

	/**
	 * phase174: the community face carries the SAME corner object as the listing
	 * face, at the same inset. Its mute used to hang at `top: 52` to clear the place
	 * pill the tour video burned into that corner, and it had no bookmark at all
	 * for the same reason (2026-08-20). The video no longer draws that pill, so
	 * both reasons are gone — owner 2026-09-05: "keep the sound and saved button
	 * on the top right to be consistent with listing".
	 */
	it("gives the community face the listing card's corner", () => {
		expect(COMMUNITY).toContain("<CardCorner");
		expect(COMMUNITY).toContain("save={{");
		expect(COMMUNITY).not.toContain("COMMUNITY_SOUND_TOP");
		// The control's inset belongs to the control now — no per-face override.
		expect(CORNER).not.toContain("top?: number");
		expect(CORNER).toContain("export const CORNER_INSET = 12;");
		expect(CORNER).toContain("top: CORNER_INSET,");
	});

	it("unifies the three fixed elements across City / Community / Listing", () => {
		// The 7/10 frosted pill is still the shared shape, but the LISTING face
		// no longer draws one (phase174) — on the community face it is the place
		// pill that inherited the geometry, in the same corner.
		const badge = "paddingVertical: 7,\n\t\tpaddingHorizontal: 10";
		expect(AREA).toContain(badge);
		expect(COMMUNITY).toContain(badge);

		// The save disc is gone from every face. AreaFace was the last to draw
		// its own — it sat out of the deck from 2026-08-22 — and took the shared
		// corner control when it came back with a narrated film (phase327).
		const disc =
			'width: 40,\n\t\theight: 40,\n\t\tborderRadius: 20,\n\t\tbackgroundColor: "rgba(255,255,255,0.75)"';
		expect(AREA).not.toContain(disc);
		expect(AREA).toContain("<CardCorner");
		// The shared corner wears the BADGE's fill since phase175 — the two sit
		// on one row, so any difference between them reads as a mistake. Since
		// phase174 the LISTING face draws nothing up there, so the community
		// card's place pill and the CITY badge are the ones that have to match.
		// Dark glass since phase367.2: the white is Explore's alone.
		const glass = "backgroundColor: redline.photoPill";
		expect(CORNER).toContain(glass);
		expect(COMMUNITY).toContain(glass);
		expect(AREA).toContain(glass);
		expect(COMMUNITY).toMatch(
			/actionDiscWhite: \{ backgroundColor: "rgba\(255,255,255,0\.92\)" \}/,
		);
		expect(COMMUNITY).not.toContain(disc);

		// Same explore CTA — label copy, size, weight, colour.
		expect(AREA).toContain(
			'fontSize: 17,\n\t\tfontWeight: "500",\n\t\tcolor: "rgba(255,255,255,0.92)"',
		);
	});

	it("routes a home card's Explore through the shared tap target", () => {
		// The feed must actually send that target somewhere, or the link is
		// dead in the stack (a Pressable inside the pan gesture never fires —
		// RNGH #3172).
		const feed = readFileSync("app/(tabs)/feed.tsx", "utf8");
		expect(feed).toContain('top.kind === "listing"');
		expect(feed).toContain('pathname: "/listing/[id]"');
		expect(feed).toContain("tapSlot={args.tapSlot}");
	});
});
