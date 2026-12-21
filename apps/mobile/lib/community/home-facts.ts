/**
 * "Homes here" on a community's Explore page (phase743): what the homes sold
 * there are, as the page prints them — and what they are read from.
 *
 * The Search tab finds communities by these and the feed's questions are
 * decided by them (`profile.homeFacts`, counted from FMLS closed sales by
 * `scripts/admin/build-community-facts.ts`); a buyer who found a place by
 * "built before 2005" must be able to see, on its page, when its homes were
 * built and how many sales say so.
 *
 * A range is the tenth to the ninetieth sale — what most homes here are, not
 * the one mansion — and is printed as a range, never an average.
 *
 * Pure: the caller hands over the block.
 */
import type {
	CommunityHomeFacts,
	HomeAmenity,
	HomeKind,
	HomeSpan,
} from "@percho/shared/community-profile";

const KIND: Record<HomeKind, string> = {
	house: "houses",
	townhome: "townhomes",
	condo: "condos",
};

const AMENITY: Record<HomeAmenity, string> = {
	pool: "pool",
	clubhouse: "clubhouse",
	tennis: "tennis",
	playground: "playground",
	pickleball: "pickleball",
	gated: "gate",
	golf: "golf",
	lake: "lake",
	fitness: "fitness center",
	trails: "trails",
	dogpark: "dog park",
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "a", "a and b", "a, b and c". */
function list(words: readonly string[]): string {
	if (words.length <= 2) return words.join(" and ");
	return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** Both ends when they differ, one figure when they do not. */
function range(span: HomeSpan, say: (v: number) => string): string {
	const lo = say(span.lo);
	const hi = say(span.hi);
	return lo === hi ? lo : `${lo} – ${hi}`;
}

const hundreds = (v: number) =>
	(Math.round(v / 100) * 100).toLocaleString("en-US");
/** A lot under a tenth of an acre keeps its second decimal: 0.03 is not 0.0. */
const acres = (v: number) => (v < 0.1 ? v.toFixed(2) : v.toFixed(1));

export function homeKindsLine(facts: CommunityHomeFacts): string | null {
	return facts.kinds.length > 0
		? capital(list(facts.kinds.map((k) => KIND[k])))
		: null;
}

export function builtLine(facts: CommunityHomeFacts): string | null {
	return facts.built ? range(facts.built, (v) => String(Math.round(v))) : null;
}

export function sizeLine(facts: CommunityHomeFacts): string | null {
	return facts.sqft ? `${range(facts.sqft, hundreds)} sq ft` : null;
}

/**
 * The page's tile (phase1083): when the homes were built over which kinds
 * they are — "2002 – 2025" over "built · houses". Without a year, the kinds
 * over their size. Everything else is in the sheet's rows.
 */
export function homesFinding(
	facts: CommunityHomeFacts,
): { figure: string; line?: string } | null {
	const built = builtLine(facts);
	const kinds = homeKindsLine(facts);
	const size = sizeLine(facts);
	if (built) {
		return {
			figure: built,
			line: ["built", kinds?.toLowerCase()].filter(Boolean).join(" · "),
		};
	}
	if (kinds) return { figure: kinds, ...(size ? { line: size } : {}) };
	return size ? { figure: size } : null;
}

/** The rows of the page's sheet, each only when the sales say it. */
export function homeFactRows(
	facts: CommunityHomeFacts,
): { label: string; value: string }[] {
	const rows: { label: string; value: string }[] = [];
	const add = (label: string, value: string | null) => {
		if (value) rows.push({ label, value });
	};
	add("Homes", homeKindsLine(facts));
	add("Built", builtLine(facts));
	add("Size", sizeLine(facts));
	add("Lot", facts.lotAcres ? `${range(facts.lotAcres, acres)} acre` : null);
	add(
		"HOA dues",
		facts.duesMonthly !== undefined
			? `about $${Math.round(facts.duesMonthly / 5) * 5} a month`
			: null,
	);
	add(
		"Shared",
		facts.amenities.length > 0
			? capital(facts.amenities.map((a) => AMENITY[a]).join(", "))
			: null,
	);
	return rows;
}
