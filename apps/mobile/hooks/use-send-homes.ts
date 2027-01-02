/**
 * `useSendHomes` — what an agent chooses homes to send from (phase1668): every
 * home there is to send, and, a moment later, what Filters ask of each
 * (`homesAmong`). The list waits for the first alone.
 */
import { type LiveHomes, withParts } from "@percho/shared/finder-homes";
import type { ClientHome } from "@percho/shared/messages";
import { useEffect, useMemo, useState } from "react";
import { getAllHomes, getHomesToSearch } from "../lib/agent/api";
import { type HomesAmong, homesAmong } from "../lib/agent/home-search";
import { namedPlaces } from "../lib/search/where-places";
import { useFunnelStore } from "../state/funnel";
import { askHomes } from "../state/live-homes";
import { useFeedPool } from "./use-feed-pool";

export interface SendHomes {
	/** As the server orders them; null until read. */
	homes: readonly ClientHome[] | null;
	/** The same as Filters read them; null until what they ask is in. */
	among: HomesAmong | null;
	/** One of the two did not load. */
	failed: boolean;
	retry: () => void;
}

/** `client`: their key, for where their lists and hearts are; none in a conversation with an agent. */
export function useSendHomes(client: string | undefined): SendHomes {
	const stage = useFunnelStore((s) => s.stage);
	const { pool, offline, retry } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});
	const [homes, setHomes] = useState<ClientHome[] | null>(null);
	const [facts, setFacts] = useState<LiveHomes | null>(null);
	const [missed, setMissed] = useState(false);
	const [tries, setTries] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `tries` asks again
	useEffect(() => {
		let live = true;
		setMissed(false);
		void (client ? getHomesToSearch(client) : getAllHomes()).then((r) => {
			if (!live) return;
			if (r.ok) setHomes(r.data.homes);
			else setMissed(true);
		});
		askHomes(true).then(
			({ read }) => live && setFacts(read.places),
			(err: unknown) => {
				console.warn("[send homes] read failed", err);
				if (live) setMissed(true);
			},
		);
		return () => {
			live = false;
		};
	}, [client, tries]);

	const communities = useMemo(
		() => withParts(namedPlaces(pool.communities, pool.areas)),
		[pool],
	);
	const now = useMemo(() => Date.now(), []);
	const among = useMemo(
		() =>
			homes && facts && communities.length > 0
				? homesAmong(homes, facts, communities, now)
				: null,
		[homes, facts, communities, now],
	);

	return {
		homes,
		among,
		failed: missed || (offline && communities.length === 0),
		retry: () => {
			if (missed) setTries((n) => n + 1);
			if (communities.length === 0) retry();
		},
	};
}
