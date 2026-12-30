/**
 * Entry route — redirects into the tab group.
 *
 * A `Redirect` rather than a landing screen: the old index was a "Homes that fit
 * your vibe" splash with an "Open feed →" button, which put a tap between the
 * buyer and the only thing the app does. 05 §5.1 has no signup wall and no
 * splash gate, so the feed IS the landing surface.
 *
 * An agent's is Search, with the map up (phase1500; owner, 2026-12-30: 「对 agent
 * 显示地图是第一页面，对 buyer 显示 feed 是第一页面」, then 「做」 on
 * `/demos/agent-first-screen-v3`). Whether the phone is an agent's is read from
 * the card kept on it, a moment after launch and under the launch drawing; one
 * that cannot be read opens on the feed.
 */
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { useIsAgent } from "../hooks/use-is-agent";
import { useAgentStore } from "../state/agent";

/** A read of the phone's own storage that takes longer than this has failed. */
const READ_WITHIN_MS = 1500;

export default function Index() {
	const isAgent = useIsAgent();
	const [read, setRead] = useState(() => useAgentStore.persist.hasHydrated());
	useEffect(() => {
		if (useAgentStore.persist.hasHydrated()) setRead(true);
		const stop = useAgentStore.persist.onFinishHydration(() => setRead(true));
		const t = setTimeout(() => setRead(true), READ_WITHIN_MS);
		return () => {
			stop();
			clearTimeout(t);
		};
	}, []);
	if (!read) return null;
	return <Redirect href={isAgent ? "/search" : "/feed"} />;
}
