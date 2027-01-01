/**
 * The trade-off question bank.
 *
 * ── What a trade-off question has to be (owner, 2026-08-29) ─────────────────
 *
 * 「some questions here do not make any sense, for example, i would like both
 * bigger yard and shorter commute, why not?」 — that is the whole test. If a
 * buyer can want BOTH, their swipe is arbitrary and the preference we record is
 * noise. Six rules came out of that, and every question below passes all six:
 *
 *   1. MUTUALLY EXCLUSIVE. Two ends of one axis (a house has exactly one year
 *      built), or measured: fewer than ~25% of the pool satisfies both.
 *   2. BOTH SIDES GOOD. Never "renovated vs run-down" — the buyer is choosing
 *      between two lives worth having, not spotting the flaw.
 *   3. IT MUST MOVE THE FEED. If both answers rank the same homes, the question
 *      is decoration.
 *   4. CONCRETE OVER ABSTRACT. "Another bedroom" beats "more space".
 *   5. VISIBLE. A question a photograph can settle beats one only prose can.
 *   6. ABOUT THE HOUSE, NOT THE PEOPLE. US fair-housing: describe the property,
 *      never who lives in it.
 *
 * Rule 6 is why there is no "top-rated schools vs more house". It is a real
 * buyer conflict and one of the strongest, but school quality is a close proxy
 * for race in the US and ranking a feed on it carries real steering risk. The
 * legitimate substitutes are a buyer-initiated SEARCH, or a question about the
 * house ("walk to school / drive to school" is a commute property).
 *
 * ── Data ────────────────────────────────────────────────────────────────────
 *
 * Owner: 「if data is ready then use them, if not, just the questions
 * themselves are fine」. So a side declares `match` only when the pool can
 * actually decide it today; the rest carry copy alone and render as an unlit
 * door with its label. Nothing is faked, and a question gets its numbers the
 * day its field lands — no code change here.
 *
 * `axis` is what stops the deck asking the same thing twice: two questions that
 * share an axis are never both asked in one session (`generate-feed.ts`).
 *
 * ── `rooms`: what the door shows when it has no dim (2026-09-12) ────────────
 *
 * Owner: 「If no real rooms, can we show some pictures instead the empty
 * card?」 Only six of the eleven dims map to a room, so 26 of these 32 questions
 * drew two unlit fields. Most of their labels NAME a room, though — "A home
 * office", "Finished basement", "A formal dining room" — so a side may now
 * declare the room types that depict it and the server publishes the pool's
 * best photo per room (`pickRoomPhotos`).
 *
 * The bar is unchanged and is why this is a hand-written list rather than a
 * default: the photograph must DEPICT THE CHOICE. A side whose labels no
 * photograph can settle gets no room and keeps the unlit field —
 *
 *   · "Nothing to mow", "No pool to look after" — no frame depicts an absence.
 *   · "Upstairs by the bedrooms" / "On the main floor" — a laundry photo does
 *     not say which floor it is on.
 *   · "One level" / "Two stories", "Open" / "Rooms with doors", "Fenced" /
 *     "Open views" — the tagger emits a room type, not a storey count, a wall
 *     count or a fence. Both doors would draw the same room and settle nothing.
 *   · "Just listed", "Lower monthly", "Move in this month" — time and money are
 *     not photographable at all.
 *
 * A side that carries BOTH `rooms` and a `match` only draws homes that satisfy
 * the match, so "Newer build" shows the kitchen of a 2015 home and never of a
 * 1974 one. That pairing is what lights the era, size and price questions,
 * whose labels name no room of their own.
 */
import { PRICE_BANDS } from "@percho/shared/finder";

/** A list question's answers, at most (owner, 2026-12-07: 「不要超过4个」). */
export const OPTIONS_MAX = 4;

/**
 * The budget's rows: Search's price bands, the two over a million as one —
 * four rows, and the places up there are few (11 of 59 on 2026-12-07).
 */
const BUDGET_BANDS = [
	...PRICE_BANDS.slice(0, OPTIONS_MAX - 1).map((b) => ({
		id: b.value as string,
		label: b.label as string,
		from: b.from as number,
		to: b.to as number,
	})),
	{
		id: "over1m",
		label: "Over $1M",
		from: 1_000_000,
		to: Number.POSITIVE_INFINITY,
	},
];
import type { QuestionOptionV3, TradeoffCardV3 } from "./card-types";
import { QUESTION_FRAMES } from "./question-frames";

/** A list question has no doors; nothing draws these. */
const NO_DOOR = { label: "", support: "" } as const;

/**
 * "Where do you need to be near?" — the row that is always there (phase767).
 * The other rows are the parts of the metro with filmed places, filled in
 * when the card is dealt (`regions.ts`, `generate-feed.ts`).
 *
 * No film is intown yet, so "near intown" is a reach, not a region: 25 miles
 * by straight line from Midtown, which takes in about a third of the filmed
 * places (2026-12-07: 21 of 59). Drive times would say it better and are not
 * on file.
 *
 * Four job centres stood here for a day — Midtown / Downtown, Perimeter,
 * Alpharetta, Duluth / Gwinnett. The owner found a city too fine a choice to
 * open on (「哪个城市太具体了。你可以说大的范围」), and two of them were cities.
 */
const NEAR_PLACES: readonly QuestionOptionV3[] = [
	{
		id: "intown",
		label: "Intown Atlanta",
		support: "Downtown · Midtown",
		where: { field: "near", lat: 33.781, lng: -84.386, miles: 25 },
	},
];

/**
 * The bank, grouped by theme. Order inside a theme is the order the engine
 * prefers when nothing else separates two questions.
 */
export const TRADEOFFS: readonly TradeoffCardV3[] = [
	// ── 1. Era and condition ────────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-era",
		theme: "era",
		axis: "year",
		prompt: "Newer, or with a past?",
		left: {
			label: "Newer build",
			support: "Nothing to fix yet",
			icon: "check",
			match: { field: "yearBuilt", op: "gte", value: 2005 },
			rooms: ["kitchen", "living"],
		},
		right: {
			label: "Older character",
			support: "Built when they used real trim",
			icon: "shop",
			match: { field: "yearBuilt", op: "lte", value: 2000 },
			rooms: ["living", "kitchen"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-turnkey-vs-work",
		theme: "era",
		axis: "condition",
		prompt: "Move in, or make it yours?",
		left: {
			label: "Turnkey",
			support: "Someone already did the work",
			icon: "check",
			dim: "move_in",
		},
		right: {
			label: "Priced for the work",
			support: "The discount is the budget",
			icon: "expand",
		},
	},
	{
		kind: "tradeoff",
		id: "to-kitchen-vs-systems",
		theme: "era",
		axis: "condition",
		prompt: "Where did the money go?",
		left: {
			label: "New kitchen",
			support: "You see it every day",
			icon: "cup",
			dim: "entertaining",
		},
		right: {
			label: "New roof and HVAC",
			support: "You never think about it",
			icon: "shieldCheck",
		},
	},
	{
		kind: "tradeoff",
		id: "to-neverlived-vs-proven",
		theme: "era",
		axis: "history",
		prompt: "First owner, or a known quantity?",
		left: {
			label: "Never lived in",
			support: "Everything under warranty",
			icon: "sparkle",
		},
		right: {
			label: "Settled and proven",
			support: "Its problems already surfaced",
			icon: "handshake",
		},
	},

	// ── 2. How the space is cut ─────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-beds-vs-rooms",
		theme: "layout",
		axis: "beds",
		prompt: "More rooms, or bigger ones?",
		left: {
			label: "Another bedroom",
			support: "One more door that closes",
			icon: "family",
			match: { field: "beds", op: "gte", value: 4 },
			rooms: ["bedroom"],
		},
		right: {
			label: "Bigger rooms",
			support: "The same space, fewer walls",
			icon: "expand",
			match: { field: "sqftPerBed", op: "aboveMedian" },
			rooms: ["living"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-spread-vs-upkeep",
		theme: "layout",
		axis: "sqft",
		prompt: "How much house do you want?",
		left: {
			label: "Room to spread out",
			support: "Space to grow into",
			icon: "expand",
			match: { field: "sqft", op: "aboveMedian" },
			dim: "space",
		},
		right: {
			label: "Less to keep up",
			support: "An hour to clean, not three",
			icon: "check",
			match: { field: "sqft", op: "belowMedian" },
			rooms: ["living"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-one-level-vs-two",
		theme: "layout",
		axis: "stories",
		prompt: "Stairs, or no stairs?",
		left: {
			label: "One level",
			support: "Everything on the same floor",
			icon: "walk",
		},
		right: {
			label: "Two stories",
			support: "Sleeping apart from living",
			icon: "expand",
		},
	},
	{
		kind: "tradeoff",
		id: "to-primary-placement",
		theme: "layout",
		axis: "primary",
		prompt: "Where should the primary bedroom be?",
		left: {
			label: "Primary on the main",
			support: "No stairs at the end of the day",
			icon: "moon",
		},
		right: {
			label: "All bedrooms together",
			support: "Everyone on one floor",
			icon: "family",
		},
	},
	{
		kind: "tradeoff",
		id: "to-open-vs-doors",
		theme: "layout",
		axis: "openness",
		prompt: "Open, or rooms with doors?",
		left: {
			label: "One big open space",
			support: "Everyone in the same room",
			icon: "expand",
		},
		right: {
			label: "Rooms with doors",
			support: "A call nobody else hears",
			icon: "moon",
		},
	},

	// ── 3. The spare room ───────────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-office-vs-guest",
		theme: "spare-room",
		axis: "spare-room",
		prompt: "What is the spare room for?",
		left: {
			label: "A home office",
			support: "A door you can shut at nine",
			icon: "check",
			rooms: ["office"],
		},
		right: {
			label: "A guest room",
			support: "Somewhere for people to stay",
			icon: "family",
			rooms: ["bedroom"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-basement-vs-main",
		theme: "spare-room",
		axis: "basement",
		prompt: "Down, or out?",
		left: {
			label: "Finished basement",
			support: "A whole floor nobody sees",
			icon: "expand",
			rooms: ["basement"],
		},
		right: {
			label: "Bigger main floor",
			support: "All of it on one level",
			icon: "walk",
			rooms: ["living"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-garage-vs-living",
		theme: "spare-room",
		axis: "garage",
		prompt: "Cars, or rooms?",
		left: {
			label: "A real garage",
			support: "Cars, tools, everything else",
			icon: "car",
			rooms: ["garage"],
		},
		right: {
			label: "That space as living area",
			support: "Square footage you live in",
			icon: "expand",
			rooms: ["living"],
		},
	},

	// ── 4. Land ─────────────────────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-yard-vs-upkeep",
		theme: "land",
		axis: "lot",
		prompt: "A yard, or your Saturdays?",
		left: {
			label: "A yard of your own",
			support: "Room to be outside",
			icon: "yard",
			dim: "outdoors",
		},
		right: {
			label: "Nothing to mow",
			support: "Someone else handles it",
			icon: "check",
		},
	},
	{
		kind: "tradeoff",
		id: "to-flat-vs-wooded",
		theme: "land",
		axis: "terrain",
		prompt: "Use the yard, or look at it?",
		left: {
			label: "Flat and usable",
			support: "You can actually play on it",
			icon: "yard",
			rooms: ["backyard"],
		},
		right: {
			label: "Wooded and private",
			support: "Trees instead of neighbors",
			icon: "tree",
			dim: "trails",
		},
	},
	{
		kind: "tradeoff",
		id: "to-pool",
		theme: "land",
		axis: "pool",
		prompt: "A pool, or one less thing?",
		left: {
			label: "A pool",
			support: "Every summer, right there",
			icon: "cup",
			rooms: ["pool"],
		},
		right: {
			label: "No pool to look after",
			support: "No cover, no chemicals, no bill",
			icon: "check",
		},
	},
	{
		kind: "tradeoff",
		id: "to-fenced-vs-open",
		theme: "land",
		axis: "enclosure",
		prompt: "Fenced in, or open out?",
		left: {
			label: "Fenced and enclosed",
			support: "Nothing gets out",
			icon: "shieldCheck",
		},
		right: {
			label: "Open and long views",
			support: "Nothing in the way",
			icon: "tree",
		},
	},

	// ── 5. Location: the density axis ───────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-quiet-vs-walkable",
		// Folded into the Saturday question (`to-saturday`, phase968); kept so its answers still read.
		retired: true,
		theme: "location",
		axis: "density",
		places: true,
		prompt: "What’s outside the door?",
		left: {
			label: "A quiet street",
			support: "Nobody drives past",
			icon: "moon",
			dim: "quiet",
			place: { field: "tag", tag: "quiet" },
			frames: QUESTION_FRAMES.quietStreet,
		},
		right: {
			label: "Coffee and dinner on foot",
			support: "Leave the car at home",
			icon: "walk",
			dim: "walkable",
			place: { field: "tag", tag: "walkable" },
		},
	},
	{
		kind: "tradeoff",
		id: "to-closer-vs-more",
		// Folded into the drive question (`to-drive`, phase968); kept so its answers still read.
		retired: true,
		theme: "location",
		axis: "commute",
		places: true,
		asks: "room-or-reach",
		prompt: "Closer in, or more house?",
		left: {
			label: "Closer in",
			support: "Twenty minutes back every day",
			icon: "car",
			place: { field: "cityDrive", op: "lte", value: 55 },
		},
		right: {
			label: "More house for it",
			support: "The same money goes further out",
			icon: "expand",
			place: { field: "cityDrive", op: "gte", value: 65 },
		},
	},
	{
		kind: "tradeoff",
		id: "to-trees-vs-new-streets",
		theme: "location",
		axis: "neighborhood-age",
		places: true,
		prompt: "Established or brand new?",
		look: "duo",
		title: "Established or\nbrand new?",
		hint: "We’ll show matching neighborhoods first.",
		topic: "Neighborhood age",
		left: {
			label: "Established",
			support: "Tall trees, built before 2005",
			icon: "tree",
			dim: "trails",
			// By the homes sold there (phase741): until then only a place whose
			// price line read "new homes from" was new, four of fifty-nine.
			place: { field: "built", op: "lte", value: 2005 },
			figure: "lotAcres",
			frames: QUESTION_FRAMES.matureTrees,
		},
		right: {
			label: "Brand new",
			support: "Built in the last ten years",
			icon: "sparkle",
			dim: "move_in",
			place: { field: "built", op: "gte", value: 2015 },
			figure: "lotAcres",
			frames: QUESTION_FRAMES.newStreets,
		},
	},
	{
		kind: "tradeoff",
		id: "to-culdesac-vs-sidewalks",
		theme: "location",
		axis: "street",
		prompt: "A dead end, or a way through?",
		left: {
			label: "A cul-de-sac",
			support: "The street is yours",
			icon: "moon",
			dim: "quiet",
		},
		right: {
			label: "Sidewalks and a way through",
			support: "You can walk somewhere",
			icon: "path",
			dim: "walkable",
		},
	},
	{
		kind: "tradeoff",
		id: "to-transit-vs-quiet",
		theme: "location",
		axis: "transit",
		prompt: "Near the train, or away from it?",
		left: {
			label: "Near the train",
			support: "Leave the car at home",
			icon: "walk",
		},
		right: {
			label: "Away from the noise",
			support: "You never hear it",
			icon: "moon",
			dim: "quiet",
		},
	},

	// ── 6. Money ────────────────────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-space-vs-price",
		theme: "money",
		axis: "price-per-sqft",
		prompt: "More space, or less to pay?",
		left: {
			label: "More space",
			support: "Every extra foot costs",
			icon: "expand",
			match: { field: "sqft", op: "aboveMedian" },
			rooms: ["living"],
		},
		right: {
			label: "Less to pay",
			support: "Keep the difference",
			icon: "check",
			match: { field: "price", op: "belowMedian" },
			rooms: ["living", "kitchen"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-topofbudget-vs-room",
		theme: "money",
		axis: "budget",
		prompt: "Spend it all, or keep some back?",
		left: {
			label: "Top of your budget",
			support: "The best house you can buy",
			icon: "sparkle",
			match: { field: "price", op: "aboveMedian" },
			rooms: ["kitchen", "living"],
		},
		right: {
			label: "Room left to make it yours",
			support: "Money for what comes after",
			icon: "expand",
			match: { field: "price", op: "belowMedian" },
			rooms: ["kitchen", "living"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-hoa",
		theme: "money",
		axis: "hoa",
		prompt: "Shared amenities, or no dues?",
		left: {
			label: "HOA with a pool and tennis",
			support: "Maintained, for a monthly fee",
			icon: "family",
		},
		right: {
			label: "No HOA, no rules, no dues",
			support: "Your house, your call",
			icon: "check",
		},
	},
	{
		kind: "tradeoff",
		id: "to-price-vs-monthly",
		theme: "money",
		axis: "carrying-cost",
		prompt: "Lower price, or lower monthly?",
		left: {
			label: "Lower price",
			support: "Less to borrow up front",
			icon: "check",
		},
		right: {
			label: "Lower monthly",
			support: "Taxes and dues matter more",
			icon: "handshake",
		},
	},

	// ── 7. Daily life ───────────────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-kitchen-vs-gathering",
		theme: "daily",
		axis: "main-floor-split",
		prompt: "Cook in it, or gather in it?",
		left: {
			label: "A kitchen you cook in",
			support: "Counter, light, room to work",
			icon: "cup",
			dim: "entertaining",
		},
		right: {
			label: "A room everyone gathers in",
			support: "Where people actually end up",
			icon: "family",
			rooms: ["living"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-laundry",
		theme: "daily",
		axis: "laundry",
		prompt: "Where should the laundry be?",
		left: {
			label: "Upstairs by the bedrooms",
			support: "Where the clothes already are",
			icon: "check",
		},
		right: {
			label: "On the main floor",
			support: "No baskets on the stairs",
			icon: "walk",
		},
	},
	{
		kind: "tradeoff",
		id: "to-dining",
		theme: "daily",
		axis: "dining",
		prompt: "A dining room, or one big table?",
		left: {
			label: "A formal dining room",
			support: "For the nights that deserve it",
			icon: "cup",
			rooms: ["dining"],
		},
		right: {
			label: "One big table in the open",
			support: "Used every single day",
			icon: "family",
			rooms: ["living"],
		},
	},
	{
		kind: "tradeoff",
		id: "to-storage-vs-walls",
		theme: "daily",
		axis: "storage",
		prompt: "Cupboards, or clear walls?",
		left: {
			label: "Storage everywhere",
			support: "Somewhere to put all of it",
			icon: "expand",
			rooms: ["closet"],
		},
		right: {
			label: "Clean open walls",
			support: "Light and nothing on it",
			icon: "sparkle",
			rooms: ["living"],
		},
	},

	// ── 8. Timing and risk ──────────────────────────────────────────────────
	{
		kind: "tradeoff",
		id: "to-now-vs-wait",
		theme: "timing",
		axis: "timing",
		prompt: "Move now, or hold out?",
		left: {
			label: "Move in this month",
			support: "Done looking",
			icon: "check",
		},
		right: {
			label: "Wait for the right one",
			support: "It is worth another season",
			icon: "moon",
		},
	},
	{
		kind: "tradeoff",
		id: "to-dom",
		theme: "timing",
		axis: "days-on-market",
		prompt: "Room to negotiate, or first look?",
		left: {
			label: "On the market a while",
			support: "The price has room in it",
			icon: "handshake",
		},
		right: {
			label: "Just listed",
			support: "Before anyone else sees it",
			icon: "sparkle",
		},
	},
	{
		kind: "tradeoff",
		id: "to-known-vs-unseen",
		theme: "timing",
		axis: "history",
		prompt: "A known quantity, or something new?",
		left: {
			label: "A known quantity",
			support: "Sold before, inspected before",
			icon: "shieldCheck",
		},
		right: {
			label: "Something nobody has seen",
			support: "You are the first through it",
			icon: "sparkle",
		},
	},
	// ── Place questions (phase427) ──────────────────────────────────────────
	//
	// About the neighbourhood rather than the house, so the build without homes
	// can ask them: each side is decided by a figure or a tag the place's own
	// card carries (`place`). The four below are new; three above also carry
	// `place` matchers. The owner saw all seven on `/demos/question-cards-v1`.
	{
		kind: "tradeoff",
		id: "to-budget",
		theme: "money",
		axis: "budget",
		places: true,
		// The price bands (`q-budget`) replaced it in phase759; an answer
		// already given still places the price.
		retired: true,
		prompt: "Where does your budget sit?",
		// The two figures are the quarter points of what is left to show,
		// filled in when the card is dealt (`generate-feed.ts`).
		left: {
			label: "A lower budget",
			support: "The lower half of what is here",
			icon: "check",
			place: { field: "priceNear" },
		},
		right: {
			label: "A higher budget",
			support: "The upper half of what is here",
			icon: "expand",
			place: { field: "priceNear" },
		},
	},
	{
		kind: "tradeoff",
		id: "to-highway",
		// Folded into the drive question (`to-drive`, phase968); kept so its answers still read.
		retired: true,
		theme: "location",
		axis: "highway",
		places: true,
		asks: "room-or-reach",
		prompt: "On the highway, or tucked away?",
		left: {
			label: "Minutes from the highway",
			support: "On the road in five",
			icon: "car",
			place: { field: "minutes", op: "lte", value: 8 },
			figure: "homeSqft",
			frames: QUESTION_FRAMES.nearHighway,
		},
		right: {
			label: "Tucked further back",
			support: "Past the last traffic light",
			icon: "tree",
			place: { field: "minutes", op: "gte", value: 13 },
			figure: "homeSqft",
		},
	},
	{
		kind: "tradeoff",
		id: "to-club",
		// Folded into the Saturday question (`to-saturday`, phase968); kept so its answers still read.
		retired: true,
		theme: "money",
		axis: "club",
		places: true,
		prompt: "A club, or no club?",
		left: {
			label: "Golf, pool and tennis",
			support: "The course is the back yard",
			icon: "sparkle",
			place: { field: "tag", tag: "club" },
			frames: QUESTION_FRAMES.club,
		},
		right: {
			label: "No club, lower dues",
			support: "Pay for the house, not the fairway",
			icon: "check",
			place: { field: "notTag", tag: "club" },
		},
	},
	{
		kind: "tradeoff",
		id: "to-outside-the-gate",
		// Folded into the Saturday question (`to-saturday`, phase968); kept so its answers still read.
		retired: true,
		theme: "daily",
		axis: "outside",
		places: true,
		prompt: "What's outside the gate?",
		left: {
			label: "Trails and water",
			support: "A lake loop before work",
			icon: "path",
			place: { field: "tag", tag: "trails" },
			frames: QUESTION_FRAMES.trailsAndWater,
		},
		right: {
			label: "Restaurants nearby",
			support: "Dinner five minutes away",
			icon: "cup",
			place: { field: "tag", tag: "dining" },
			frames: QUESTION_FRAMES.restaurants,
		},
	},
	// ── What the homes sold there are (phase741) ────────────────────────────
	//
	// Decided by a place's highway and by `homeFacts`, the count of two years
	// of FMLS closed sales under its name. The owner saw the three on
	// `/demos/community-filter-v3` (2026-12-07: 「可以」).
	{
		kind: "tradeoff",
		id: "to-side",
		// Where to live is read from Search and likes (phase786); not asked since phase968.
		retired: true,
		theme: "location",
		axis: "side-of-town",
		places: true,
		// A trade-off since phase759: it names highways, and the opening asks
		// only what someone new to Atlanta can answer (`q-near`).
		prompt: "Which side of town?",
		// The two highways with the most places on them, and the cities along
		// each, are filled in when the card is dealt (`generate-feed.ts`).
		left: {
			label: "Up one highway",
			support: "The cities along it",
			icon: "car",
			place: { field: "corridor" },
		},
		right: {
			label: "Up the other",
			support: "The cities along it",
			icon: "car",
			place: { field: "corridor" },
		},
	},
	{
		kind: "tradeoff",
		id: "to-home-kind",
		theme: "layout",
		axis: "home-kind",
		places: true,
		turn: 1,
		condition: true,
		prompt: "A house or a townhome?",
		look: "duo",
		title: "A house or\na townhome?",
		hint: "We’ll show matching neighborhoods first.",
		topic: "Home type",
		left: {
			label: "House",
			support: "A detached home",
			icon: "yard",
			// Houses among others too (phase1635): the answer puts every place
			// that misses it last, and a place with both has the house.
			place: { field: "homeKind", kind: "house" },
			frames: QUESTION_FRAMES.house,
		},
		right: {
			label: "Townhome",
			support: "Shared walls",
			icon: "check",
			place: { field: "homeKind", kind: "townhome" },
			frames: QUESTION_FRAMES.townhome,
		},
	},
	{
		kind: "tradeoff",
		id: "to-gate",
		theme: "money",
		axis: "gate",
		places: true,
		prompt: "Gated access or lower HOA fees?",
		look: "duo",
		title: "Gated access or\nlower HOA fees?",
		hint: "We’ll show matching neighborhoods first.",
		topic: "HOA fees",
		left: {
			label: "Gated entry",
			support: "The dues pay for the gate",
			icon: "shieldCheck",
			place: { field: "amenity", amenity: "gated" },
			figure: "dues",
			frames: QUESTION_FRAMES.gated,
		},
		right: {
			label: "Lower fees",
			support: "Less to pay each month",
			icon: "check",
			place: { field: "dues", op: "lte", value: 100 },
			figure: "dues",
			frames: QUESTION_FRAMES.lowerFees,
		},
	},
	// ── The opening questions (phase759; reworded phase763) ─────────────────
	//
	// Owner, 2026-12-07: 「开场的问题要generic一些 tradeoff可以specific」, 「你需要
	// 问fundamental的问题 我们的app是帮助人们 live before you move」, 「先问下用户的
	// 目的 和 买房的阶段」; then, on the first set, 「我们不要assume他们都是买房子
	// 的人」 — so the first question asks what someone is here for, and only a
	// buyer is asked how far along, the budget and the kind of home. The set
	// below is `/demos/question-card-v2` as he answered it (「好」, a fourth
	// answer to the first, 「不要超过4个」).
	//
	// No "I'm an agent" ANSWER since phase821 (owner, 2026-12-08: 「第一个问题也
	// 问这个 重复了」, when sign-in asked agent or buyer): an "agent" answer
	// given before still reads (`whyOf`). Since phase1514 nothing asks agent
	// or buyer before this card, and its fourth row is the agent's way in
	// (`link`; owner 2026-12-29, `/demos/content-first-v1`) — a row that goes
	// somewhere, not an answer. One line and no line under it (owner,
	// 2026-12-29: 「What brings you here 放在同一行不行吗」, and of "So we show
	// you the right places." 「对 agent 来讲这。不适用」).
	//
	// Two since phase786 (owner, 2026-12-07: 「你住在亚特兰大吗 想住在哪一带附近
	// 这些没必要， 如果没有明显的用户的benefit，多余的动作只会增加用户的流失 用户
	// 很多的动作已经说明需求了，比如filter的筛选，search的小区和城市」, then
	// 「可以」 to dropping how far along too). Why, after the third film
	// (`part: "move"`, phase1514); then, one film later, a buyer's budget
	// (`part: "live"`) —
	// not asked of someone who chose a Price in Search. Where they want to be
	// is read from what they do (`search-signals.ts`, likes). Whether they live
	// in Atlanta, near where, which part and how far along are retired: kept
	// so an answer given to them still reads on the You tab. Phase773 had five,
	// phase759 eight. Schools, the kind of home, what is outside the door and
	// new or grown in are trade-offs, dealt between films. What each does is
	// `opening.ts`.
	//
	// They ask about the move and the place wanted, never about who is moving
	// (children, age, origin): a feed ordered by that would be steering.
	{
		kind: "tradeoff",
		id: "q-why",
		theme: "location",
		axis: "why",
		places: true,
		first: 1,
		part: "move",
		prompt: "What brings you here?",
		// The owner's look (phase979, `/demos/question-cards-v7`: 「可以」); the
		// supports and replies are mine, not his design's.
		look: "list",
		title: "What brings you here?",
		topic: "Why you’re here",
		link: {
			to: "agent",
			label: "I’m a real estate agent",
			support: "Branded community video tours for your clients",
			glyph: "briefcase",
		},
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{
				id: "buying",
				label: "Buying a home",
				support: "Neighborhoods in your budget",
				glyph: "house",
				open: true,
			},
			{
				id: "renting",
				label: "Renting",
				support: "Neighborhoods to live in",
				glyph: "key",
				open: true,
			},
			{
				id: "exploring",
				label: "Just exploring",
				support: "A look around",
				glyph: "compass",
				open: true,
			},
		],
	},
	{
		kind: "tradeoff",
		id: "q-live",
		theme: "location",
		axis: "live",
		places: true,
		retired: true,
		prompt: "Do you live in Atlanta?",
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{ id: "yes", label: "Yes, I live here" },
			{ id: "new", label: "No, I’d be new" },
		],
	},
	{
		kind: "tradeoff",
		id: "q-near",
		theme: "location",
		axis: "near",
		places: true,
		retired: true,
		prompt: "Where do you need to be near?",
		left: NO_DOOR,
		right: NO_DOOR,
		options: NEAR_PLACES,
	},
	{
		kind: "tradeoff",
		id: "q-area",
		theme: "location",
		axis: "near",
		places: true,
		retired: true,
		prompt: "Which part of Atlanta?",
		left: NO_DOOR,
		right: NO_DOOR,
		// The parts of the metro with filmed places (`regions.ts`), filled in
		// when the card is dealt (`generate-feed.ts`). Cities for a day; the
		// owner found a city too fine a choice to open on (phase765).
		options: [],
	},
	{
		kind: "tradeoff",
		id: "q-stage",
		theme: "location",
		axis: "stage",
		places: true,
		retired: true,
		prompt: "How far along are you?",
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{ id: "starting", label: "Just starting" },
			{ id: "choosing", label: "Choosing an area" },
			{ id: "homes", label: "Looking at homes" },
			{ id: "ready", label: "Ready to buy" },
		],
	},
	{
		kind: "tradeoff",
		id: "q-budget",
		theme: "money",
		axis: "budget",
		places: true,
		first: 2,
		part: "live",
		prompt: "What’s your budget?",
		look: "list",
		title: "What’s your\nbudget?",
		hint: "Places in your range come first.",
		topic: "Budget",
		left: NO_DOOR,
		right: NO_DOOR,
		options: BUDGET_BANDS.map((b) => ({
			id: b.id,
			label: b.label,
			where: { field: "priceBand" as const, from: b.from, to: b.to },
		})),
	},
	// An agent's one question from phase1081, asked of nobody since phase1517:
	// the feed is one for everyone (`opening.ts`). Kept so an answer given to it
	// still reads (`apps/web/lib/usage/person-story.ts`); it no longer orders
	// the feed, for no page shows it any more to change it.
	{
		kind: "tradeoff",
		id: "q-agent-area",
		theme: "location",
		axis: "agent-area",
		places: true,
		retired: true,
		prompt: "Where do most of your clients buy?",
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{
				id: "north",
				label: "North Atlanta",
				support: "GA‑400 · Alpharetta, Johns Creek, Cumming",
				where: { field: "region", value: "north" },
			},
			{
				id: "northeast",
				label: "Northeast Atlanta",
				support: "I‑85 · Duluth, Suwanee, Buford",
				where: { field: "region", value: "northeast" },
			},
			{
				id: "northwest",
				label: "Northwest Atlanta",
				support: "I‑75 · Marietta, Kennesaw, Woodstock",
				where: { field: "region", value: "northwest" },
			},
			{
				id: "intown",
				label: "Intown Atlanta",
				support: "Atlanta and Decatur",
				where: { field: "region", value: "intown" },
			},
		],
	},
	{
		kind: "tradeoff",
		id: "q-schools",
		// Asked in three steps since phase968 (`to-schools`); kept so its answers still read.
		retired: true,
		theme: "location",
		axis: "schools",
		places: true,
		prompt: "Do schools decide it?",
		left: {
			label: "Yes, top-rated schools",
			support: "Excellent or better",
			icon: "check",
			// `SCHOOL_GRADES`: Top-rated (A+) is 0, Excellent (A) is 1.
			place: { field: "grade", op: "lte", value: 1 },
		},
		right: {
			label: "Not for us",
			support: "Any school is fine",
			icon: "walk",
			place: { field: "grade", op: "gte", value: 2 },
			open: true,
		},
	},
	// ── The owner's question cards (phase968, `Percho-V4.html`) ─────────────
	//
	// Three that fold seven of the two-door questions into one card each, as
	// `/demos/question-cards-v3` proposed (owner, 2026-12-12: 「内容可以」), in
	// the look he then drew. Each answer states a condition the score already
	// reads; an answer marked `open` narrows nothing.
	{
		kind: "tradeoff",
		id: "to-saturday",
		theme: "daily",
		axis: "saturday",
		places: true,
		prompt: "What’s your ideal Saturday?",
		look: "grid",
		title: "What’s your ideal\nSaturday?",
		hint: "We’ll show matching neighborhoods first.",
		topic: "Weekends",
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{
				id: "trails",
				label: "Trails and parks",
				support: "A walk close to home",
				place: { field: "tag", tag: "trails" },
				frame: QUESTION_FRAMES.trailsAndWater[0],
				focusY: 0.41,
			},
			{
				id: "dining",
				label: "Dinner nearby",
				support: "Patios and cafés",
				// What "Coffee and dinner on foot" asked: eleven places, where
				// the restaurant tag alone has four.
				place: { field: "tag", tag: "walkable" },
				frame: QUESTION_FRAMES.restaurants[0],
				focusY: 0.48,
			},
			{
				id: "club",
				label: "At the club",
				support: "Golf or a country club",
				place: { field: "tag", tag: "club" },
				frame: QUESTION_FRAMES.club[0],
				focusY: 0.7,
			},
			{
				id: "yard",
				label: "A quiet yard",
				support: "On a calm street",
				place: { field: "tag", tag: "quiet" },
				frame: QUESTION_FRAMES.quietStreet[0],
				focusY: 0.55,
			},
		],
	},
	{
		kind: "tradeoff",
		id: "to-drive",
		theme: "location",
		axis: "drive",
		places: true,
		prompt: "A shorter drive or more space?",
		look: "list",
		title: "A shorter drive or\nmore space?",
		hint: "We’ll show matching neighborhoods first.",
		topic: "Commute",
		scene: "commute",
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{
				id: "highway",
				label: "Closer to the highway",
				support: "8 minutes or less",
				glyph: "highway",
				place: { field: "minutes", op: "lte", value: 8 },
				against: { field: "minutes", op: "gte", value: 13 },
				figure: "homeSqft",
			},
			{
				id: "space",
				label: "A bigger home",
				support: "3,000 sq ft or more",
				glyph: "house",
				// By the homes sold there (phase1635). Until then by the drive, 13
				// minutes or more: 57 of those 197 places had homes smaller than
				// the middle one.
				place: { field: "homeSqft", op: "gte", value: 3000 },
				against: { field: "minutes", op: "lte", value: 8 },
				figure: "minutes",
			},
			{
				id: "remote",
				label: "I work from home",
				support: "Drive time doesn’t matter",
				glyph: "laptop",
				open: true,
			},
		],
	},
	{
		kind: "tradeoff",
		id: "to-schools",
		theme: "location",
		axis: "schools-weight",
		places: true,
		turn: 2,
		prompt: "How much do schools matter?",
		look: "list",
		title: "How much do\nschools matter?",
		hint: "Your pick changes how we rank places.",
		topic: "Schools",
		scene: "school",
		left: NO_DOOR,
		right: NO_DOOR,
		options: [
			{
				id: "top",
				label: "A top priority",
				support: "Put excellent schools first",
				glyph: "school",
				// `SCHOOL_GRADES`: Top-rated (A+) is 0, Excellent (A) is 1. For
				// Excellent or better, and half against the rest, as "Yes,
				// top-rated schools" was.
				place: { field: "grade", op: "lte", value: 1 },
				against: { field: "grade", op: "gte", value: 2 },
			},
			{
				id: "some",
				label: "One factor of many",
				support: "Give school ratings some weight",
				glyph: "book",
				// Great (A−) or better, and against nothing: a lift, never a push down.
				place: { field: "grade", op: "lte", value: 2 },
			},
			{
				id: "none",
				label: "Not a factor",
				support: "Leave school ratings out",
				glyph: "leaf",
				open: true,
			},
		],
	},
];
