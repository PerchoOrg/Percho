/**
 * A metro area's page, shaped for drawing (phase1461). PURE.
 *
 * The page is a city's page (owner 2026-12-29: 「explore页面需要整体和city
 * community保持一致」): one block of Facts, then its sections
 * (`sections.ts`, phase1551). These are the two things the body reads that
 * are not a section's: every fact as one block, and who says the figures.
 *
 * No fact is in any section: they are all behind the Facts block's "All"
 * (owner 2026-12-29: 「已经有facts all 不要重复信息」).
 */
import type { AreaDetailDTO, AreaFact } from "@percho/shared/area";

type Figure = AreaDetailDTO["figures"][number];

/** Facts as the Facts block and its sheet take them (`PlaceFacts`). */
export interface AreaFacts {
	good: AreaFact[];
	watch: AreaFact[];
}

/** Who says the figures, each named once, in the figures' order. */
export function figureSources(figures: readonly Figure[]): string[] {
	const out: string[] = [];
	for (const f of figures) {
		const source = f.source.trim();
		if (source && !out.includes(source)) out.push(source);
	}
	return out;
}

/** Every fact of the area, for the one Facts block at the head of the page. */
export function allFacts(groups: AreaDetailDTO["facts"]): AreaFacts {
	return {
		good: groups.flatMap((g) => g.good),
		watch: groups.flatMap((g) => g.watch),
	};
}
