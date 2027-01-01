/**
 * `useSearch` — debounced text search against `/api/mobile/search` (phase D).
 *
 * Under two useful characters nothing is fetched and `result` is null, so the
 * Search tab keeps showing the city list. Stale responses are dropped by
 * sequence number rather than AbortController: fetch aborts are fine, but a
 * dropped response is all the screen actually needs.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { searchUrl } from "../lib/api/base";
import { type SearchResult, parseSearchResult } from "../lib/search/search-dto";
import { trackUsage } from "../lib/usage/track";

const DEBOUNCE_MS = 350;
export const MIN_QUERY_LEN = 2;
/**
 * A request that has not answered by then is given up and asked once more
 * (phase748). On 2026-12-07 the database stalled for half an hour (phase746)
 * and a search the owner typed at 12:41 UTC never reached the server: with no
 * time limit and no second try it could only fail, "Couldn't reach search".
 */
const ANSWER_WITHIN_MS = 8_000;
const TRIES = 2;

async function fetchWithin(url: string): Promise<Response> {
	const abort = new AbortController();
	const t = setTimeout(() => abort.abort(), ANSWER_WITHIN_MS);
	try {
		return await fetch(url, { signal: abort.signal });
	} finally {
		clearTimeout(t);
	}
}

interface UseSearchResult {
	/** null until a query is long enough and has resolved at least once. */
	result: SearchResult | null;
	/** The words `result` answers: the ones before, until these are answered. */
	answers: string | null;
	loading: boolean;
	error: boolean;
	retry: () => void;
}

export function useSearch(query: string): UseSearchResult {
	const q = query.trim();
	const active = q.length >= MIN_QUERY_LEN;

	const [result, setResult] = useState<SearchResult | null>(null);
	const [answers, setAnswers] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const seq = useRef(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is the retry trigger, read nowhere else
	useEffect(() => {
		if (!active) {
			seq.current += 1;
			setResult(null);
			setAnswers(null);
			setLoading(false);
			setError(false);
			return;
		}
		const mine = ++seq.current;
		setLoading(true);
		setError(false);
		const t = setTimeout(async () => {
			try {
				let parsed: SearchResult | null = null;
				for (let tries = 1; parsed === null; tries++) {
					try {
						const res = await fetchWithin(searchUrl(q));
						if (!res.ok) throw new Error(`search ${res.status}`);
						parsed = parseSearchResult(await res.json());
					} catch (err) {
						if (tries >= TRIES || mine !== seq.current) throw err;
					}
				}
				if (mine !== seq.current) return;
				setResult(parsed);
				setAnswers(q);
				trackUsage({
					type: "search",
					q,
					cities: parsed.cities.length,
					communities: parsed.communities.length,
					listings: parsed.listings.length,
					schools: parsed.schools.length,
				});
				setLoading(false);
			} catch {
				if (mine !== seq.current) return;
				setError(true);
				setLoading(false);
			}
		}, DEBOUNCE_MS);
		return () => clearTimeout(t);
	}, [q, active, attempt]);

	const retry = useCallback(() => setAttempt((n) => n + 1), []);

	return { result, answers, loading, error, retry };
}
