/**
 * The 4-tab shell (§0.6 #6 / 05 §5.1). Feed is the landing tab.
 *
 * `TabBar` is task-0's presentational component and has had no consumer until
 * now, so it is driven here rather than replaced by Expo Router's own tab bar:
 * §0.6 pins the bar's geometry (62pt + home-indicator inset, hairline top
 * border, active = full ink) and the built-in bar does not express that without
 * being restyled into the same component anyway.
 *
 * `Tabs` still owns navigation, so each tab keeps its own nav stack and the
 * feed's `activeIndex` survives a push to a detail screen and back (§1.9).
 *
 * An agent's bar has a fifth tab, Agent (phase890, `hooks/use-bar-tabs.ts`).
 * Its screen is registered for everyone — a buyer's bar never names it, and
 * the screen sends anyone who is not an agent to You. The agent's card and
 * lists are read here once a session is known, so the bar does not wait for
 * the You tab to be opened — and so are the Community Picks sent to a buyer,
 * so You has them when it opens (phase944).
 */
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { AppState, View } from "react-native";
import { TabBar } from "../../components/TabBar";
import { NewHomesBanner } from "../../components/agent/NewHomesBanner";
import { useBarTabs } from "../../hooks/use-bar-tabs";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useBuyerPicksStore } from "../../state/buyer-picks";
import { useTutorialStore } from "../../state/tutorial";

export default function TabsLayout() {
	// The feed's tutorial dims the bar and lights the tab it is about.
	const spot = useTutorialStore((s) => s.barSpot);
	const { tabs, badges } = useBarTabs();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const authKnown = useAuthStore((s) => s.hydrated);
	const loadAgent = useAgentStore((s) => s.load);
	const loadPicks = useBuyerPicksStore((s) => s.load);
	const clearPicks = useBuyerPicksStore((s) => s.clear);
	useEffect(() => {
		if (!userId) {
			// Signed out — not merely not read yet: nothing of theirs stays.
			if (authKnown) clearPicks();
			return;
		}
		void loadAgent(userId);
		void loadPicks(userId);
		// Back to the front: read the lists again, so new homes are counted
		// and the banner can say so (phase894).
		const sub = AppState.addEventListener("change", (state) => {
			if (state === "active") void loadAgent(userId);
		});
		return () => sub.remove();
	}, [userId, authKnown, loadAgent, loadPicks, clearPicks]);
	return (
		<View style={{ flex: 1 }}>
			<Tabs
				screenOptions={{ headerShown: false }}
				tabBar={({ state, navigation }) => (
					<TabBar
						tabs={tabs}
						badges={badges}
						activeKey={state.routeNames[state.index] ?? "feed"}
						onSelect={(key) => navigation.navigate(key)}
						spot={spot}
					/>
				)}
			>
				{/* Order fixes the bar order, so it must match the tab lists. */}
				<Tabs.Screen name="feed" />
				<Tabs.Screen name="search" />
				<Tabs.Screen name="saved" />
				<Tabs.Screen name="agent" />
				<Tabs.Screen name="you" />
			</Tabs>
			<NewHomesBanner />
		</View>
	);
}
