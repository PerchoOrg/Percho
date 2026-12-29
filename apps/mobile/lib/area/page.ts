/**
 * A metro area's page, shaped for drawing (phase1461). PURE.
 */
import {
	AREA_FACT_GROUPS,
	type AreaDetailDTO,
	type AreaFactGroup,
} from "@percho/shared/area";

/** Who says the four figures, each named once, in the figures' order. */
export function figureSources(figures: AreaDetailDTO["figures"]): string[] {
	const out: string[] = [];
	for (const f of figures) {
		const source = f.source.trim();
		if (source && !out.includes(source)) out.push(source);
	}
	return out;
}

/** The heading a group of Facts is printed under; its topic for one this build does not know. */
export function factGroupTitle(topic: string): string {
	return AREA_FACT_GROUPS.find((g) => g.topic === topic)?.title ?? topic;
}

/**
 * The groups as the page prints them, in the order they arrive: the facts
 * about the area's sides stand with its parts under "Where to live" (`sides`),
 * so that heading is on the page once; the rest follow (`rest`). With no parts
 * there is no such section, and the sides are a group like any other. A group
 * with no fact is not printed.
 */
export function factSections(
	facts: readonly AreaFactGroup[],
	hasParts: boolean,
): { sides: AreaFactGroup | null; rest: AreaFactGroup[] } {
	const filled = facts.filter((g) => g.good.length + g.watch.length > 0);
	const sides = hasParts
		? (filled.find((g) => g.topic === "sides") ?? null)
		: null;
	return { sides, rest: filled.filter((g) => g !== sides) };
}
