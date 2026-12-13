/**
 * Dollars in a few characters — the two forms the apps print, each written
 * once here (phase1025; `usdShort` had three identical copies and `usdPrice`
 * three). Other formatters in the apps round differently on purpose and are
 * not these.
 */

/** A level or a typical value, one decimal: "$747K", "$1.2M". */
export function usdShort(value: number): string {
	if (value >= 1_000_000)
		return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
	return `$${Math.round(value / 1000)}K`;
}

/** A price, two decimals past a million: "$675K", "$1.25M", "$1.2M". */
export function usdPrice(value: number): string {
	return value >= 1_000_000
		? `$${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`
		: `$${Math.round(value / 1000)}K`;
}
