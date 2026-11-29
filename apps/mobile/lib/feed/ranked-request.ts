/**
 * The body of `POST /api/mobile/feed/ranked` (phase461): who the buyer is to
 * the score, and what they have already been shown.
 *
 * Bounded to what the server accepts (`apps/web/lib/zod/feed-ranked.ts`): the
 * newest seen ids, the newest weights. A buyer past those bounds has their
 * oldest history fall away first, which is the right order to forget in.
 *
 * Pure: the caller hands over the state.
 */
import type { PriorityWeights } from "@percho/shared/priorities";
import type { Profile } from "@percho/shared/recommend";
import { profileOf } from "./place-score";
import type { SignalState } from "./signals";

const SEEN_MAX = 5000;
const HIDDEN_MAX = 2000;
const WEIGHTS_MAX = 2000;
const LIST_MAX = 2000;
const UNITS_MAX = 500;
const ANSWERS_MAX = 60;

export interface RankedBody {
	stage: number;
	listings: boolean;
	limit: number;
	kinds: ("community" | "area" | "home")[];
	seen: string[];
	hidden: string[];
	profile: Profile;
	fixture?: "synthetic";
}

function newest<T>(items: readonly T[], max: number): T[] {
	return items.length > max ? items.slice(-max) : [...items];
}

export function rankedBody(input: {
	stage: number;
	signals: SignalState;
	priorities?: PriorityWeights;
	/** Everything shown before, and the cards the deck holds now. */
	seen: readonly string[];
	hidden: readonly string[];
	limit: number;
	/** The made-up homes, in a development bundle. */
	synthetic?: boolean;
}): RankedBody {
	const full = profileOf(input.signals, input.priorities);
	const profile: Profile = {
		...full,
		units: Object.fromEntries(newest(Object.entries(full.units), UNITS_MAX)),
		weights: Object.fromEntries(
			newest(
				Object.entries(full.weights).map(([id, w]): [string, number] => [
					id,
					Math.max(-1, Math.min(1, w)),
				]),
				WEIGHTS_MAX,
			),
		),
		likedUnits: newest(full.likedUnits, UNITS_MAX),
		likedPlaces: newest(full.likedPlaces, LIST_MAX),
		downPlaces: newest(full.downPlaces, LIST_MAX),
		answers: newest(full.answers, ANSWERS_MAX),
	};
	return {
		stage: input.stage,
		listings: true,
		limit: input.limit,
		kinds: ["home"],
		seen: newest([...new Set(input.seen)], SEEN_MAX),
		hidden: newest([...new Set(input.hidden)], HIDDEN_MAX),
		profile,
		...(input.synthetic ? { fixture: "synthetic" as const } : {}),
	};
}
