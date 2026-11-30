/**
 * Typography scale — spec-v3 `00-overview.md` §0.4 as RN `TextStyle` objects,
 * one step larger since phase492. Serif (New York → Georgia today) is
 * reserved for "worth reading slowly" content: price, ask questions,
 * page/sheet titles. Everything else (specs, buttons, nav) is SF Pro.
 *
 * ── The scale (phase492; owner approved it off `/demos/visual-refresh-v1`) ──
 *
 * Outside readers found the type small: of 471 text styles, 244 were 13pt or
 * under and 75 under 12, against iOS's own 17pt body. The rule now:
 *
 *   12  fine print only — a source line, a disclosure (`note`), a tag
 *   13–15  labels and captions (`footnote` is 15)
 *   16–17  what is read: rows, body, buttons (`body` / `headline` are 17)
 *   19  a section's head, in sentence case — not tracked capitals
 *   26–34  figures and names (`title2` 26, `title1` 32, `display` 34)
 *
 * Nothing is set under 12. A screen that needs a size between two steps
 * takes the nearer step rather than adding one: the sizes had multiplied to
 * twenty-seven because each screen tuned its own.
 *
 * Colors are NOT baked in here — callers layer `color` from `colors.*` so the
 * same style works on paper chrome (ink) and on a dark card face (onCard).
 */
import type { TextStyle } from "react-native";
import { fonts } from "./tokens";

/**
 * The editorial serif.
 *
 * RN's `fontFamily` takes ONE family name, not a CSS stack, so the redline's
 * `"New York", "Iowan Old Style", "Baskerville", "Georgia", serif` cannot be
 * passed through verbatim. What matters about the first entry is that **New York
 * (the iOS system serif) has LINING figures** while Georgia (the stack's 4th
 * fallback) has OLD-STYLE ones — a 9 that drops below the baseline and 6/8 that
 * poke above cap height. On `$968,000` that is the difference between the
 * reference board's flat row of digits and a visibly ragged one, which is what
 * the owner caught: 「你这个房价的字体明显不对啊」 (2026-07-30).
 *
 * Deliberately NOT `Platform.select`: this file is imported by
 * `theme/*.test.ts`, and the vitest config's whole premise is that `theme/` is
 * plain token data with no React Native runtime ("Keep RN-dependent code out of
 * this include glob"). Importing `Platform` here breaks every theme test with a
 * rollup parse error. iOS is the only platform this app ships on today, and
 * `fonts.displayFallback` documents the Android/web answer for when it isn't.
 */
const serif = fonts.display;

export const textStyles = {
	/** ask question on a card. New York 34 / bold, tracking −1. */
	display: {
		fontFamily: serif,
		fontSize: 34,
		fontWeight: "700",
		letterSpacing: -1,
	},
	/** page title, detail price. New York 32 / bold. */
	title1: {
		fontFamily: serif,
		fontSize: 32,
		fontWeight: "700",
	},
	/** sheet title, a figure. New York 26 / bold. */
	title2: {
		fontFamily: serif,
		fontSize: 26,
		fontWeight: "700",
	},
	/** row title, button. SF Pro 17 / semibold. */
	headline: {
		fontFamily: fonts.ui,
		fontSize: 17,
		fontWeight: "600",
	},
	/** body copy. SF Pro 17 / regular. */
	body: {
		fontFamily: fonts.ui,
		fontSize: 17,
		fontWeight: "400",
	},
	/** address, caption text. SF Pro 15 / regular. */
	footnote: {
		fontFamily: fonts.ui,
		fontSize: 15,
		fontWeight: "400",
	},
	/** Kind chip, tag. SF Pro 12 / semibold, tracking +0.8, uppercase. Two or
	 * three words; a section's head is `sectionHead`, not this. */
	caption: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "600",
		letterSpacing: 0.8,
		textTransform: "uppercase",
	},
	/**
	 * A section's head on a page: "Safety", "Schools". SF Pro 19 / bold, in
	 * sentence case (phase492). These were `caption` at 10.5 — the smallest
	 * text on the page naming its largest parts; the compare pages already
	 * wrote theirs this way.
	 */
	sectionHead: {
		fontFamily: fonts.ui,
		fontSize: 19,
		fontWeight: "700",
		letterSpacing: -0.2,
	},
	/**
	 * Fine print — a source line, a footnote, a disclosure. SF Pro 12 / regular,
	 * sentence case (phase367).
	 *
	 * `caption` is the LABEL voice: uppercase, tracked, semibold. Fine print
	 * used to borrow it for want of a 12pt step, which set whole sentences —
	 * "Green marks the better figure in a row…" — in tracked capitals. A
	 * sentence takes this style; `caption` is for two or three words.
	 */
	note: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "400",
		lineHeight: 16,
	},
	/**
	 * The guided tour's WHY block — `02-listing.md` §2.3 #3 specifies serif 17.5
	 * for it by name. Serif because §0.4 reserves the display face for "worth
	 * reading slowly", and the WHY paragraph is the one piece of prose in the app
	 * the buyer is meant to actually read rather than scan.
	 *
	 * Distinct from `body` (SF Pro 15) and from `title2` (serif 22 bold): this is
	 * regular weight at a reading size, not a heading.
	 */
	serifBody: {
		fontFamily: serif,
		fontSize: 18,
		fontWeight: "400",
	},
} as const satisfies Record<string, TextStyle>;

/**
 * Redline type scale (2026-07-30) — the owner-supplied "Percho Swipe Cards"
 * redline, for the four front faces it covers. Owner: 「全按redline覆盖」.
 *
 * Separate from `textStyles` for the same reason `redline` is separate from
 * `colors`: this is the CARD's scale, not the chrome's. Two differences matter
 * and are why the existing styles could not be reused:
 *
 *   · WEIGHT. `textStyles.display`/`title1`/`title2` are all serif **700**. The
 *     redline specifies **500** for every display line ("36px / 1.05 / 500"),
 *     and the reference board's headlines are visibly lighter than bold — that
 *     lighter serif IS the editorial register the redline is asking for.
 *   · LINE HEIGHT. The redline gives explicit ratios (1.05 display, 1.45 body,
 *     1.55 insight body). RN does not derive `lineHeight` from `fontSize`, so
 *     leaving it unset stacks serif headlines too tightly on device.
 *
 * `letterSpacing` values are the redline's `-0.8px` / `-0.2px` tracking.
 */
export const redlineText = {
	/**
	 * Listing price — "serif, 35px".
	 *
	 * This is the price the listing CARD renders as of 2026-08-13 (owner:
	 * 「整体不够沉浸 小字太多 底下的字再大一些 尤其是价格」 — demo
	 * `~/percho-prototypes/listing-panel-redesign/` approved). 27px
	 * (`priceCompact`) was the card's price after the hero grew to 0.618 and
	 * is retained below as the redline's scaled value.
	 */
	price: {
		fontFamily: serif,
		fontSize: 35,
		fontWeight: "500",
		letterSpacing: -0.8,
		lineHeight: 35,
	},
	/**
	 * The price on the swipe card after the hero grew to 64.8% (owner:
	 * 「下面的部分按比例小一点」). 35 × PANEL_SCALE ≈ 31.
	 *
	 * A separate token rather than a runtime `fontSize * PANEL_SCALE`: the theme
	 * is asserted by `theme/*.test.ts` as plain data, and a computed size would
	 * make the test restate the arithmetic instead of the intended value.
	 *
	 * No longer rendered on the listing card (2026-08-13 redesign made the
	 * full 35pt `price` the card price again). Kept for the redline reference
	 * and any future compact surface.
	 */
	priceCompact: {
		fontFamily: serif,
		fontSize: 27,
		fontWeight: "500",
		letterSpacing: -0.6,
		lineHeight: 27,
	},
	/** Community place name — "serif 38px, line-height 1". */
	place: {
		fontFamily: serif,
		fontSize: 38,
		fontWeight: "500",
		letterSpacing: -0.9,
		lineHeight: 38,
	},
	/** Trade-off question — "serif 32px, centered, line-height 1.06". */
	question: {
		fontFamily: serif,
		fontSize: 32,
		fontWeight: "500",
		letterSpacing: -0.6,
		lineHeight: 34,
	},
	/** Insight headline — "serif 30–32px, line-height 1.08". */
	insight: {
		fontFamily: serif,
		fontSize: 31,
		fontWeight: "500",
		letterSpacing: -0.7,
		lineHeight: 33,
	},
	/** Listing address — "14px semibold". */
	address: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "600",
		letterSpacing: -0.2,
	},
	/** Locality line — "12px muted". */
	locality: { fontFamily: fonts.ui, fontSize: 12, fontWeight: "400" },
	/** Listing story / community subtitle — "13–14px, line-height 1.45". */
	story: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "400",
		lineHeight: 19,
	},
	/**
	 * The listing CARD's story line after the 0.618 hero (2026-08-01).
	 *
	 * 13px kept — the redline's floor for body copy, and shrinking it further
	 * would read as fine print. The LEADING drops 19 → 14 (1.45 → 1.08), which is
	 * what makes two lines fit a 38.2% panel: at 19 the second line overflowed
	 * every device below a Pro Max. Tight for a paragraph, correct for a 2-line
	 * blurb that is scanned rather than read.
	 */
	storyCompact: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "400",
		lineHeight: 14,
	},
	/** Trade-off subtext — the redline says 12px / 1.45, not the 13px story size. */
	subtext: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "400",
		lineHeight: 17,
	},
	/** Community subtitle — 14px at the same 1.45. */
	subtitle: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "400",
		lineHeight: 20,
	},
	/** Insight body — "13px, line-height 1.55, max width 220". */
	insightBody: {
		fontFamily: fonts.ui,
		fontSize: 13,
		fontWeight: "400",
		lineHeight: 20,
	},
	/** Trade-off choice label — "14px semibold, line-height 1.35". */
	choice: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "600",
		lineHeight: 19,
	},
	/** CTA label — "13px semibold". */
	cta: { fontFamily: fonts.ui, fontSize: 13, fontWeight: "600" },
	/** Community CTA — "12px semibold". */
	ctaSm: { fontFamily: fonts.ui, fontSize: 12, fontWeight: "600" },
	/**
	 * Uppercase category pill — "10px / 700 / 0.1em".
	 *
	 * 0.1em at 10px = 1pt of tracking. Distinct from `textStyles.caption`
	 * (11px/600/1.2), which is the chrome's pill.
	 */
	label: {
		fontFamily: fonts.ui,
		fontSize: 10,
		fontWeight: "700",
		letterSpacing: 1,
		textTransform: "uppercase",
	},
	/** Chip text on the listing card — the redline's "9–10px". */
	chip: { fontFamily: fonts.ui, fontSize: 9.5, fontWeight: "500" },
	/** Community lifestyle block label — "10px", centered. */
	tile: {
		fontFamily: fonts.ui,
		fontSize: 10,
		fontWeight: "500",
		lineHeight: 13,
	},
	/** The insight card's "Top matches for you" — the redline says 10px. */
	microLabel: { fontFamily: fonts.ui, fontSize: 10, fontWeight: "400" },
	/** "18 Photos" / swipe hint — 11px. */
	micro: { fontFamily: fonts.ui, fontSize: 11, fontWeight: "400" },
	/** Insight recommendation caption — "9–10px". */
	nano: { fontFamily: fonts.ui, fontSize: 9.5, fontWeight: "400" },
	/**
	 * The 2026-08-13 listing-card redesign's text scale. The listing card now
	 * renders a natural-height text block under a flex media area, so its rows
	 * are sized independently of `PANEL_SCALE` — these are the redesign's
	 * numbers, kept as data so `listing-layout.test.ts` can assert the
	 * ≤190pt block and 3-tag SE fit.
	 */
	listingCard: {
		/** Price — 28/700, −1.1 tracking, line 28. */
		price: {
			fontFamily: serif,
			fontSize: 28,
			fontWeight: "700",
			letterSpacing: -1.1,
			lineHeight: 28,
		},
		/** Specs — "4 bd · 3 ba · 2,853 sqft". */
		specs: {
			fontFamily: fonts.ui,
			fontSize: 12.5,
			fontWeight: "600",
			lineHeight: 15,
		},
		/** Address — 12pt muted, one line. */
		address: { fontFamily: fonts.ui, fontSize: 12, fontWeight: "400" },
		/** Tag pill label — 10.5/600. */
		tag: { fontFamily: fonts.ui, fontSize: 10.5, fontWeight: "600" },
		/** CTA — "Explore home →". */
		cta: { fontFamily: fonts.ui, fontSize: 14, fontWeight: "600" },
		/** LISTING badge — 9.5/700 with 1pt tracking. */
		badge: {
			fontFamily: fonts.ui,
			fontSize: 9.5,
			fontWeight: "700",
			letterSpacing: 1,
		},
	},
} as const satisfies Record<string, TextStyle | Record<string, TextStyle>>;
