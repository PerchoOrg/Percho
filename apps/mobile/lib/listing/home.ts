/**
 * The home page's reading of `ListingDetailDTO.home` (phase543): the FMLS
 * feed's facts, turned into the rows each card prints. Pure — the cards only
 * lay these out.
 *
 * Every function returns nothing for a home that does not say: a card with no
 * rows is not drawn, and no row carries a placeholder.
 */
import type {
	HomeDetailsDTO,
	HomeLevelDTO,
	ListingDetailDTO,
} from "./detail-dto";
import { formatUsd } from "./monthly";

export interface HomeRow {
	label: string;
	value: string;
}

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

/** "2026-11-28" → "Nov 28, 2026". Read as written — no time zone is applied. */
export function formatDay(day: string | undefined): string | undefined {
	const m = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
	const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
	return m && month ? `${month} ${Number(m[3])}, ${m[1]}` : undefined;
}

/** "3.5 ba" from full and half baths when the feed has both, else the stored count. */
export function bathsLabel(detail: ListingDetailDTO): string | undefined {
	const full = detail.home?.bathsFull;
	const half = detail.home?.bathsHalf;
	if (full !== undefined && half !== undefined && full + half > 0) {
		return `${full + half * 0.5} ba`;
	}
	return detail.baths !== undefined ? `${detail.baths} ba` : undefined;
}

/**
 * The last price cut, when the asking price is under what it was. `on` is
 * absent when the feed dates no change.
 */
export function priceCut(
	detail: ListingDetailDTO,
): { amountUsd: number; on?: string } | undefined {
	const price = detail.price;
	const home = detail.home;
	if (price === undefined || !home) return undefined;
	const was = home.previousPrice ?? home.originalPrice;
	if (was === undefined || was <= price) return undefined;
	const on = formatDay(home.priceChangedOn);
	return { amountUsd: was - price, ...(on ? { on } : {}) };
}

function levelText(level: HomeLevelDTO | undefined): string | undefined {
	if (!level) return undefined;
	const baths = (level.fullBaths ?? 0) + (level.halfBaths ?? 0) * 0.5;
	const parts = [
		level.beds ? `${level.beds} bd` : null,
		baths > 0 ? `${baths} ba` : null,
	].filter((p): p is string => p !== null);
	return parts.length > 0 ? parts.join(" · ") : undefined;
}

export interface LayoutRow extends HomeRow {
	level: "upper" | "main" | "lower";
}

/** Top floor first: what each floor holds. The lower floor also says how it is finished. */
export function layoutRows(home: HomeDetailsDTO | undefined): LayoutRow[] {
	if (!home) return [];
	const out: LayoutRow[] = [];
	const upper = levelText(home.levels?.upper);
	if (upper) out.push({ level: "upper", label: "Upper", value: upper });
	const main = levelText(home.levels?.main);
	if (main) out.push({ level: "main", label: "Main", value: main });
	const basement = home.features?.basement;
	const lower = [
		levelText(home.levels?.lower),
		basement?.slice(0, 2).join(", "),
	]
		.filter(Boolean)
		.join(" · ");
	if (lower) out.push({ level: "lower", label: "Lower", value: lower });
	return out;
}

/** "2,910 sqft above ground · 1,020 sqft finished below". */
export function areaLine(home: HomeDetailsDTO | undefined): string | undefined {
	const sqft = (n: number) => `${Math.round(n).toLocaleString("en-US")} sqft`;
	const parts = [
		home?.aboveGradeSqft ? `${sqft(home.aboveGradeSqft)} above ground` : null,
		home?.belowGradeSqft ? `${sqft(home.belowGradeSqft)} finished below` : null,
	].filter((p): p is string => p !== null);
	return parts.length > 0 ? parts.join(" · ") : undefined;
}

/** A row shows this many of a list's values, then "+n". */
const ROW_VALUES = 3;

function joined(values: readonly string[] | undefined): string | undefined {
	if (!values || values.length === 0) return undefined;
	const shown = values.slice(0, ROW_VALUES).join(", ");
	const more = values.length - ROW_VALUES;
	return more > 0 ? `${shown}, +${more}` : shown;
}

function featureRows(
	home: HomeDetailsDTO | undefined,
	spec: readonly (readonly [key: string, label: string])[],
): HomeRow[] {
	const out: HomeRow[] = [];
	for (const [key, label] of spec) {
		const value = joined(home?.features?.[key]);
		if (value) out.push({ label, value });
	}
	return out;
}

/** Inside the home, most-read first. */
export function insideRows(home: HomeDetailsDTO | undefined): HomeRow[] {
	const rows = featureRows(home, [
		["kitchen", "Kitchen"],
		["primaryBath", "Primary bath"],
		["bedroom", "Bedrooms"],
		["dining", "Dining"],
		["flooring", "Floors"],
	]);
	if (home?.fireplaces !== undefined) {
		const where = joined(home.features?.fireplace);
		rows.push({
			label: "Fireplaces",
			value: where ? `${home.fireplaces} · ${where}` : String(home.fireplaces),
		});
	}
	return rows.concat(
		featureRows(home, [
			["appliances", "Appliances"],
			["laundry", "Laundry"],
			["interior", "Also"],
		]),
	);
}

/** The lot, the outside of the house, parking and the systems. */
export function outsideRows(home: HomeDetailsDTO | undefined): HomeRow[] {
	const rows = featureRows(home, [
		["lot", "Lot"],
		["patio", "Porch & patio"],
		["exterior", "Outside"],
		["fencing", "Fence"],
		["pool", "Pool"],
		["view", "View"],
		["waterfront", "Waterfront"],
	]);
	const parking = joined(home?.features?.parking);
	if (home?.garageSpaces !== undefined || parking) {
		const spaces =
			home?.garageSpaces !== undefined
				? `${home.garageSpaces} garage ${home.garageSpaces === 1 ? "space" : "spaces"}`
				: null;
		rows.push({
			label: "Parking",
			value: [spaces, parking].filter(Boolean).join(" · "),
		});
	}
	return rows.concat(
		featureRows(home, [
			["style", "Style"],
			["construction", "Built of"],
			["roof", "Roof"],
			["condition", "Condition"],
			["heating", "Heating"],
			["cooling", "Cooling"],
			["water", "Water"],
			["sewer", "Sewer"],
		]),
	);
}

/** What the listing says about tax and the association, as sentences under the cost. */
export function costNotes(home: HomeDetailsDTO | undefined): string[] {
	if (!home) return [];
	const out: string[] = [];
	if (home.taxAnnualUsd !== undefined) {
		out.push(
			`Property tax: ${formatUsd(home.taxAnnualUsd)}${home.taxYear ? ` in ${home.taxYear}` : " a year"}, from the listing.`,
		);
	}
	const hoa = home.hoa;
	if (hoa) {
		const parts = [
			hoa.annualUsd !== undefined ? `${formatUsd(hoa.annualUsd)} a year` : null,
			hoa.includes?.length ? `covers ${hoa.includes.join(", ")}` : null,
			hoa.initiationFeeUsd !== undefined
				? `${formatUsd(hoa.initiationFeeUsd)} one-time initiation fee`
				: null,
			hoa.rentRestrictions === true ? "rentals are restricted" : null,
		].filter((p): p is string => p !== null);
		if (parts.length > 0) out.push(`HOA: ${parts.join(" · ")}.`);
	}
	return out;
}

export interface SchoolRow {
	level: string;
	name: string;
	/** "62% proficient", from the nearest-school data when the names agree. */
	note?: string;
}

const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

/**
 * The schools the listing names, each with the state's proficiency figure
 * when our own nearest-school row is plainly the same school (one name opens
 * with the other). The listing's word is not a zoning guarantee — the card
 * says so.
 */
export function schoolRows(detail: ListingDetailDTO): SchoolRow[] {
	const named = detail.home?.schools;
	if (!named) return [];
	const out: SchoolRow[] = [];
	for (const [level, label] of [
		["elementary", "Elementary"],
		["middle", "Middle"],
		["high", "High"],
	] as const) {
		const name = named[level];
		if (!name) continue;
		const ours = detail.schools?.find((s) => s.level === level);
		const same =
			ours !== undefined &&
			(norm(ours.name).startsWith(norm(name)) ||
				norm(name).startsWith(norm(ours.name)));
		out.push({
			level: label,
			name,
			...(same && ours.proficiencyPct !== undefined
				? { note: `${Math.round(ours.proficiencyPct)}% proficient` }
				: {}),
		});
	}
	return out;
}

export interface HistoryRow {
	priceUsd: number;
	what: string;
	on?: string;
}

/** Newest first: the asking price now when it has changed, then the first listing. */
export function historyRows(detail: ListingDetailDTO): HistoryRow[] {
	const home = detail.home;
	if (!home) return [];
	const out: HistoryRow[] = [];
	const first = home.originalPrice;
	if (
		detail.price !== undefined &&
		first !== undefined &&
		detail.price !== first
	) {
		const on = formatDay(home.priceChangedOn);
		out.push({
			priceUsd: detail.price,
			what: detail.price < first ? "price lowered" : "price raised",
			...(on ? { on } : {}),
		});
	}
	const listed = first ?? detail.price;
	const on = formatDay(home.listedOn);
	if (listed !== undefined && on) {
		out.push({ priceUsd: listed, what: "listed", on });
	}
	return out;
}
