/**
 * The block above the feed card (phase378) — one read of the ACTIVE CARD:
 * where the place is, the Map button's target, and up to three figures the
 * film cannot show.
 *
 *     Alpharetta · Fulton County          [Map]
 *     $747K          Top 1–7%        25 mi
 *     ZIP 30005 homes  schools nearby  north of Atlanta
 *
 * ── What this replaced, and why ─────────────────────────────────────────────
 *
 * `feed-header.ts` (phase183): the header above the card — a breadcrumb over
 * the card's name at 36pt with a chevron and the Map pill. Owner 2026-11-23:
 * "感觉还是以填充为主 信息本身也和卡片有重合". He was right on both counts: the
 * name was on the card 500pt below, the chevron opened the page Explore
 * opens, and on a city card the city was written three times. Only the
 * county / city and Map were not already on the card.
 *
 * So the name is said once, on the card, and what is left says what the card
 * does not, in the header's place and at its height (owner, 2026-11-24:
 * "numbers above the card" — option 1 of `/demos/feed-above-card-v1`). For a
 * day it sat UNDER the card, with the film moved to the top of the screen
 * (phase378, his first pick, "方案2").
 *
 * ── The words come from the server ──────────────────────────────────────────
 *
 * `card.glance` is built by `/api/mobile/feed` from the place's stored profile
 * (`apps/web/lib/feed/glance.ts`), so a figure can be swapped or reworded
 * without an app release. A card with no glance — an older server, a listing —
 * still names its place from its own fields, and prints no figures. Same rule
 * as ever: every segment is REAL or absent, and nothing is guessed from an
 * address.
 *
 * ── Why the targets are DATA, not closures ──────────────────────────────────
 *
 * This directory is the pure, tested layer (no react / react-native / expo /
 * zustand anywhere in `lib/feed`). `feed.tsx` turns an id into a `router`
 * call, which is also what keeps the affordances honest: no map target, no
 * Map button; no page, and a figure is text.
 *
 * ── The Map button lands on the card's SUBJECT (owner, 2026-09-14) ──────────
 *
 * "clicking the map button should be redirected to that community or home on
 * map, not just the county area." A card that carries its own coordinates
 * yields `mapPoint`; `mapUnitId` is the fallback for one that does not, and
 * the city card's only (and correct) target.
 */
import { type GlanceCell, dollarsOf } from "@percho/shared/glance";
import { abbreviateAddress } from "./abbreviate-address";
import type { CommunityCardV3, FeedCardV3, ListingCardV3 } from "./card-types";
import type { GeoUnit } from "./geo-unit";
import { openingProgress } from "./opening";
import type { TradeoffAnswer } from "./signals";

/**
 * Which card the block is a read of. `empty` belongs to no card — the deck
 * has nothing in it — and carries NO text: 「加载出什么就显示什么 不要预测」
 * (owner, 2026-09-09). The rows keep their height, so nothing moves when the
 * text arrives.
 *
 * Carried for tests and for reading a model in the debugger; nothing
 * branches on it.
 */
export type PlaceBlockKind =
	| "home-tour"
	| "community-tour"
	| "city-tour"
	| "trade-off"
	| "empty";

/**
 * A question card has no place and must not borrow one. In its place, a
 * title that says how few questions there are, and what an answer is for:
 *
 *     One quick question
 *     So we show you the right places.
 *
 * — "One last question" on the last of this person's own path
 * (`openingPath`), when there was one before it — and, on the trade-offs
 * after the opening, "Trade-off" over what an answer does and the way to the
 * You tab, where the answers are kept and changed.
 *
 * A count and a bar of steps came in with phase753, went out with phase763
 * (「不用写一共几个问题 还有进度」, when there were nine), came back with
 * phase779 (「还是改成之前问题进度模式 现在很confuse」) and went out again with
 * phase788, once there were two (「1 of 2 没必要了 换一个title」).
 *
 * The line read "never hide a place" until a buyer looking at homes could be
 * dealt a deck without the places over their budget (phase759).
 */
const FIRST_LEAD = "One quick question";
const LAST_LEAD = "One last question";
const TRADEOFF_LEAD = "Trade-off";
const MOVE_NOTE = "So we show you the right places.";
const QUESTION_NOTE = "Places that fit your answers come first.";

export interface PlaceBlockModel {
	/** The card this block is a read of. `null` in the `empty` state. */
	activeCardId: string | null;
	kind: PlaceBlockKind;
	/** The place line's first, darker part: "Alpharetta". Empty = no text. */
	lead: string;
	/** Its second, lighter part: "Fulton County". Empty when there is none. */
	rest: string;
	/** The figures under the line, in the order drawn. Three at most. */
	cells: readonly GlanceCell[];
	/** The page a figure opens, or null — then the figures are text. */
	explore: { kind: "community" | "city"; slug: string } | null;
	/** What the Map button's label names. */
	mapName: string;
	/** Geo-unit id for `?focus=`, or null. The FALLBACK target — `mapPoint`
	 * wins when both exist; no Map button when both are null. */
	mapUnitId: string | null;
	/**
	 * The card's own point — a home's location, a community's centroid — or
	 * null. `kind` picks the landing zoom: a home is a single mark and wants
	 * the street, a community is a dot with a neighbourhood around it.
	 */
	mapPoint: { lat: number; lng: number; kind: "community" | "home" } | null;
	/**
	 * A question card's row under the line, in place of the figures; null on
	 * every other card. `toYou` is the link to the You tab's answers.
	 */
	question: { note: string; toYou: boolean } | null;
	/**
	 * A community's card on the feed (phase795): the block opens on the
	 * community's NAME with its city after it in small type, over three
	 * figures that each say they are the place's (`glance.named`). Owner,
	 * 2026-12-08: the block's first line was the city while the name sat low
	 * on the film. Null for every other card, and for a community from a
	 * server that sends no such figures — those keep `lead` / `rest` / `cells`.
	 * A card in a place's own deck is named by `deckNamed` (phase823).
	 *
	 * A city's card is written the same way (phase801; owner, 2026-12-08:
	 * 「city卡也保持一致的格式」): the city's name, then its county and state
	 * as its own page writes them ("Fulton County, GA"), over its figures.
	 * `where` is what follows the name.
	 */
	named: { name: string; where: string; cells: readonly GlanceCell[] } | null;
	/**
	 * A question card in the owner's look (phase979, `/demos/question-cards-v7`):
	 * the block is the card's header — the mark, "Tune your feed", My picks —
	 * over the question itself, its line break kept. Null for every other card.
	 */
	tune: { title: string } | null;
}

export interface PlaceBlockInput {
	/** `deck[activeIndex]`. Undefined while the deck is empty. */
	card: FeedCardV3 | undefined;
	geoUnits: readonly GeoUnit[];
	communities: readonly CommunityCardV3[];
	/** The questions answered — a question card's progress. */
	answers?: readonly TradeoffAnswer[] | undefined;
	/** The questions Search answered (`settledBySearch`): not counted. */
	settled?: ReadonlySet<string>;
}

/**
 * `Gwinnett` → `Gwinnett County`, and undefined stays undefined. The column
 * is the bare name; without the word half the counties here read as towns
 * (Douglas, Henry, Newton, Walton are all also place names in this metro).
 */
function countySegment(county: string | undefined): string | undefined {
	return county === undefined || county === "" ? undefined : `${county} County`;
}

const present = (...segments: readonly (string | undefined)[]): string[] =>
	segments.filter((s): s is string => s !== undefined && s !== "");

const joined = (...segments: readonly (string | undefined)[]): string =>
	present(...segments).join(" · ");

/** The unit an id names, or undefined — an id the pool cannot resolve is no
 * more a map target than no id at all. */
/**
 * "Suwanee, GA" — the city as an address writes it (phase404.12, owner:
 * 「加ga」). What the server's line leads with; these are the phone's own
 * fallbacks saying the same.
 */
function cityState(
	city: string | undefined,
	state: string | undefined,
): string | undefined {
	if (city === undefined || city === "") return undefined;
	return state ? `${city}, ${state}` : city;
}

function unitOf(
	id: string | undefined,
	units: readonly GeoUnit[],
): GeoUnit | undefined {
	return id === undefined ? undefined : units.find((u) => u.id === id);
}

/**
 * The community a listing's `communityId` names. Matched on id OR slug,
 * because the wire sends the SLUG (`apps/web/app/api/mobile/feed/route.ts`)
 * while a pool community's own `id` is the row's uuid.
 */
function communityOf(
	id: string | undefined,
	communities: readonly CommunityCardV3[],
): CommunityCardV3 | undefined {
	return id === undefined
		? undefined
		: communities.find((c) => c.id === id || c.slug === id);
}

const EMPTY: PlaceBlockModel = {
	activeCardId: null,
	kind: "empty",
	lead: "",
	rest: "",
	cells: [],
	explore: null,
	mapName: "",
	mapUnitId: null,
	mapPoint: null,
	question: null,
	named: null,
	tune: null,
};

/**
 * A home's figures over its card (phase537): price, beds · baths, square
 * feet — what `/demos/home-photos-v2` drew there. The photo card carries no
 * price of its own. Read off the card's own fields; a part the listing does
 * not have is left out, never filled.
 */
export function homeCells(card: ListingCardV3): GlanceCell[] {
	const parts = card.bedBathSqft.split(" · ").map((p) => p.trim());
	const part = (unit: string) =>
		parts.find((p) => p.endsWith(` ${unit}`))?.slice(0, -unit.length - 1);
	const beds = part("bd");
	const baths = part("ba");
	const sqft = part("sqft");
	const cells: GlanceCell[] = [];
	if (card.priceLabel)
		cells.push({ value: card.priceLabel, label: "list price" });
	if (beds && baths)
		cells.push({ value: `${beds} · ${baths}`, label: "beds · baths" });
	else if (beds) cells.push({ value: beds, label: "beds" });
	if (sqft) cells.push({ value: sqft, label: "sqft" });
	return cells;
}

/**
 * The figures over a home shown as its photos (phase551): beds, baths,
 * square feet and the year it was built (phase565), one to a cell — the block every card has, at the size every
 * card is. The card took the figures row's height for a few hours (phase546)
 * and the owner asked for one card size: 「能不能把home card的大小和别的统一
 * 一下？」. The price is on the card itself, so it is not said here.
 */
export function homeSpecCells(card: ListingCardV3): GlanceCell[] {
	const parts = card.bedBathSqft.split(" · ").map((p) => p.trim());
	const cells: GlanceCell[] = [];
	for (const [unit, label] of [
		["bd", "beds"],
		["ba", "baths"],
		["sqft", "sqft"],
	] as const) {
		const value = parts
			.find((p) => p.endsWith(` ${unit}`))
			?.slice(0, -unit.length - 1);
		if (value) cells.push({ value, label });
	}
	if (card.yearBuilt !== undefined)
		cells.push({ value: String(card.yearBuilt), label: "built" });
	return cells;
}

/**
 * What a card in a place's own deck opens on (phase823): the card's own name,
 * as on the feed, not the page's. Owner, 2026-12-08: 「city卡点进去community后
 * title应该显示community名字类似community card 同时显示是suwanee city下面的」.
 *
 *     Edinburgh                Suwanee, GA      a neighbourhood in a city's deck
 *
 * A community from a server without its own figures keeps the line's lead
 * and figures under its name. Null for anything else — a home in its
 * neighbourhood's deck carries everything on its card (phase826).
 */
export function deckNamed(
	card: FeedCardV3 | undefined,
	model: PlaceBlockModel,
): PlaceBlockModel["named"] {
	if (card?.kind !== "community") return null;
	return (
		model.named ?? { name: card.name, where: model.lead, cells: model.cells }
	);
}

/**
 * Whether the block over this card writes the card's own name (phase990) —
 * then the film need not, and shows its subtitles there instead. A community
 * is named when the server sends its named figures, and always in a place's
 * own deck (`deckNamed`); a city on the feed always (phase801), but in a
 * place's deck the block is the deck's title, not the city's.
 */
export function blockNamesCard(
	card: FeedCardV3,
	/** The feed is showing a place's own deck or a search's result. */
	inDeck: boolean,
): boolean {
	if (card.kind === "community") return inDeck || !!card.glance?.named;
	if (card.kind === "area") return !inDeck;
	return false;
}

/**
 * A home's figures as one line, for the card that carries them itself
 * (phase826): "6 beds · 5 baths · 5,361 sqft · Built 1997".
 */
export function homeSpecLine(card: ListingCardV3): string {
	return homeSpecCells(card)
		.map((c) =>
			c.label === "built" ? `Built ${c.value}` : `${c.value} ${c.label}`,
		)
		.join(" · ");
}

/**
 * A home's whole address, ZIP and all: "134 Riverview Drive, Suwanee, GA 30024".
 * The ZIP only where the locality ends on a state, so it never stands alone
 * after the street.
 */
export function homeAddressLine(card: ListingCardV3): string {
	const place = [abbreviateAddress(card.address), card.locality]
		.filter(Boolean)
		.join(", ");
	return card.zip && card.locality ? `${place} ${card.zip}` : place;
}

/** Past this many homes a segment each is too thin to read: one bar instead. */
export const DECK_SEGMENTS_MAX = 30;

/**
 * Where a home stands in its neighbourhood's deck, for the row over it
 * (phase834; owner's pick B off `/demos/next-home-v1`): a segment per home —
 * the ones passed, this one, the ones ahead — or, past `DECK_SEGMENTS_MAX`,
 * one bar filled to this home. `at` counts from 1.
 */
export type DeckProgress =
	| { kind: "segments"; marks: ("seen" | "now" | "ahead")[] }
	| { kind: "bar"; share: number };

export function deckProgress(at: number, of: number): DeckProgress {
	if (of > DECK_SEGMENTS_MAX) {
		return { kind: "bar", share: Math.min(Math.max(at / of, 0), 1) };
	}
	return {
		kind: "segments",
		marks: Array.from({ length: of }, (_, i) =>
			i < at - 1 ? "seen" : i === at - 1 ? "now" : "ahead",
		),
	};
}

export function placeBlockModel({
	card,
	geoUnits,
	communities,
	answers,
	settled,
}: PlaceBlockInput): PlaceBlockModel {
	// No card, no claim.
	if (card === undefined) return EMPTY;

	switch (card.kind) {
		case "area": {
			// `City · County` on every card (phase404.10; owner, 2026-11-26:
			// 「左上角一会儿是county 一会儿是city很乱」) — so a city's own line
			// leads with the city too. A city can straddle two counties and the
			// unit says neither: the server names one from the city's own row,
			// and without it the line is the city alone.
			const place = card.unit.glance?.place;
			return {
				...EMPTY,
				activeCardId: card.id,
				kind: "city-tour",
				lead: place?.lead ?? cityState(card.unit.name, card.unit.state) ?? "",
				rest: place?.rest ?? "",
				cells: card.unit.glance?.cells ?? [],
				named: {
					name: card.unit.name,
					// The county is the line's second half; the state follows it.
					where: present(place?.rest, card.unit.state).join(", "),
					cells: card.unit.glance?.cells ?? [],
				},
				explore: card.unit.citySlug
					? { kind: "city", slug: card.unit.citySlug }
					: null,
				mapName: card.unit.name,
				// The unit IS the subject — a city has no tighter point to land on.
				mapUnitId: card.unit.id,
			};
		}

		case "community": {
			// The server's line, or the card's own city and county: a missing
			// level is dropped, not printed as an empty segment.
			const [lead = "", rest = ""] = card.glance
				? [card.glance.place.lead, card.glance.place.rest]
				: present(cityState(card.city, card.state), countySegment(card.county));
			return {
				...EMPTY,
				activeCardId: card.id,
				kind: "community-tour",
				lead,
				rest,
				cells: card.glance?.cells ?? [],
				named: card.glance?.named
					? { name: card.name, where: lead, cells: card.glance.named }
					: null,
				explore: { kind: "community", slug: card.slug },
				mapName: card.name,
				mapUnitId: unitOf(card.geoUnitId, geoUnits)?.id ?? null,
				mapPoint:
					card.lat !== undefined && card.lng !== undefined
						? { lat: card.lat, lng: card.lng, kind: "community" }
						: null,
			};
		}

		case "listing": {
			const unit = unitOf(card.geoUnitId, geoUnits);
			const community = communityOf(card.communityId, communities);
			/**
			 * `City · County`, as on every other card (phase404.10). The line
			 * led with the home's COMMUNITY and opened its page; the community
			 * is on the card now, over the price.
			 *
			 * The card's own community fields first. The pool only carries
			 * communities with a cover photo — five of 16,504 under the phone's
			 * `videosOnly` — so `community` resolves for almost no home.
			 *
			 * `card.locality` ("Peachtree Corners, GA") is deliberately NOT
			 * parsed for a further fallback: splitting a formatted display
			 * string is how a line starts printing places that are not in the
			 * data.
			 */
			const communityName = card.communityName ?? community?.name;
			const county = countySegment(card.communityCounty ?? community?.county);
			return {
				...EMPTY,
				activeCardId: card.id,
				kind: "home-tour",
				lead: cityState(unit?.name, unit?.state) ?? "",
				rest: unit === undefined ? "" : joined(county),
				cells: homeCells(card),
				mapName: communityName ?? unit?.name ?? "this home",
				mapUnitId: unit?.id ?? null,
				mapPoint:
					card.lat !== undefined && card.lng !== undefined
						? { lat: card.lat, lng: card.lng, kind: "home" }
						: null,
			};
		}

		case "tradeoff": {
			// No place, no Map, no fabricated location. Its question and its
			// doors stay on the card.
			if (card.look !== undefined) {
				return {
					...EMPTY,
					activeCardId: card.id,
					kind: "trade-off",
					tune: { title: card.title ?? card.prompt },
				};
			}
			if (card.first === undefined) {
				return {
					...EMPTY,
					activeCardId: card.id,
					kind: "trade-off",
					lead: TRADEOFF_LEAD,
					question: { note: QUESTION_NOTE, toYou: true },
				};
			}
			const { number, steps } = openingProgress(card.id, answers, settled);
			return {
				...EMPTY,
				activeCardId: card.id,
				kind: "trade-off",
				lead: number > 1 && number === steps.length ? LAST_LEAD : FIRST_LEAD,
				question: {
					note: card.part === "move" ? MOVE_NOTE : QUESTION_NOTE,
					toYou: false,
				},
			};
		}
	}
}

/** The whole line for VoiceOver — it is one row and may be shrunk to fit. */
export function placeAccessibilityLabel(model: PlaceBlockModel): string {
	return model.rest === "" ? model.lead : `${model.lead}, ${model.rest}`;
}

/** The Map button's one label. Named after what the map actually shows. */
export function mapAccessibilityLabel(model: PlaceBlockModel): string {
	return `Show ${model.mapName} on the map`;
}

/**
 * How wide each figure's slot is, in points at 17 / 12.5 pt before the
 * screen's scale — or null, for slots of one width (phase1110; owner off
 * `/demos/card-figures-even-v2`: 「词1 c」, then 「做」). The row lays the
 * slots out with equal gaps, the first against the left edge and the last
 * against the right, so the figures span what the name's line spans. A slot
 * is as wide as the widest thing it holds on any card (measured in SF on the
 * live pool, 2026-12-21, plus 2), so the rules between them sit where they
 * sit from card to card (phase831: 「所有卡片都用这个format」).
 *
 *   · A community's four (phase1103/1106): price ("median price") 78,
 *     year built 57, HOA fee ("$990/mo") 75, schools ("Top-rated") 81. A
 *     slot's width goes with what it holds, not where it stands — the
 *     schools moved to the end (「school放到最后一列」).
 *   · A city's three: price 78, schools or graduation ("graduate in 4
 *     years") 115, the drive ("drive to the airport") 112.
 *   · A home's three on its film: list price ("$1,100,000") 98, "beds ·
 *     baths" 75, sqft 61.
 *   · A home's four as its photos: beds 31, baths 35, sqft 50, built 45.
 *
 * Two figures, or any other row: slots of one width — two halves put the
 * rule in the middle. A longer figure than its slot shrinks, as before.
 */
export function figureSlotWidths(
	cells: readonly GlanceCell[],
): number[] | null {
	if (cells.length < 3) return null;
	// A list price prints in full ("$1,100,000"), which `dollarsOf` does not read.
	if (cells.length === 3 && cells[0]?.label === "list price")
		return [98, 75, 61];
	if (dollarsOf(cells[0]?.value ?? "") !== null) {
		if (cells.length === 4)
			return cells.map((cell, i) =>
				i === 0
					? 78
					: cell.topic === "schools"
						? 81
						: cell.value.startsWith("$")
							? 75
							: 57,
			);
		return cells.length === 3 ? [78, 115, 112] : null;
	}
	const home = cells.map((cell) => HOME_SLOTS[cell.label]);
	return home.every((w) => w !== undefined) ? (home as number[]) : null;
}

/** A home's figures as its photos (`homeSpecCells`), by their words. */
const HOME_SLOTS: Readonly<Record<string, number>> = {
	beds: 31,
	baths: 35,
	sqft: 50,
	built: 45,
};

/** Where a figure sits in its slot: the outer two against the edges. */
export function figureSlotAlign(
	index: number,
	count: number,
): "start" | "center" | "end" {
	if (index === 0) return "start";
	return index === count - 1 ? "end" : "center";
}

/** A figure and what it is a figure of, read as one phrase. */
export function cellAccessibilityLabel(cell: GlanceCell): string {
	return `${cell.value}, ${cell.label}`;
}
