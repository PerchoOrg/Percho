/**
 * Shaping the community explore page shares with the cards, the comparison
 * and a city's page (phase339): how far a place is, the links, a school's
 * rows and name, a price's basis.
 *
 * Pure. It also decided what each of the page's tiles said, until the page
 * had sections in their place (phase1540): those are `sections.ts`.
 */
import type {
	CommunityProfile,
	CommunityRank,
} from "@percho/shared/community-profile";

// ─── how far a place is ─────────────────────────────────────────────────────

/** The miles in a segment's distance label ("1.4 mi"), or null. */
export function milesOf(distance?: string): number | null {
	const m = distance?.match(/^(\d+(?:\.\d+)?)\s*mi$/);
	return m?.[1] ? Number(m[1]) : null;
}

/**
 * A segment's distance label when the place is away from the community. The
 * community's own places ("0 mi") have none worth the label's room (phase1084;
 * owner, 2026-12-20, of the card's place label: 「总是被省略」).
 */
export function awayDistance(distance?: string): string | null {
	if (!distance) return null;
	return milesOf(distance) === 0 ? null : distance;
}

// ─── resources ──────────────────────────────────────────────────────────────

type ProfileLink = NonNullable<CommunityProfile["links"]>[number];

const LINK_GROUPS = ["Community", "Homes", "Schools", "Safety", "City"];

/**
 * The page's links under their headings, in a fixed order. A link stored
 * before the builder wrote headings (phase370), or a researched one, has none
 * and sits with the community's own pages.
 */
export function linkGroups(
	links: readonly ProfileLink[] | undefined,
	/** The city page leads with the city's own pages. */
	order: readonly string[] = LINK_GROUPS,
): { group: string; links: ProfileLink[] }[] {
	const of = (l: ProfileLink) => l.group ?? "Community";
	const named = new Set(order);
	const extra = [...new Set((links ?? []).map(of))].filter(
		(g) => !named.has(g),
	);
	return [...order, ...extra]
		.map((group) => ({
			group,
			links: (links ?? []).filter((l) => of(l) === group),
		}))
		.filter((g) => g.links.length > 0);
}

/** A link whose page lives on someone else's host wears its owner's mark. */
const LOGO_HOST: Record<string, string> = {
	"hazards-fema.maps.arcgis.com": "fema.gov",
};

/**
 * The site's own icon for a link, so a row of links reads by logo before it
 * reads by word (owner 2026-11-22: "链接最好用logo和文字 更醒目"). Google's
 * favicon service, by host — no logo is bundled with the app.
 */
export function logoFor(url: string): string | null {
	const host = url.match(/^https:\/\/([^/?#]+)/)?.[1];
	if (!host) return null;
	const domain = (LOGO_HOST[host] ?? host).replace(/^www\./, "");
	return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}

// ─── ranks ──────────────────────────────────────────────────────────────────

/** The group a profile files its school rows under. */
const SCHOOLS_GROUP = "Schools";

/**
 * The schools tile's rows — one a level, three at most.
 *
 * Schools and prices used to share one "Where it ranks" tile, four ranks in a
 * row. Owner 2026-11-22: "school和price分开吧" — a school's standing and a
 * home's price answer different questions, so each is drawn with its own.
 */
export function schoolRanks(ranks: CommunityProfile["ranks"]): CommunityRank[] {
	return (ranks?.rows ?? [])
		.filter((r) => r.group === SCHOOLS_GROUP)
		.slice(0, 3);
}

const LEVELS = new Set(["Elementary", "Middle", "High"]);
/** A note that already says what kind of school it is. */
const NAMES_ITS_KIND =
	/\b(school|academy|elementary|middle|high|primary|charter|magnet|institute|ES|MS|HS)\b/i;

/**
 * A school row's full name on one line: "Cumming Elementary School".
 *
 * The stored row keeps the name short and the level apart ("Cumming" /
 * "Elementary" — `shortSchool` in `profile-build.ts` strips the ending), which
 * the tile printed on two lines per school. Owner 2026-11-22: "schools 太多行了
 * 学校名字用全称在一行里". This puts the ending back, and only that ending: a
 * name that already says its kind ("Matt Elementary", "Alpharetta HS",
 * "Alliance Academy") is left alone, and a note that is a remark rather than
 * a name ("two serve it") follows the level instead of being dressed as one.
 */
export function schoolName(row: Pick<CommunityRank, "label" | "note">): string {
	const note = row.note?.trim();
	if (!note) return row.label;
	if (/^[a-z]/.test(note)) return `${row.label} · ${note}`;
	if (NAMES_ITS_KIND.test(note) || !LEVELS.has(row.label)) return note;
	return `${note} ${row.label} School`;
}

// ─── cost ───────────────────────────────────────────────────────────────────

/** What the builder's month is made of: its tax row and these. */
const UTILITIES = new Set(["Electricity", "Water", "Trash"]);

/**
 * The Cost tile's line. "Tax and utilities" only for a month that is nothing
 * else; a researched one can carry dues or a fee, and then the line says the
 * one thing every `basis` does.
 */
export function holdingLine(holding: {
	rows: readonly { label: string }[];
}): string {
	return holding.rows.every(
		(r) => r.label === "Property tax" || UTILITIES.has(r.label),
	)
		? "a month · tax and utilities"
		: "a month, before the mortgage";
}
