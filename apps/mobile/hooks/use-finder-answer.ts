/**
 * Asks the server which communities pass the finder's conditions (phase780)
 * — see `lib/search/finder-answer.ts`.
 *
 * Null until it answers, when nothing is chosen (everything passes), when
 * Where names a metro area the server cannot place a community in, and
 * when it cannot be reached: the caller then reads the conditions itself.
 * An answer is kept for the session, so going back to conditions already
 * asked is instant.
 */
import {
	type FinderFilters,
	type FinderKind,
	finderQuery,
	serverReads,
} from "@percho/shared/finder";
import { useEffect, useState } from "react";
import { finderUrl } from "../lib/api/base";
import { parseFinderAnswer } from "../lib/search/finder-answer";

/** Past this the phone's own answer is the answer. */
const TIMEOUT_MS = 8_000;

const answers = new Map<string, ReadonlySet<string>>();

export function useFinderAnswer(
	filters: FinderFilters,
	kind: FinderKind,
	stage: number,
): ReadonlySet<string> | null {
	const conditions = serverReads(filters.where)
		? finderQuery(filters, kind)
		: "";
	const query = conditions ? `${conditions}&stage=${stage}` : "";
	const [, setAnswered] = useState(0);

	useEffect(() => {
		if (!query || answers.has(query)) return;
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
		fetch(finderUrl(query), { signal: controller.signal })
			.then((res) => (res.ok ? res.json() : null))
			.then((body: unknown) => {
				const found = parseFinderAnswer(body);
				if (!found) return;
				answers.set(query, found);
				setAnswered((n) => n + 1);
			})
			// Offline, slow or aborted: the phone's own reading stands.
			.catch(() => {})
			.finally(() => clearTimeout(timer));
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [query]);

	return query ? (answers.get(query) ?? null) : null;
}
