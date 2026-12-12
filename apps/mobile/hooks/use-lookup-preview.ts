/**
 * The address row a typed search shows (phase977; owner: 「buyer 搜索房子地址
 * 要有支持」) — once the words read as a street address, which community
 * that house is in. Asked after a pause in typing, and each answer is held
 * for the session: every answer may be a paid geocode, so the same words are
 * never asked twice. The preview is not logged; opening it is.
 */
import { looksLikeAddress } from "@percho/shared/lookup";
import { useEffect, useState } from "react";
import { type LookupResult, fetchLookup } from "../lib/lookup/api";
import { useHomesOn } from "./use-test-homes";

const PAUSE_MS = 700;
/** "850 lake" is too little to place a house. */
const MIN_LEN = 8;

const held = new Map<string, LookupResult | null>();

export function useLookupPreview(query: string): LookupResult | null {
	const q = query.trim().replace(/\s+/g, " ").toLowerCase();
	const homes = useHomesOn() === true;
	const asks = q.length >= MIN_LEN && looksLikeAddress(q);
	const [result, setResult] = useState<LookupResult | null>(
		asks ? (held.get(q) ?? null) : null,
	);

	useEffect(() => {
		if (!asks) {
			setResult(null);
			return;
		}
		if (held.has(q)) {
			setResult(held.get(q) ?? null);
			return;
		}
		setResult(null);
		let live = true;
		const t = setTimeout(async () => {
			const r = await fetchLookup(q, "search", false, homes);
			held.set(q, r?.address ? r : null);
			if (live) setResult(r?.address ? r : null);
		}, PAUSE_MS);
		return () => {
			live = false;
			clearTimeout(t);
		};
	}, [q, asks, homes]);

	return result;
}
