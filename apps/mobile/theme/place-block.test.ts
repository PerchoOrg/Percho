/**
 * The place block's geometry (phase378; above the card since phase379; set
 * down on it, larger, in phase380), asserted against the component's source.
 *
 * Read as text rather than rendered, the same way `listing-layout.test.ts`
 * pins the card's composition: the mobile vitest suite is deliberately
 * react-native-free (`vitest.config.ts`), so a number that lives in a
 * `StyleSheet` can only be checked this way. What the model DECIDES is tested
 * for real in `lib/feed/place-block.test.ts`, and what the block's height
 * costs the film in `theme/card-aspect.test.ts`; this file guards the drawing.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FACTS_ROW, PLACE_ROW, ROW_GAP } from "./feed-page";

const BLOCK = readFileSync("components/feed/PlaceBlock.tsx", "utf8");

/**
 * The block with its comments stripped. Not tidiness: the component's own
 * doc blocks quote the numbers and the words this file looks for ("no border
 * and no shadow", "36pt"), so a match against the raw text can be satisfied
 * by prose alone, with the declaration deleted.
 */
const CODE = BLOCK.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/** Every `const NAME = <number>;` declared at the top level of the block. */
function constants(source: string): Record<string, number> {
	const out: Record<string, number> = {};
	for (const m of source.matchAll(/^const ([A-Z_]+) = ([\d.]+);$/gm)) {
		if (m[1] !== undefined && m[2] !== undefined) out[m[1]] = Number(m[2]);
	}
	return out;
}

const C = constants(BLOCK);

function n(name: string): number {
	const value = C[name];
	expect(value, `${name} not declared in PlaceBlock.tsx`).toBeDefined();
	return value ?? Number.NaN;
}

describe("the block's rows", () => {
	/**
	 * 106 at 390: a 44pt place row (the 17pt line and the handoff's 44pt Map
	 * pill), 8, and a 54pt figures row (30pt figures over 14pt labels; 48 for
	 * 26 over 13 until phase492's larger type). The
	 * rows are declared in `theme/feed-page.ts`, which finds room for them per
	 * screen, so the two cannot drift.
	 */
	it("is 106 — two rows and the gap between", () => {
		expect(PLACE_ROW).toBe(44);
		expect(ROW_GAP).toBe(8);
		expect(FACTS_ROW).toBe(54);
		expect(CODE).toContain("minHeight: PLACE_ROW * k");
		expect(CODE).toContain("minHeight: FACTS_ROW * k");
		expect(CODE).toContain("marginTop: ROW_GAP * k");
		// The room above is the page's, not the block's.
		expect(CODE).not.toContain("paddingTop");
	});

	/**
	 * "增大上面的文字" (owner, 2026-11-24): the line 14 → 16, the figures 22 →
	 * 26, the labels 12 → 13 — as large as three figures across will go
	 * before most of the real rows have to shrink.
	 */
	it("sets the text larger than phase379 did", () => {
		// And larger again in phase492 (owner approved the scale off
		// `/demos/visual-refresh-v1`): 17, 30, 14. The figures came down to
		// 19 / 12.5 in phase831, one row on every card (`/demos/card-figures-v1`),
		// and the figure to 17 in phase1103, when a community's row became four
		// (`/demos/card-hoa-figure-v1`).
		expect(n("PLACE_SIZE")).toBe(17);
		expect(n("FIGURE_SIZE")).toBe(17);
		expect(n("LABEL_SIZE")).toBe(12.5);
	});

	/**
	 * `minHeight`, never `height`: a larger system text size grows a row
	 * instead of clipping it, and a row with no text yet is as tall as a full
	 * one, so nothing moves when the first card lands.
	 */
	it("lets the rows grow rather than clip", () => {
		expect(CODE).not.toMatch(/\bheight: (PLACE_ROW|FACTS_ROW)/);
		expect(CODE).not.toContain("allowFontScaling={false}");
	});

	/**
	 * "Header left = existing card left + 8", the handoff's rule for anything
	 * above the card. Derived from the gutter, so it follows if that moves.
	 */
	it("insets 8 from each CARD edge, not from the screen", () => {
		expect(n("CARD_EDGE_INSET")).toBe(8);
		expect(CODE).toContain("const EDGE = GUTTER + CARD_EDGE_INSET;");
		expect(CODE).toContain("paddingHorizontal: EDGE * k");
	});

	/**
	 * Every dimension is × the screen's own factor (owner decision 5 of the
	 * header, carried over), so the proportion approved at 390 holds
	 * everywhere. The sheet is therefore a factory, and a number that forgot
	 * its `* k` is the failure this catches.
	 */
	it("scales every dimension with the screen", () => {
		expect(CODE).toContain("function sheet(k: number)");
		expect(CODE).toContain("headerScale(width)");
		expect(CODE).toContain("useMemo(() => sheet(k), [k])");
		const body = CODE.slice(CODE.indexOf("function sheet(k: number)"));
		const bare = [
			...body.matchAll(
				/\b(width|height|minWidth|minHeight|fontSize|lineHeight|margin\w*|padding\w*|borderRadius|letterSpacing|gap|top|left):\s*([\d.]+)\s*[,}]/g,
			),
		].filter((m) => Number(m[2]) !== 0);
		expect(bare.map((m) => `${m[1]}: ${m[2]}`)).toEqual([]);
	});

	/**
	 * Never a second line: every text is one line, and a long one gives up
	 * its SIZE before its tail (owner, 2026-09-07: 「Don't cut the community
	 * name if it is too long, use smaller size instead」). An explicit
	 * `lineHeight` would defeat that — iOS clips auto-shrunk text against one.
	 */
	it("never wraps; only the figures shrink to fit", () => {
		const texts = CODE.match(/<Text\b[\s\S]*?>/g) ?? [];
		const lines = CODE.match(/numberOfLines=\{1\}/g) ?? [];
		// Less one: a trade-off's "You tab", nested in the line it is part of.
		expect(lines).toHaveLength(texts.length - 1);
		// The figure and its label — each alone in its column — and a place
		// page's title, alone on its line. Since phase795 a community's name,
		// which gives up size so its city stays beside it. One figures row
		// for every card since phase831.
		expect(CODE.match(/adjustsFontSizeToFit/g) ?? []).toHaveLength(4);
		expect(n("FIGURE_MIN_SCALE")).toBeGreaterThanOrEqual(0.75);
		expect(n("LABEL_MIN_SCALE")).toBeGreaterThanOrEqual(0.75);
		expect(CODE.slice(CODE.indexOf("function sheet"))).not.toContain(
			"lineHeight",
		);
	});
});

describe("map control B", () => {
	/**
	 * The handoff's control was 84 x 44 — the row's whole height in green
	 * (owner, 2026-11-27: 「map 还是有点突兀可能是背景绿色太大？」). About half
	 * that area now, and the row's height is still what a finger gets.
	 */
	it("is 68 x 32 at radius 16, a pill inside the row, and darkens when pressed", () => {
		// 64 x 30 until phase492, which raised its word from 13 to 14.
		expect(n("MAP_WIDTH")).toBe(68);
		expect(n("MAP_HEIGHT")).toBe(32);
		expect(n("MAP_HEIGHT")).toBeLessThan(PLACE_ROW);
		expect(n("MAP_RADIUS")).toBe(n("MAP_HEIGHT") / 2);
		expect(CODE).toContain("const MAP_SLOP = (PLACE_ROW - MAP_HEIGHT) / 2;");
		expect(CODE).toContain("top: MAP_SLOP + TOUCH_SLOP");
		// A floor, not a fixed frame: the pill widens for a scaled label.
		expect(CODE).toContain("minWidth: MAP_WIDTH");
		expect(CODE).toContain("minHeight: MAP_HEIGHT");
		expect(CODE).toContain("mapPressed: { backgroundColor:");
	});

	/**
	 * The pin is a teardrop: one box, three corners rounded to half its width
	 * and the fourth sharp, turned 45° so the sharp one points down. The size
	 * is the whole icon, not its head (owner, 2026-09-07: too big at 21.7;
	 * 18 until the pill itself was made smaller in phase404.11).
	 */
	it("draws a 14-TALL teardrop pin", () => {
		expect(n("PIN_SIZE")).toBe(14);
		expect(CODE).toContain("const PIN_HEAD = PIN_SIZE / PIN_TIP_RATIO;");
		expect(CODE).toContain("height: PIN_SIZE * k");
		expect(n("PIN_STROKE")).toBeLessThan(1.75);
		expect(CODE).toContain("borderTopLeftRadius: (PIN_HEAD / 2) * k");
		expect(CODE).toContain("borderBottomRightRadius: 0");
		expect(CODE).toContain('transform: [{ rotate: "45deg" }]');
	});

	/** Exactly the word. Not "MAP", not an icon-only button. */
	it("says Map", () => {
		expect(CODE).toMatch(/>\s*Map\s*<\/Text>/);
	});

	/** Laid out before the place line, so a long line cannot push it off. */
	it("is never squeezed by the place line", () => {
		const map = CODE.slice(CODE.indexOf("\t\tmap: {"));
		expect(map.slice(0, map.indexOf("},"))).toContain("flexShrink: 0");
	});
});

/**
 * Owner, 2026-11-26, on the one-line link above the block: 「字太小 把现在的map
 * button替换掉吧」.
 */
/**
 * Owner, 2026-11-26: 「字体不统一 如果社区或者city名字长 前半部分就很小 想想办法」.
 * A place line that shrank beside the pill read as a different face.
 */
describe("the place row is one size", () => {
	it("draws both halves of the line at PLACE_SIZE, and Map a size under it", () => {
		const body = CODE.slice(CODE.indexOf("function sheet(k: number)"));
		const place = body.slice(body.indexOf("\t\tplace: {"));
		expect(place.slice(0, place.indexOf("}"))).toContain(
			"fontSize: PLACE_SIZE * k",
		);
		// Owner, 2026-11-26: 「感觉map按键太突兀了」 — the pill's word had been
		// raised to the line's 16; 14 again in phase404.10, 13 in the smaller
		// pill of phase404.11; 14 beside the 17pt line of phase492.
		expect(n("MAP_LABEL_SIZE")).toBe(14);
		expect(n("MAP_LABEL_SIZE")).toBeLessThan(n("PLACE_SIZE"));
	});

	it("shows the line's second half whole or not at all", () => {
		// Measured off-screen at its own width; drawn only when both halves
		// fit the room the row has left — never laid out and hidden.
		expect(CODE).toContain("leadWidth + restWidth <= room + 0.5");
		expect(CODE).toContain("{fits && (");
		expect(CODE).not.toContain("opacity: 0 }");
	});

	/** Owner, 2026-11-27: 「把map放到title后面」. */
	it("seats Map right after the line, not at the row's far edge", () => {
		const body = CODE.slice(CODE.indexOf("\t\tplaceSlot: {"));
		const slot = body.slice(0, body.indexOf("},"));
		expect(slot).toContain("flexShrink: 1");
		expect(slot).not.toMatch(/\bflex: 1\b/);
		// The line is told the room Map leaves it.
		expect(CODE).toContain("room={rowWidth - mapRoom}");
	});
});

/**
 * A place's own page (phase404.9; owner, 2026-11-26, of the back text beside
 * the pill: 「左边返回的按键和右边的homes大小格式有点乱 重新设计下innner page」,
 * then option 1 of `/demos/feed-focus-v3`).
 */
describe("a place's page: the row is its header", () => {
	it("draws the way back in the Map pill's height and radius, in a quiet fill", () => {
		const body = CODE.slice(CODE.indexOf("backDisc: {"));
		const disc = body.slice(0, body.indexOf("},"));
		expect(disc).toContain("width: MAP_HEIGHT * k");
		expect(disc).toContain("minHeight: MAP_HEIGHT * k");
		expect(disc).toContain("borderRadius: MAP_RADIUS * k");
		expect(disc).toContain("backgroundColor: feedHeader.backFill");
	});

	it("centres the place on the screen, clear of both controls", () => {
		const body = CODE.slice(CODE.indexOf("headerTitle: {"));
		const title = body.slice(0, body.indexOf("},"));
		expect(title).toContain('position: "absolute"');
		expect(title).toContain(
			"paddingHorizontal: (MAP_WIDTH + PLACE_MAP_GAP) * k",
		);
	});

	it("replaces the per-card place line, and keeps Map", () => {
		const row = CODE.slice(CODE.indexOf("{header !== undefined ? ("));
		const header = row.slice(0, row.indexOf("{onOpenMap !== undefined && ("));
		expect(header.slice(0, header.lastIndexOf(") : ("))).not.toContain(
			"{line}",
		);
		expect(CODE).toContain("{onOpenMap !== undefined && (");
	});
});

describe("what the block must not become", () => {
	/**
	 * The header this replaced said the card's name again, at 36pt (owner,
	 * 2026-11-23: "信息本身也和卡片有重合"). The block has no title face and no
	 * slot for one — and none of what earlier headers carried.
	 */
	it("has no title, wordmark or community count", () => {
		expect(CODE).not.toContain("DM_SERIF_FONT");
		expect(CODE).not.toContain("model.title");
		expect(CODE).not.toContain("Percho");
		expect(CODE).not.toContain("communityCount");
		expect(CODE).not.toContain("Scope");
	});

	/** No panel, no border, no shadow — the block is on the page's white. */
	it("draws no container", () => {
		expect(CODE).not.toContain("shadow");
		expect(CODE).not.toContain("elevation");
		const wrap = CODE.slice(CODE.indexOf("wrap: {"));
		expect(wrap.slice(0, wrap.indexOf("},"))).not.toMatch(/border/);
		// The block's own white. The kind's tag before the name (phase990, the
		// owner's 「b」 off `/demos/film-subtitles-v8`) is in its kind's colour,
		// the body and the point alike (phase1652).
		expect(CODE.match(/backgroundColor: colors\.\w+/g)).toEqual([
			"backgroundColor: colors.bg",
		]);
		expect(CODE).toContain("backgroundColor: kindFill[kind]");
		expect(CODE).toContain("borderLeftColor: kindFill[kind]");
	});

	/**
	 * Separate controls, each its own target: Map, a figure — on a place's
	 * own page, the way back (phase404.9) — and over a home card, "more"
	 * (phase543). The place line is text since phase404.10. Never one button around the
	 * block.
	 */
	it("wraps no shared button around the block", () => {
		// More, Next home, Map (on a place's page and, since phase1009, after
		// a named card's grey words), a figure — and Back, the page bar's
		// shared disc since phase915.
		expect(CODE.match(/<Pressable/g) ?? []).toHaveLength(5);
		expect(CODE.match(/<BackDisc/g) ?? []).toHaveLength(1);
		const wrap = CODE.slice(CODE.indexOf("<View style={[styles.wrap"));
		expect(wrap.slice(0, 80)).not.toContain("Pressable");
	});

	/** A figure with nowhere to go is text: nothing dims under a finger. */
	it("makes a figure a control only when it opens something", () => {
		expect(CODE).toContain("onOpenCell !== undefined ? (");
	});
});

describe("a community's card: its name first (phase795)", () => {
	/**
	 * Owner, 2026-12-08 (「用方案x 但是对长名字缩小字体 不要删掉city等信息」):
	 * the name shrinks; the city beside it is never dropped and never shrinks.
	 */
	it("shrinks a long name and keeps the city whole", () => {
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		expect(n("NAME_MIN_SCALE")).toBeLessThanOrEqual(0.6);
		expect(sheetCode).toMatch(/name: \{\s*flexShrink: 1,\s*minWidth: 0,/);
		expect(sheetCode).toMatch(/nameCity: \{\s*flexShrink: 0,/);
	});

	/** The card under the block is where every other card is. */
	it("keeps the two rows' heights", () => {
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		expect(sheetCode).toMatch(/nameRow: \{\s*minHeight: PLACE_ROW \* k,/);
		expect(sheetCode).toMatch(
			/figuresRow: \{\s*minHeight: FACTS_ROW \* k,\s*marginTop: ROW_GAP \* k,/,
		);
	});

	/**
	 * Map back over the card (phase1009, P2 off `/demos/card-name-row-v6`),
	 * after the grey words, only when the feed hands it one — none in a
	 * place's own deck; and a place's own page keeps its header.
	 */
	it("draws Map only when given one, and only where no header is drawn", () => {
		const line = CODE.slice(CODE.indexOf("function NamedLine"));
		expect(line).toContain("{onOpenMap !== undefined && (");
		expect(CODE).toContain(
			"const named = header === undefined ? model.named : null;",
		);
	});

	/**
	 * Owner, 2026-12-12: 「把第一行的位置固定」. The tag and name are placed,
	 * not pushed: no measuring, no line that comes and goes.
	 */
	it("puts the name's line in one place on every card", () => {
		const line = CODE.slice(
			CODE.indexOf("function NamedLine"),
			CODE.indexOf("function sheet"),
		);
		expect(line).not.toContain("onLayout");
		expect(line).not.toContain("marginTop");
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		expect(sheetCode).toMatch(
			/namedTop: \{\s*position: "absolute",[^}]*top: \(NAME_LINE_CENTRE - NAME_LINE \/ 2\) \* k,/,
		);
		// Both lines are placed, not laid out, so the figures do not move; the
		// second ends above the figures' hairline.
		expect(n("SECOND_TOP") + n("SECOND_LINE")).toBeLessThan(
			PLACE_ROW + ROW_GAP,
		);
	});
});

describe("one figures row on every card (phase831)", () => {
	/** Owner: 「做a 所有卡片都用这个format」 — one row, drawn one way. */
	it("draws a community's, a city's and a home's figures with one row", () => {
		expect(CODE.match(/<FiguresRow\b/g) ?? []).toHaveLength(2);
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		expect(sheetCode).toMatch(/figure: \{[^}]*textAlign: "center"/);
		expect(sheetCode).toMatch(/label: \{[^}]*textAlign: "center"/);
	});

	/**
	 * Owner, 2026-12-21: 「community tag和名字的左右两端能和下面这一行的最左右保持
	 * 一致吗」, then 「词1 c」 — the figures spread to both edges, the name at
	 * the right end of its line.
	 */
	it("spreads the figures edge to edge and ends the name on the right (phase1110)", () => {
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		expect(sheetCode).toMatch(
			/figuresRow: \{[^}]*justifyContent: "space-between"/,
		);
		expect(sheetCode).toMatch(/cellStart: \{ alignItems: "flex-start" \}/);
		expect(sheetCode).toMatch(/cellEnd: \{ alignItems: "flex-end" \}/);
		expect(sheetCode).toMatch(
			/name: \{[^}]*marginLeft: "auto",\s*textAlign: "right"/,
		);
	});

	/**
	 * Owner, 2026-12-21: 「为啥感觉这四个部分不均匀呢？」, then 「b」 off
	 * `/demos/card-figure-gaps-v1` — no figure has a width but its text's, so
	 * `space-between` leaves the same room either side of every line.
	 */
	it("shares the space between the figures out evenly (phase1114)", () => {
		const row = CODE.slice(
			CODE.indexOf("function FiguresRow"),
			CODE.indexOf("function Figure({"),
		);
		expect(row).not.toMatch(/width|flexGrow|flexBasis/);
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		const cell = sheetCode.match(/\bcell: \{([^}]*)\}/)?.[1] ?? "";
		expect(cell).toContain("flexShrink: 1");
		expect(cell).not.toMatch(/\bwidth|flexGrow|flexBasis/);
	});

	/** 「我只看到第一第二格之间有一条线」: a fill of its own width, not a border. */
	it("draws every line between figures as a fill a point wide (phase1114)", () => {
		expect(n("RULE_WIDTH")).toBeGreaterThanOrEqual(1);
		const sheetCode = CODE.slice(CODE.indexOf("function sheet"));
		const rule = sheetCode.match(/\brule: \{([^}]*)\}/)?.[1] ?? "";
		expect(rule).toContain("width: RULE_WIDTH");
		expect(rule).toContain("backgroundColor: feedHeader.figureRule");
		expect(rule).not.toContain("border");
	});
});
