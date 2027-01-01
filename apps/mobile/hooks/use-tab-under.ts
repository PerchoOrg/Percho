/**
 * A page that a link started the app on has nothing under it: Back and the
 * swipe from the edge did nothing, and no tab was in sight (phase1646: a
 * client who opened an agent's Community Picks from a text was shut in there).
 * This puts the tab that lists the page under it, once `ready` — when who is
 * holding the phone is known.
 *
 * Returns Back for the page's own button, which works before that too.
 */
import { router, useNavigation } from "expo-router";
import {
	CommonActions,
	type NavigationState,
	type PartialState,
} from "expo-router/react-navigation";
import { useCallback, useEffect } from "react";

type Under = PartialState<NavigationState>;

export function useTabUnder(
	tab: "messages" | "agent",
	ready: boolean,
): () => void {
	const navigation = useNavigation();
	useEffect(() => {
		if (!ready || router.canGoBack()) return;
		navigation.dispatch((now) => {
			const tabs = { name: "(tabs)", state: { routes: [{ name: tab }] } };
			const routes = [tabs, ...now.routes] as Under["routes"];
			return CommonActions.reset({ index: now.routes.length, routes });
		});
	}, [navigation, tab, ready]);
	return useCallback(() => {
		if (router.canGoBack()) router.back();
		else router.replace(`/(tabs)/${tab}`);
	}, [tab]);
}
