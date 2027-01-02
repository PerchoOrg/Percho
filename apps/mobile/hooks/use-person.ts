/**
 * The page of the person behind a conversation (phase1662): drawn at once from
 * what the conversation it was opened from had last read, and read again each
 * time it is shown.
 */
import type { BuyerThreadPage } from "@percho/shared/messages";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import type { ClientDetail, Result } from "../lib/agent/api";

/** The conversations read since the app was opened, by account and id. */
export const openedClients = new Map<string, ClientDetail>();
export const openedThreads = new Map<string, BuyerThreadPage>();

export function usePerson<P>(
	opened: Map<string, P>,
	key: string,
	/** Kept stable by the caller. */
	fetch: () => Promise<Result<P>>,
) {
	const [page, setPage] = useState<P | null>(() => opened.get(key) ?? null);
	/** The newest request; an older one's answer is dropped. */
	const turn = useRef(0);
	/** What an act on them answered with. */
	const take = useCallback(
		(read: P) => {
			turn.current += 1;
			opened.set(key, read);
			setPage(read);
		},
		[opened, key],
	);
	const reload = useCallback(async () => {
		const mine = ++turn.current;
		const r = await fetch();
		if (r.ok && mine === turn.current) take(r.data);
	}, [fetch, take]);
	useFocusEffect(
		useCallback(() => {
			void reload();
		}, [reload]),
	);
	return { page, take, reload };
}
