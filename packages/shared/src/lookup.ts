/**
 * Address lookup (phase977) — what a pasted home link or a typed address
 * says, read the same way by the app (to show what it read before asking)
 * and by the server (to geocode it).
 *
 * Owner, 2026-12-12, on `/demos/address-lookup-v2`: 「1a … 开始」, and 「buyer
 * 搜索房子地址要有支持」. A client sends their agent a Zillow link; the
 * address is in the link's own words, so it is read from them — the portal's
 * page is never fetched. Pure.
 */

/** The first http(s) link in some pasted text. */
function firstUrl(text: string): URL | null {
	const m =
		text.match(/https?:\/\/\S+/i) ??
		text.match(/\b(?:www\.)?[a-z0-9-]+\.(?:com|net)\/\S+/i);
	if (!m) return null;
	try {
		return new URL(m[0].startsWith("http") ? m[0] : `https://${m[0]}`);
	} catch {
		return null;
	}
}

/** Whether some text holds a link: Search looks a link up, and never searches for one by name (phase1148). */
export const hasLink = (text: string): boolean => firstUrl(text) !== null;

/** "850-Lake-Medlock-Dr" → "850 Lake Medlock Dr". */
function words(segment: string): string {
	return decodeURIComponent(segment)
		.replace(/[-_+]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * The address a home page's link carries, for the portals whose links carry
 * one: Zillow, Redfin, Realtor.com, Homes.com, Trulia. Null for any other
 * link, or one of theirs that is not a home (a search, a city page).
 */
export function addressFromLink(text: string): string | null {
	const url = firstUrl(text);
	if (!url) return null;
	const host = url.hostname.replace(/^www\./, "").toLowerCase();
	const parts = url.pathname.split("/").filter(Boolean);
	const after = (key: string) => {
		const i = parts.findIndex((p) => p.toLowerCase() === key);
		return i >= 0 ? parts[i + 1] : undefined;
	};

	if (host.endsWith("zillow.com")) {
		// /homedetails/850-Lake-Medlock-Dr-Alpharetta-GA-30005/14567_zpid/
		const s = after("homedetails");
		return s && /^\d/.test(s) ? words(s) : null;
	}
	if (host.endsWith("redfin.com")) {
		// /GA/Alpharetta/850-Lake-Medlock-Dr-30005/home/12345
		const home = parts.findIndex((p) => p.toLowerCase() === "home");
		if (home < 3) return null;
		const [state, city, street] = parts.slice(home - 3, home);
		if (!state || !city || !street || !/^\d/.test(street)) return null;
		const zip = street.match(/-(\d{5})$/)?.[1];
		const line = words(zip ? street.slice(0, -6) : street);
		return `${line}, ${words(city)}, ${state.toUpperCase()}${zip ? ` ${zip}` : ""}`;
	}
	if (host.endsWith("realtor.com")) {
		// /realestateandhomes-detail/850-Lake-Medlock-Dr_Alpharetta_GA_30005_M12345-67890
		const s = after("realestateandhomes-detail");
		if (!s || !/^\d/.test(s)) return null;
		const [street, city, state, zip] = s.split("_");
		if (!street || !city || !state) return null;
		return `${words(street)}, ${words(city)}, ${state}${zip && /^\d{5}$/.test(zip) ? ` ${zip}` : ""}`;
	}
	if (host.endsWith("homes.com")) {
		// /property/850-lake-medlock-dr-alpharetta-ga/abc123xyz/
		const s = after("property");
		return s && /^\d/.test(s) ? words(s) : null;
	}
	if (host.endsWith("trulia.com")) {
		// /home/850-lake-medlock-dr-alpharetta-ga-30005-14567
		const s = after("home");
		if (!s || !/^\d/.test(s)) return null;
		return words(s.replace(/(-\d{5})-\d+$/, "$1"));
	}
	return null;
}

/**
 * Words that read as a street address: a house number, then a street
 * ("850 lake medlock", "5535 Grove Point Rd"). A ZIP alone, a school or a
 * community's name is not one.
 */
export function looksLikeAddress(text: string): boolean {
	return /^\s*\d{1,6}[a-z]?\s+[a-z]{2,}(\s|$)/i.test(text);
}

/** What a lookup asks the geocoder for, and whether it came out of a link. */
export type LookupInput = { address: string; fromLink: boolean };

/** A pasted link or a typed address, as an address; null when it is neither. */
export function lookupInput(text: string): LookupInput | null {
	const fromLink = addressFromLink(text);
	if (fromLink) return { address: fromLink, fromLink: true };
	const typed = text.trim().replace(/\s+/g, " ");
	if (firstUrl(typed)) return null;
	return looksLikeAddress(typed) ? { address: typed, fromLink: false } : null;
}

/** At most this long; a pasted message is cut to its link before this. */
export const LOOKUP_MAX = 500;
