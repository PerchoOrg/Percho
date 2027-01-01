/**
 * Design tokens — the single source of truth for color, radius, and font
 * family across the whole app. Transcribed verbatim from spec-v3
 * `00-overview.md` §0.3 (= _spec.css :root). All WCAG AA-checked.
 *
 * HARD RULE (see prompts/_MASTER.md #1): this file is the ONLY place a hex
 * literal may appear. Component code references `colors.*` / `radii.*` /
 * `fonts.*` — never a raw hex string, never a literal border radius.
 */

import { DISPLAY_FAMILY } from "./display-family";

// ─── Color (§0.3) ───────────────────────────────────────────────────
export const colors = {
	/**
	 * The page is white (phase492; owner picked "green and amber" off
	 * `/demos/visual-refresh-v4`). Until then it was warm paper (#F7F5F0) under
	 * brown text — every colour in the chrome a step of one beige, which
	 * outside eyes read as machine-made. Now: white, near-black, one deep
	 * green.
	 * Nothing here is a tint of the green: wells and hairlines are neutral.
	 */
	bg: "#FFFFFF",
	surface: "#FFFFFF", // Cards, sheets, stat tiles — told from the page by a hairline
	surface2: "#F2F2F2", // Recessed wells, inputs
	border: "#E2E2E2", // Hairline dividers
	ink: "#111111", // Primary text
	/**
	 * Secondary and tertiary text. Three tiers a reader can tell apart AND
	 * read: 18.9 / 6.5 / 4.7 against `bg` (phase492, neutral greys; the brown
	 * tiers of phase367 measured 14.5 / 5.3 / 3.2 on the old paper).
	 *
	 * Both are AA (≥ 4.5) on `bg` and `surface`; on `surface2` they are 5.8
	 * and 4.2, so anything a buyer must read to understand a figure is still
	 * `ink2`, never `ink3`.
	 */
	ink2: "#5E5E5E",
	ink3: "#737373",
	/**
	 * A chart's context series — the state beside the city, the metro beside
	 * the ZIP, the cost lines that are not the largest. Lighter than `ink3` on
	 * purpose: a context bar that darkened with the text would close on the
	 * lead series it sits behind.
	 */
	seriesMuted: "#BDBDBD",
	/**
	 * The one colour (phase492): a deep green, with pure white and black. It
	 * is something to press, the finding itself — a rank, the community's own
	 * line on a chart — and the band behind a page's name. It was a greyed
	 * forest green (#0E6B57) from phase367.2 until then.
	 */
	accent: "#0E4534",
	accentDeep: "#0A3326", // Pressed accent
	/**
	 * The band: the solid green under a community's or a city's film, behind
	 * the page's name, and what is written on it. `onBandDim` is 6.6:1 on it.
	 * (The feed's place block wore it for a day, phase492–493.)
	 */
	band: "#0E4534",
	onBand: "#FFFFFF",
	onBandDim: "#B9CEC5",
	/**
	 * "Watch" — the ! beside a verdict line, what the dues do NOT cover. A
	 * meaning of its own, like `pos` and `neg`, and never the accent: it is the
	 * amber the accent used to be, kept for the one place amber meant caution.
	 */
	watch: "#B45309",
	pos: "#1B7A4D", // match · yes
	neg: "#B3402A", // no · destructive
	cta: "#0E4534", // Primary CTA fill = the green, white label
	/** Light chip/badge/button laid over a photo (§0.3). */
	glass: "rgba(255,255,255,0.92)",
	/**
	 * Immersive card foot gradient (§0.3 note, value approved by owner
	 * 2026-07-26): transparent → rgba(0,0,0,0.72) over the bottom ~45% of the
	 * card. The card face is ALWAYS dark — no light variant (§0.3 invariant).
	 */
	cardGradFrom: "transparent",
	cardGradTo: "rgba(0,0,0,0.72)",
	/** On-photo dark text/scrim helpers (card face is always dark). */
	onCard: "#FFFFFF",
	onCardDim: "rgba(255,255,255,0.72)",
	/**
	 * Base fill behind a media-less face. Only ever visible for a few ms before
	 * `CardSurface` paints over it, so it is the DARKEST stop of the ramp, never
	 * `ink` (the primary TEXT token, which read as a black screen on device).
	 */
	cardPlainTo: "#2E2118",
	/** Hairline arcs in the `CardSurface` motif — see `cardSurfaces`. */
	cardPlainRing: "rgba(255,255,255,0.05)",
	/**
	 * Amber for use ON a dark card. #B45309 — the chrome accent until
	 * phase367.2, `watch` now — is AA against the light `bg`, but on a
	 * media-less card's own warm ramp it drops to a barely-legible smudge
	 * (caught reviewing the milestone eyebrow). Same hue, raised luminance.
	 */
	accentOnCard: "#F0A94B",
	/** Dimming backdrop behind a bottom sheet / modal. */
	scrim: "rgba(0,0,0,0.4)",
	/**
	 * The photo-gallery backdrop (`components/listing/PhotoGallery.tsx`).
	 *
	 * Near-black rather than `bg` (#F4EEE4) on purpose, and it is the one surface
	 * in the app that opts out of warm paper: paper AROUND a photograph tints the
	 * photograph, and a buyer in the archive view is judging the house's colour,
	 * not ours. Not pure #000 either — a hair of warmth keeps it in the family
	 * and stops the letterbox bands reading as a dead region.
	 */
	photoVoid: "#0B0A09",
} as const;

/**
 * What a place is, by the colour of its tag (phase1652): the card's, over the
 * film, and the tiles' in Search, Saved and Send picks. White words on all
 * four, 7:1 or more. Owner, 2027-01-01, off `/demos/kind-tags-v2`: 「大小不用
 * 改变 … 变颜色就行 宝石色吧」 — for this tag alone; the rest of the app has one
 * colour, the green, which is a community's here.
 */
export const kindFill = {
	Community: "#0E4534",
	City: "#1D4FA0",
	"Metro area": "#6B2F86",
	Home: "#A3283F",
} as const;
export type KindWord = keyof typeof kindFill;

/**
 * The same as a line: a card's outline, a photograph's edge, a ring on the map.
 * The community's green is the map's brighter one, because the tag's reads as
 * black in a thin line (owner, 2027-01-01: 「这底下的边框不明显」; A of
 * `/demos/card-colours-v2`).
 */
export const kindLine = { ...kindFill, Community: colors.pos } as const;

/**
 * Redline card tokens (2026-07-30) — the owner-supplied "Percho Swipe Cards"
 * redline + reference board, adopted verbatim for the four front faces
 * (listing / community / trade-off / insight). Owner instruction:
 * 「全按redline覆盖」.
 *
 * This is a SECOND, deliberately separate palette from `colors` above, not a
 * replacement for it. `colors` is the app CHROME (warm paper bg, amber accent)
 * and still dresses the tab bar, detail pages, ask/area/challenge/milestone
 * faces. These four cards are what the redline specifies, and its accent is a
 * deep forest GREEN — mixing the two accents on one surface is what the redline
 * forbids ("Forest green is the only accent", "Do not add orange or blue
 * accents"). So the green never leaves these tokens, and the amber never enters
 * a redline face.
 *
 * (phase367.2: the chrome's accent is this same green now — `colors.accent` —
 * and the amber survives only as `colors.watch`. The palettes stay separate
 * for the reason below: each is transcribed from its own sheet.)
 *
 * Values transcribed from the redline's `--*` block, unchanged.
 */
export const redline = {
	/** `--card` — the card face. 2026-08-14 follow-up: #FFFDFC → #FFFFFF
	 * (owner: 「Card background 改为 #FFFFFF」) — pure white, page stays
	 * warm off-white so the card reads as lifted paper. */
	card: "#FFFFFF",
	/** `--surface` — chip / recessed fill on the card. */
	surface: "#F2F2F2",
	/** `--text-primary`. */
	ink: "#111111",
	/** `--text-secondary`. */
	ink2: "#5E5E5E",
	/** `--text-muted`. */
	ink3: "#8A8A8A",
	/** Listing story copy. */
	inkStory: "#4D4D4D",
	/** `--accent` — the green (`colors.accent` since phase492). */
	accent: "#0E4534",
	/**
	 * CTA fill for the 2026-08-13 listing-card redesign — slightly deeper than
	 * `accent` (#0E6B57) so the CTA reads as the primary action against the
	 * green-tinted tag pills. Same family, AA on `--card` either way.
	 */
	ctaDeep: "#0E4534",
	/** Pressed state for the accent fill. Darkening, never fading (see below). */
	accentDeep: "#0A3326",
	/** `--accent-soft` — the badge behind a choice / sparkle icon. Neutral
	 * since phase492: no tint of the green anywhere. */
	accentSoft: "#EFEFEF",
	/** `--border` — hairline dividers on a redline face. */
	border: "rgba(23,23,21,0.08)",
	/** White text/fills on a photo-led face. */
	onPhoto: "#FFFFFF",
	/** The community card's subtitle, white at 86% per the redline. */
	onPhotoDim: "rgba(255,255,255,0.86)",
	/** Category pill over a photo — "white translucent pill", 10px uppercase. */
	pill: "rgba(255,255,255,0.90)",
	/** The heart button's disc — "white 88% opacity". */
	heart: "rgba(255,255,255,0.88)",
	/**
	 * A saved heart — on the card corner and every explore surface (owner
	 * 2026-11-25: 「爱心是红色」, after phase395 made the save mark a heart).
	 */
	saved: "#FF3B4E",
	/** The "18 Photos" pill — "dark translucent background". */
	photoPill: "rgba(14,13,11,0.50)",
	/** Community lifestyle blocks — rgba(255,255,255,0.13) + a 0.15 border. */
	glassTile: "rgba(255,255,255,0.13)",
	glassTileBorder: "rgba(255,255,255,0.15)",
	/** Trade-off choice cards — rgba(255,255,255,0.82) + a 0.85 border. */
	choice: "rgba(255,255,255,0.82)",
	choiceBorder: "rgba(255,255,255,0.85)",
	/**
	 * Community photo scrim, TOP end (2026-08-02).
	 *
	 * The redline's overlay only darkened the foot, because the card's copy all
	 * sat at the foot. The name + blurb moved to the top (owner:
	 * 「把底部的文字移到顶部避免重复」) so the top needs its own dark end. Measured on
	 * the real Ashley Crossing cover, white-on-photo at the name was **2.00:1**
	 * before this — already failing WCAG at the redline's own composition, and a
	 * bright sky frame made it unreadable outright.
	 *
	 * Same hue as `communityScrimTo` (7,12,9) so the two ends read as one wash
	 * rather than two different greys.
	 *
	 * **0.50, was 0.72** (2026-08-02). Owner reported the video as not filling
	 * the card FOUR times, and the last screenshot showed hard-edged dark bands
	 * at top and bottom with the photo only in the middle — that was never a fit
	 * problem, it was THIS. At 0.72 only 28% of the footage survives at the top,
	 * which reads as a black band, not as a wash.
	 *
	 * 0.50 is the measured floor, not a guess: white over the brightest 8×8
	 * block in the real cover's top text zone is **4.05:1** at 0.50 (WCAG AA for
	 * large text is 3:1, normal text 4.5:1 — the name is 38px serif, the blurb
	 * 14px at 86% white), against 8.70:1 at 0.72. Half the video now shows
	 * through where a quarter did.
	 * `scripts/measure_text_contrast_over_media.py` in the
	 * `paginated-feed-and-swipe-ui` skill is the tool.
	 */
	communityScrimTop: "rgba(7,12,9,0.50)",
	/** Where the top wash has fully released the photo. */
	communityScrimTopFade: "rgba(7,12,9,0.12)",
	/** Community photo scrim stops (redline's 180deg overlay). */
	communityScrimFrom: "rgba(0,0,0,0)",
	communityScrimMid: "rgba(7,12,9,0.10)",
	/**
	 * The foot wash, under the tile row and the CTA.
	 *
	 * **0.55, was 0.88** — same report, same reason: 0.88 left only 12% of the
	 * footage visible, i.e. a black band. Measured 5.10:1 for white over the
	 * brightest foot block at 0.55 (vs 15.32:1 at 0.88), and the glass tiles
	 * carry their own fill on top of this, so the tile labels are not relying on
	 * the scrim alone.
	 */
	communityScrimTo: "rgba(7,12,9,0.55)",
	/** Trade-off atmospheric wash over its landscape backdrop. */
	tradeoffWashFrom: "rgba(255,255,255,0.10)",
	tradeoffWashMid: "rgba(255,255,255,0.90)",
	tradeoffWashTo: "rgba(255,255,255,1)",
	/** Insight face gradient — white into the well's grey. */
	insightFrom: "#FFFFFF",
	insightTo: "#F4F4F4",
} as const;

/**
 * The above-card feed header (phase183) — transcribed verbatim from the
 * owner's implementation handoff and `percho-header-redlines.svg` §03.
 *
 * A FOURTH deliberately separate palette, same reasoning as `redline` and
 * `explore` above: the handoff names six values by hex and they are the visual
 * truth source for that header. Every one is within a hair of an existing
 * token (`redline.ink` #171715, `redline.ink2` #6F6B65, `redline.accent`
 * #0E6B57, `redline.accentSoft` #EAF2EE) — transcribed rather than aliased so
 * the app and the sheet cannot drift, and so a future revision of the sheet
 * changes this block and nothing else.
 *
 * The header's CANVAS is not here: the handoff keeps it on the screen's own
 * paper (`colors.bg`), and lists #F7F6F2 only as the value to use if the app
 * had none.
 */
export const feedHeader = {
	/**
	 * White again, with the green in the type (phase494). The block sat on a
	 * green band in phase492 (「头重脚轻」) and inside a green page in phase493
	 * (「全包围太深了」); now the page is white and the three figures are what
	 * is green.
	 */
	/** The main title — the card's place. */
	title: "#111111",
	/** The figures. */
	figure: "#0E4534",
	/** The lines between the figures: a step darker than `colors.border`. */
	figureRule: "#D4D4D4",
	/** The context row and the figures' labels. */
	context: "#5E5E5E",
	/** Map pill label, pin and outline. */
	accent: "#0E4534",
	/** The pill is an outline on the page: white inside. */
	mapFill: "#FFFFFF",
	/** Pressed: the fill DARKENS. A filled control must not fade. */
	mapPressed: "#E3EAE7",
	/** A place's page: the way back, a neutral disc. */
	backFill: "#F2F2F2",
	backPressed: "#E2E2E2",
	backArm: "#0E4534",
	/** The homes deck's Next disc, pressed (phase834). */
	nextPressed: "#0A3226",
	/** Its progress: homes ahead, homes passed. */
	trackAhead: "#E3E3DF",
	trackSeen: "#9DBDB0",
} as const;

/**
 * The slices of a metro area's jobs by field, in their order (phase1599): six
 * fields and what is left over. The only many-coloured chart in the app; the
 * six were checked against each other for colour-blind readers in THIS order,
 * so a slice is not to be given another's place. `ink` is its percentage's.
 */
export const jobSlice = [
	{ fill: "#257DE0", ink: "#FFFFFF" },
	{ fill: "#F47230", ink: "#111111" },
	{ fill: "#00B894", ink: "#111111" },
	{ fill: "#F2A600", ink: "#111111" },
	{ fill: "#EE7FAC", ink: "#111111" },
	{ fill: "#008A17", ink: "#FFFFFF" },
	{ fill: "#BDBDBD", ink: "#111111" },
] as const;

/**
 * Redline radii the redline names that the app's five-step `radii` scale has no
 * slot for. Kept separate so `radii` stays the chrome's scale rather than growing
 * a step per card.
 */
/**
 * The question cards (phase979): the owner's own design, `Percho-V4.html`,
 * shown on `/demos/question-cards-v7` and approved there (「可以」). Its values,
 * as he drew them — the green is his #104E3D, a hair off `colors.accent`; the
 * chosen answer's ring and tick a brighter green; the pale greens behind a
 * chosen answer, a glyph and the reply line.
 *
 * Look B of `/demos/question-cards-v6` (his 「b」): a white card with a hairline
 * and a soft shadow, so it reads as a card on the white feed.
 */
export const questionCard = {
	green: "#104E3D",
	ink: "#111F1A",
	soft: "#576660",
	/** The tick, ring and number on the answer chosen. */
	brand: "#08724F",
	/** Behind the answer chosen. */
	chosenFill: "#EAF6EE",
	chosenInk: "#0B543E",
	chosenSoft: "#32594C",
	/** Behind a glyph; behind it once chosen. */
	glyphFill: "#EAF4ED",
	glyphFillOn: "#D1EBDC",
	glyph: "#125A44",
	/** The reply line under the answers. */
	glow: "#E9F5ED",
	skip: "#5C6B64",
	/** The card's hairline and an answer's. */
	edge: "#D5DBD7",
	answerEdge: "rgba(22,46,34,0.12)",
	shadow: "#10281E",
	/** An unchosen tick's ring on a list answer. */
	tickRing: "#BDC9C4",
	/** An unchosen tick on a picture. */
	tickOnPhoto: "rgba(13,37,29,0.2)",
	/** A picture not chosen, once one is: dimmed a little. */
	dim: "rgba(0,0,0,0.12)",
	sceneFill: "#E5F4F0",
	photoFill: "#DCE8E4",
	white: "#FFFFFF",
	/** Nothing: an unchosen list tick's fill. */
	clear: "rgba(255,255,255,0)",
} as const;

export const redlineRadii = {
	/** Community lifestyle block. */
	tile: 18,
	/** Trade-off choice card. */
	choice: 22,
	/** Insight recommendation thumbnail. */
	thumb: 14,
	/** The listing card's CTA pill — 46pt tall, radius 23 (§0.5 44pt floor). */
	listingCta: 23,
	/** Listing tag pill — radius 14 per the 2026-08-13 card redesign. */
	tag: 14,
	/** The LISTING badge pill on the media — radius 20. */
	badge: 20,
} as const;

/**
 * Backgrounds for faces with NO photograph (§0.3 names a dark treatment for
 * photo-backed faces and nothing for the rest).
 *
 * History: the media-less faces first filled with flat `ink` (#2B2116, the TEXT
 * token) and then with ONE shared brown ramp. Both read on device as a black
 * screen — "对于没有照片的卡面包括 tradeoff 的背景图你设计一下，不能黑屏"
 * (owner, 2026-07-27). Two problems, not one: the ramp bottomed out too dark,
 * AND all five kinds looked identical, so a run of them read as the same broken
 * card repeating.
 *
 * So each kind gets its OWN hue, carrying meaning rather than decoration:
 *   tradeoff  warm clay vs. cool slate — the split IS the card's question, and
 *             the §1.6 brightness feedback now moves across two distinct hues.
 *   challenge indigo — the quiz register, distinct from every other card.
 *   insight   amber — the brand accent's own family, "Percho noticed".
 *   milestone the brightest, warmest ramp: this is the ceremony card.
 *   ask       violet, for a preference-layer question with no place attached.
 *   askGeo    pine, for a geographic question (which side of town, how far out).
 *   area      cool blue-teal, for an area/city/zip card with no photo. Adjacent
 *             to `askGeo` on purpose — both are geography — but separated enough
 *             that an area card and a geo question don't read as the same card
 *             twice (they were literally the same pine on first review).
 *
 * Constraints every entry must satisfy (enforced by `card-surfaces.test.ts`):
 *   - stays in the dark family, so `onCard` / `onCardDim` / `glass` / `pos` /
 *     `neg` keep the contrast they were AA-checked against in §0.3;
 *   - the dark stop is never near-black (mean channel ≥ 0x20);
 *   - visibly chromatic (channel spread ≥ 8) — a neutral dark grey is exactly
 *     what "black screen" means to the eye;
 *   - `from` is materially lighter than `to`, so the ramp is legible as a ramp.
 *
 * `glow` is a single corner wash (transparent-ended gradient) — no blur, no
 * noise, no mesh: these cards are the majority of the stage-0 deck and a
 * full-card offscreen pass on each is not worth a texture.
 */
export const cardSurfaces = {
	tradeoff: { from: "#5A4230", to: "#2E2118", glow: "rgba(255,196,130,0.16)" },
	/** The right half of the trade-off split only. */
	tradeoffAlt: {
		from: "#2C4351",
		to: "#17262E",
		glow: "rgba(150,205,255,0.14)",
	},
	challenge: { from: "#413A63", to: "#221D34", glow: "rgba(180,170,255,0.16)" },
	insight: { from: "#5B4014", to: "#33240E", glow: "rgba(255,205,120,0.18)" },
	milestone: { from: "#6B3D1C", to: "#38200F", glow: "rgba(255,186,96,0.24)" },
	ask: { from: "#4A3A57", to: "#241C2E", glow: "rgba(214,170,255,0.14)" },
	askGeo: { from: "#2F4A46", to: "#17282A", glow: "rgba(140,225,205,0.14)" },
	area: { from: "#274A5E", to: "#132833", glow: "rgba(130,205,255,0.16)" },
} as const;

export type CardSurfaceVariant = keyof typeof cardSurfaces;

/**
 * Explore-page tokens (phase119) — transcribed verbatim from the owner's
 * `percho-explore-reference.html` `:root`, which is the visual truth source for
 * the home-detail redesign.
 *
 * A THIRD deliberate palette, same reasoning as `redline` above: the explore
 * page is cream (#F6F1E8) with the redline's deep forest green as its only
 * accent (`brand` === `redline.ctaDeep`), and the app chrome's amber never
 * enters it. Values only the explore page uses live here, not in `colors`.
 */
export const explore = {
	/** `--bg` — page background (cream). */
	bg: "#FFFFFF",
	/** `--surface` — raised card. */
	surface: "#FFFFFF",
	/** `--ink` / `--ink-2` / `--muted`. */
	ink: "#111111",
	ink2: "#4A4A4A",
	muted: "#737373",
	/** `--brand` — the green. Same value as `redline.ctaDeep`, by design. */
	brand: "#0E4534",
	/** `--chip` — neutral chip fill (segmented track, facts labels). */
	chip: "#F2F2F2",
	/** `--line` / `--line-strong` — hairlines. */
	line: "rgba(20,24,26,0.08)",
	lineStrong: "rgba(20,24,26,0.14)",
	/** Fit rows: match (green) and trade-off (amber) dot fills. */
	posBg: "#E2EDE7",
	posInk: "#0E4534",
	negBg: "#F6E7D6",
	negInk: "#96551A",
	/** The Heads up strip of a place's facts: `negBg` thinned to a wash (phase1210). */
	negWash: "#FFFAF4",
	/** `--scrim` — dark glass chip over the hero media (counter, ⊞, 🔊). */
	scrim: "rgba(8,16,13,0.55)",
	/** Light glass disc over the hero media (← / ↑ / save). */
	glass: "rgba(255,255,255,0.92)",
	/** Room-strip chip over the photo, resting state. */
	jumpChip: "rgba(255,255,255,0.15)",
	jumpChipBorder: "rgba(255,255,255,0.30)",
	/** Hero washes: a light cap at the top, a legibility wash at the foot. */
	heroScrimFrom: "rgba(8,16,13,0.30)",
	heroScrimTo: "rgba(8,16,13,0.62)",
	/**
	 * Collapsed app bar fill. The reference uses 0.93 + blur(18); RN has no
	 * backdrop blur without a native dep, so the fill runs nearly opaque instead
	 * — a translucent bar with no blur just shows scrolling text through itself.
	 */
	appbar: "rgba(255,255,255,0.97)",
	/** Cost bars 2–4 (bar 1 is `brand`): the reference's green ramp. */
	costBar2: "#5C9280",
	costBar3: "#9DBDB0",
	costBar4: "#CBDBD2",
	/** Full-screen viewer / grid backdrop (`#0B0F11` in the reference). */
	overlayBg: "#0B0F11",
	onMedia: "#FFFFFF",
	onMediaDim: "rgba(255,255,255,0.72)",
} as const;

/** Explore-page radii (reference: card 20 · tile 18 · sm 14; pill = `radii.pill`). */
export const exploreRadii = {
	card: 20,
	tile: 18,
	sm: 14,
} as const;

// ─── Radius (§0.3) — only these five steps exist ────────────────────
export const radii = {
	card: 28,
	sheet: 24,
	tile: 14,
	btn: 16,
	pill: 999,
} as const;

// ─── Font families (§0.3 / §0.4) ────────────────────────────────────
// `ui` = SF Pro Text, which is the iOS system face ('System' resolves to SF Pro).
//
// `display` is the editorial serif. The redline names a STACK —
//   "New York", "Iowan Old Style", "Baskerville", "Georgia", serif
// — and the first entry matters: **New York is the iOS system serif** and it has
// LINING (equal-height) figures. Georgia, the stack's 4th fallback, has OLD-STYLE
// figures: its 9 descends below the baseline and its 6/8 ascend above cap height.
//
// That is not cosmetic on this product. `$968,000` in Georgia renders as a
// visibly uneven up-and-down row of digits, where the redline's reference board
// shows one flat row (measured: all six digits span y388–409 exactly). The owner
// caught it on sight — 「你这个房价的字体明显不对啊」 (2026-07-30).
//
// RN resolves `fontFamily` through Core Text, so the documented iOS name for the
// system serif works directly: `ui-serif` is the CSS spelling, `"New York"` is
// the family name Core Text registers. `displayFallback` keeps Georgia reachable
// so a platform without New York still gets a serif rather than defaulting to
// sans — see `serifStack()` in `typography.ts`, which is what call sites use.
//
// Android has no New York: there `DISPLAY_FAMILY` is the system `serif`
// (`display-family.android.ts`, which Metro reads in this import's place).
export const fonts = {
	display: DISPLAY_FAMILY,
	displayFallback: "Georgia",
	ui: "System",
} as const;
