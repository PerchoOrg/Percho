/**
 * A buyer's taste as it is kept with their account (phase464.1), and how two
 * copies of it — this phone's and the account's — become one.
 *
 * The taste is what the feed has learned and been told: the signals
 * (`SignalState`), the places hidden for good, RECENT, and What matters to
 * you. Not what was seen: that is this phone's leafing, not the buyer.
 *
 * The merge keeps everything either side knows, and where they disagree about
 * one place, the newer verdict wins — RECENT carries the time of each. A
 * heart on the old phone and a thumbs-down on the new one an hour later is a
 * thumbs-down.
 *
 * Pure, and defensive about what comes back from the server: the row is the
 * buyer's own, written by this app, but a row from an older build or a broken
 * write must come back as nothing rather than as a crash.
 */
import {
	type PriorityWeights,
	hasStated,
	normalizeWeights,
} from "@percho/shared/priorities";
import { RECENT_CAP, type RecentEntry } from "./recent";
import {
	EMPTY_SIGNALS,
	type GeoSignal,
	type SignalState,
	type TradeoffAnswer,
} from "./signals";

export const TASTE_VERSION = 1;

export interface TasteState {
	v: typeof TASTE_VERSION;
	signals: SignalState;
	hiddenIds: readonly string[];
	recent: readonly RecentEntry[];
	priorities: PriorityWeights;
}

// ─── Reading what came back ─────────────────────────────────────────────────

function isObject(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function strings(v: unknown): string[] {
	return Array.isArray(v)
		? v.filter((x): x is string => typeof x === "string")
		: [];
}

function numberMap(v: unknown): Record<string, number> {
	if (!isObject(v)) return {};
	const out: Record<string, number> = {};
	for (const [k, n] of Object.entries(v)) {
		if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
	}
	return out;
}

function geo(v: unknown): GeoSignal[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((g): GeoSignal[] => {
		if (!isObject(g) || typeof g.unitId !== "string") return [];
		const right = typeof g.right === "number" ? g.right : 0;
		const left = typeof g.left === "number" ? g.left : 0;
		const level = g.level === "area" || g.level === "zip" ? g.level : "city";
		return [{ unitId: g.unitId, level, right, left }];
	});
}

function answers(v: unknown): TradeoffAnswer[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((a): TradeoffAnswer[] => {
		if (!isObject(a) || typeof a.cardId !== "string") return [];
		if (a.chose !== "left" && a.chose !== "right") return [];
		return [
			{
				axis: typeof a.axis === "string" ? a.axis : "",
				cardId: a.cardId,
				chose: a.chose,
				...(typeof a.value === "number" ? { value: a.value } : {}),
				...(typeof a.otherValue === "number"
					? { otherValue: a.otherValue }
					: {}),
				...(typeof a.pick === "string" ? { pick: a.pick } : {}),
				...(typeof a.pass === "string" ? { pass: a.pass } : {}),
				...(typeof a.option === "string" ? { option: a.option } : {}),
				...(typeof a.said === "string" ? { said: a.said } : {}),
				...(typeof a.at === "number" ? { at: a.at } : {}),
			},
		];
	});
}

function recentList(v: unknown): RecentEntry[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((e): RecentEntry[] => {
		if (!isObject(e) || typeof e.id !== "string" || typeof e.at !== "number") {
			return [];
		}
		if (e.kind !== "listing" && e.kind !== "community" && e.kind !== "area") {
			return [];
		}
		// No verdict is a film only shown (phase822); anything else is not ours.
		const verdict = e.verdict;
		if (verdict !== undefined && verdict !== "left" && verdict !== "right") {
			return [];
		}
		return [
			{
				id: e.id,
				kind: e.kind,
				...(verdict ? { verdict } : {}),
				at: e.at,
				title: typeof e.title === "string" ? e.title : "",
				subtitle: typeof e.subtitle === "string" ? e.subtitle : "",
				...(typeof e.thumbUrl === "string" ? { thumbUrl: e.thumbUrl } : {}),
				...(typeof e.geoUnitId === "string" ? { geoUnitId: e.geoUnitId } : {}),
				...(typeof e.weight === "number" ? { weight: e.weight } : {}),
			},
		];
	});
}

/** The account's row as a taste, or null when it is not one this build reads. */
export function readTaste(raw: unknown): TasteState | null {
	if (!isObject(raw) || raw.v !== TASTE_VERSION || !isObject(raw.signals)) {
		return null;
	}
	const s = raw.signals;
	const signals: SignalState = {
		...EMPTY_SIGNALS,
		geo: geo(s.geo),
		dims: numberMap(s.dims),
		likedCommunityIds: strings(s.likedCommunityIds),
		passedCommunityIds: strings(s.passedCommunityIds),
		likedListingIds: strings(s.likedListingIds),
		swipesInStage: typeof s.swipesInStage === "number" ? s.swipesInStage : 0,
		...(typeof s.tradeoffCount === "number"
			? { tradeoffCount: s.tradeoffCount }
			: {}),
		answers: answers(s.answers),
		likedAreaIds: strings(s.likedAreaIds),
		interest: numberMap(s.interest),
		questionSkips: numberMap(s.questionSkips),
		...(isObject(s.scope) &&
		typeof s.scope.unitId === "string" &&
		typeof s.scope.name === "string"
			? { scope: { unitId: s.scope.unitId, name: s.scope.name } }
			: {}),
	};
	return {
		v: TASTE_VERSION,
		signals,
		hiddenIds: strings(raw.hiddenIds),
		recent: recentList(raw.recent),
		priorities: normalizeWeights(raw.priorities),
	};
}

/** Whether a taste says nothing: a new install, or an account never used. */
export function isBlankTaste(t: TasteState): boolean {
	const s = t.signals;
	return (
		s.geo.length === 0 &&
		s.likedCommunityIds.length === 0 &&
		s.passedCommunityIds.length === 0 &&
		s.likedListingIds.length === 0 &&
		(s.likedAreaIds ?? []).length === 0 &&
		(s.answers ?? []).length === 0 &&
		Object.keys(s.interest ?? {}).length === 0 &&
		t.hiddenIds.length === 0 &&
		t.recent.length === 0 &&
		!hasStated(t.priorities)
	);
}

// ─── Two copies into one ────────────────────────────────────────────────────

function union(a: readonly string[], b: readonly string[]): string[] {
	return [...new Set([...a, ...b])];
}

function byMax(
	a: Readonly<Record<string, number>> | undefined,
	b: Readonly<Record<string, number>> | undefined,
	pick: (x: number, y: number) => number = Math.max,
): Record<string, number> {
	const out: Record<string, number> = { ...a };
	for (const [k, v] of Object.entries(b ?? {})) {
		out[k] = k in out ? pick(out[k] as number, v) : v;
	}
	return out;
}

/** The one with the larger size, keeping its sign: a stronger look wins. */
function stronger(x: number, y: number): number {
	return Math.abs(y) > Math.abs(x) ? y : x;
}

export function mergeTaste(local: TasteState, server: TasteState): TasteState {
	// RECENT: every place either side holds, the newer verdict on each.
	const newest = new Map<string, RecentEntry>();
	for (const e of [...server.recent, ...local.recent]) {
		const had = newest.get(e.id);
		if (had === undefined || e.at > had.at) newest.set(e.id, e);
	}
	const recent = [...newest.values()]
		.sort((x, y) => y.at - x.at)
		.slice(0, RECENT_CAP);
	const verdictOf = (id: string) => newest.get(id)?.verdict;
	const keepLiked = (id: string) => verdictOf(id) !== "left";
	const keepPassed = (id: string) => verdictOf(id) !== "right";

	const a = local.signals;
	const b = server.signals;

	const geoBy = new Map<string, GeoSignal>();
	for (const g of [...b.geo, ...a.geo]) {
		const had = geoBy.get(g.unitId);
		geoBy.set(
			g.unitId,
			had === undefined
				? g
				: {
						...had,
						right: Math.max(had.right, g.right),
						left: Math.max(had.left, g.left),
					},
		);
	}

	const answered = new Map<string, TradeoffAnswer>();
	for (const x of [...(b.answers ?? []), ...(a.answers ?? [])]) {
		const had = answered.get(x.cardId);
		if (had === undefined || (x.at ?? 0) > (had.at ?? 0))
			answered.set(x.cardId, x);
	}

	const signals: SignalState = {
		...a,
		geo: [...geoBy.values()],
		dims: byMax(a.dims, b.dims),
		likedCommunityIds: union(a.likedCommunityIds, b.likedCommunityIds).filter(
			keepLiked,
		),
		passedCommunityIds: union(
			a.passedCommunityIds,
			b.passedCommunityIds,
		).filter(keepPassed),
		likedListingIds: union(a.likedListingIds, b.likedListingIds).filter(
			keepLiked,
		),
		likedAreaIds: union(a.likedAreaIds ?? [], b.likedAreaIds ?? []).filter(
			(unit) => keepLiked(`area-${unit}`),
		),
		answers: [...answered.values()].sort((x, y) => (x.at ?? 0) - (y.at ?? 0)),
		interest: byMax(a.interest, b.interest, stronger),
		questionSkips: byMax(a.questionSkips, b.questionSkips),
		skippedLayers: [...new Set([...a.skippedLayers, ...b.skippedLayers])],
		swipesInStage: Math.max(a.swipesInStage, b.swipesInStage),
		tradeoffCount: Math.max(a.tradeoffCount ?? 0, b.tradeoffCount ?? 0),
		...((a.scope ?? b.scope) ? { scope: a.scope ?? b.scope } : {}),
	};

	return {
		v: TASTE_VERSION,
		signals,
		hiddenIds: union(local.hiddenIds, server.hiddenIds).filter(
			(id) => verdictOf(id) !== "right",
		),
		recent,
		// What the buyer SAID on this phone stands; else what they said before.
		priorities: hasStated(local.priorities)
			? local.priorities
			: server.priorities,
	};
}
