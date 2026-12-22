/**
 * The address row Search shows (phase977; owner: 「buyer 搜索房子地址要有支持」)
 * — once the words read as a street address, or hold a home's link from a
 * portal (phase1148: until then only the Agent tab's own page read a link),
 * which community that house is in. Asked after a pause in typing, and each
 * answer is held for the session: every answer may be a paid geocode, so the
 * same address is never asked twice. The preview is not logged; opening it is.
 */
import { lookupInput } from "@percho/shared/lookup";
import { useEffect, useState } from "react";
import { type LookupResult, fetchLookup } from "../lib/lookup/api";
import { useHomesOn } from "./use-test-homes";

const PAUSE_MS = 700;
/** "850 lake" is too little to place a house. */
const MIN_LEN = 8;

const held = new Map<string, LookupResult | null>();

export function useLookupPreview(query: string): {
	/** The house, once it is found. */
	lookup: LookupResult | null;
	/** Still asking: nothing can be said of the words yet. */
	looking: boolean;
} {
	const read = lookupInput(query);
	// The address a link carries is whole; typed words are asked as they are.
	const q = (read?.address ?? "").toLowerCase();
	const homes = useHomesOn() === true;
	const asks = read !== null && (read.fromLink || q.length >= MIN_LEN);
	const [result, setResult] = useState<LookupResult | null>(
		asks ? (held.get(q) ?? null) : null,
	);
	const [looking, setLooking] = useState(asks && !held.has(q));

	useEffect(() => {
		if (!asks) {
			setResult(null);
			setLooking(false);
			return;
		}
		if (held.has(q)) {
			setResult(held.get(q) ?? null);
			setLooking(false);
			return;
		}
		setResult(null);
		setLooking(true);
		let live = true;
		const t = setTimeout(async () => {
			const r = await fetchLookup(q, "search", false, homes);
			held.set(q, r?.address ? r : null);
			if (!live) return;
			setResult(r?.address ? r : null);
			setLooking(false);
		}, PAUSE_MS);
		return () => {
			live = false;
			clearTimeout(t);
		};
	}, [q, asks, homes]);

	return { lookup: result, looking };
}
