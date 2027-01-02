/**
 * What is set in Filters, as the green tags under the search box say it
 * (phase1653): one for each thing asked, in the order the sheet has them. A tag
 * opens the sheet where it was set, and its × takes it off. Nothing set, no
 * tags: the row is only there when it says something (owner, 2027-01-01, of the
 * three buttons that always stood there: 「还需要底下那三个单独的 filtering 吗？」).
 *
 * The place is in the box, not here. PURE: no react / expo imports.
 */
import {
	AMENITY_OPTIONS,
	GRADE_MIN_OPTIONS,
	KIND_WORDS,
	LOT_MIN_OPTIONS,
	TRAIT_OPTIONS,
	budgetWords,
	commuteWords,
} from "@percho/shared/finder";
import type { Asked } from "./among";

/** The parts of the sheet, by what is set there. */
export type FilterSection =
	| "price"
	| "rooms"
	| "kind"
	| "listed"
	| "size"
	| "home"
	| "community"
	| "dues"
	| "schools"
	| "work";

export interface FilterTag {
	words: string;
	section: FilterSection;
	/** What its × lays over the conditions. */
	off: Partial<Asked>;
}

export function filterTags(f: Asked): FilterTag[] {
	const tags: FilterTag[] = [];
	const add = (
		words: string | null | undefined,
		section: FilterSection,
		off: Partial<Asked>,
	) => {
		if (words) tags.push({ words, section, off });
	};
	add(budgetWords(f.budget, "", "–"), "price", { budget: null });
	add(
		[
			f.bedsMin === null ? null : `${f.bedsMin}+ beds`,
			f.bathsMin === null ? null : `${f.bathsMin}+ baths`,
		]
			.filter(Boolean)
			.join(", "),
		"rooms",
		{ bedsMin: null, bathsMin: null },
	);
	add(f.kinds.map((k) => KIND_WORDS[k]).join(", "), "kind", { kinds: [] });
	if (f.listedDays)
		add(`Last ${f.listedDays} days`, "listed", { listedDays: null });
	if (f.sqftMin !== null)
		add(`${f.sqftMin.toLocaleString("en-US")}+ sq ft`, "size", {
			sqftMin: null,
		});
	const lot = LOT_MIN_OPTIONS.find((o) => o.value === f.lotMin);
	add(lot && `${lot.label}+`, "size", { lotMin: null });
	if (f.builtSince !== null)
		add(`Built since ${f.builtSince}`, "size", { builtSince: null });
	for (const { value, label } of TRAIT_OPTIONS)
		if (f.traits.includes(value))
			add(label, "home", { traits: f.traits.filter((t) => t !== value) });
	for (const { value, label } of AMENITY_OPTIONS)
		if (f.amenities.includes(value))
			add(label, "community", {
				amenities: f.amenities.filter((a) => a !== value),
			});
	if (f.duesMax !== null)
		add(`HOA up to $${f.duesMax}`, "dues", { duesMax: null });
	const grade = GRADE_MIN_OPTIONS.find((o) => o.value === f.grade);
	add(grade && `${grade.label} schools`, "schools", { grade: null });
	add(commuteWords(f.commute), "work", { commute: null });
	return tags;
}
