/**
 * Root layout. A `Stack` above the `(tabs)` group, so a future detail screen
 * (task 2's listing, task 3's community) pushes OVER the tab bar rather than
 * inside a tab.
 *
 * `SafeAreaProvider` is required here, not optional: `TabBar` reads
 * `useSafeAreaInsets()` to sit above the home indicator (§0.6 #6), and without a
 * provider those insets read 0 and the bar renders under the indicator on every
 * notched device.
 */
import { useFonts } from "expo-font";
import { Stack, router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AgentSharePanel } from "../components/AgentSharePanel";
import { LaunchAnimation } from "../components/LaunchAnimation";
import { MenuSheet } from "../components/MenuSheet";
import { GuardedScreen } from "../components/PageGuard";
import { RoleGate } from "../components/RoleGate";
import { ShareVideoNotice } from "../components/ShareVideoNotice";
import { TAB_BAR_FONT, TAB_BAR_FONT_FILL } from "../components/TabBarIconFont";
import { ICON_FONT, OUTLINE_FONT } from "../components/cards/redline/icon-font";
import { createEventsTransport } from "../lib/events-transport";
import { useBlurWhenKeyboardHides } from "../lib/keyboard-blur";
import { registerPushIfAllowed, routeNotifications } from "../lib/push/device";
import { holdSplash, releaseSplash } from "../lib/splash-gate";
import { startSeamlessUpdates } from "../lib/updates/seamless";
import { installErrorReports } from "../lib/usage/errors";
import { startUsageLifecycle } from "../lib/usage/lifecycle";
import { installRequestTiming, noteScreen } from "../lib/usage/timing";
import { trackUsage } from "../lib/usage/track";
import { initAuth, useAuthStore } from "../state/auth";
// The buyer's language, known before the first screen is drawn (phase1123).
import "../lib/lang/device";
// Loaded for its subscriptions: a signed-in buyer's taste follows the account.
import "../state/taste-sync";
import { shouldAutoDrain, useEventQueue } from "../state/event-queue";
import { uploadsReady, useUploadsStore } from "../state/uploads";
// For its subscription: the Saved tab's rows are fetched as soon as the saved
// list is known, not when the tab is first opened (phase465).
import "../state/saved-rows";
// Loaded for its subscription: the agents' lists this phone opened with no
// account are the account's as soon as there is one (phase1643).
import "../state/phone-picks";

import { DM_SERIF_FONT } from "../theme/fonts";
import { colors } from "../theme/tokens";

/** Queue depth that triggers an opportunistic mid-session drain. */
const DRAIN_THRESHOLD = 20;

// The native launch screen stays until the launch animation has taken over — see `lib/splash-gate.ts`.
holdSplash();

// Before the first screen: what breaks on a phone is filed (phase1614).
installErrorReports();

export default function RootLayout() {
	useBlurWhenKeyboardHides();
	/**
	 * The card icon fonts — Phosphor Fill (main set, see `icon-font.ts`) plus
	 * the outline weight the trade-off card uses, plus BOTH TabBar weights —
	 * its active tab draws the fill glyph under the outline one (duotone), so a
	 * missing fill font would silently flatten the active state (see
	 * `TabBarIconFont.ts`).
	 *
	 * Gated: an unloaded icon font renders PUA codepoints through the system
	 * fallback — a visible tofu/"?" glyph in the trade-off discs and the tab
	 * bar until the first re-render swaps them in (owner report 2026-08-18:
	 * "点一下才切换成正常的icon"). The fonts are tiny (~2–8 KB each) and
	 * bundled, so the gate is a single frame; the tree behind it does not
	 * mount until the glyphs are actually drawable.
	 */
	// Auth session restore + the saved-list sync it triggers (`state/saved.ts`).
	// Before the font gate on purpose: the session read can run while fonts load.
	useEffect(() => {
		initAuth();
	}, []);

	// Telemetry stops being a no-op (phase C): install the real transport,
	// drain whatever survived the last session, and drain again whenever the
	// queue builds up. The feed's reconnect handler still drains on
	// network-return; this threshold covers long browse sessions in between.
	useEffect(() => {
		const q = useEventQueue.getState();
		q.setTransport(createEventsTransport());
		void q.drain();
		return useEventQueue.subscribe((s, prev) => {
			if (shouldAutoDrain(s, prev, DRAIN_THRESHOLD)) void s.drain();
		});
	}, []);

	// App open / put away, as events (phase586).
	useEffect(() => startUsageLifecycle(), []);

	// Every call to the API is timed from here on (phase1054).
	useEffect(() => installRequestTiming(), []);

	// A Spotlight's photos and videos the last launch did not finish sending
	// (phase653): taken up again once it is known who is signed in.
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	useEffect(() => {
		if (!userId) return;
		void uploadsReady().then(() => useUploadsStore.getState().resumeAll());
	}, [userId]);

	// The phone's push token, again for whoever is signed in, when they have
	// allowed notifications (phase945). Asking is left to the moments in
	// `lib/push/device.ts`.
	useEffect(() => {
		if (userId) void registerPushIfAllowed();
	}, [userId]);

	const [fontsLoaded, fontsError] = useFonts({
		[ICON_FONT]: require("../assets/fonts/PerchoIcons.ttf"),
		[OUTLINE_FONT]: require("../assets/fonts/PerchoIconsOutline.ttf"),
		[TAB_BAR_FONT]: require("../assets/fonts/TabBarIcons.ttf"),
		[TAB_BAR_FONT_FILL]: require("../assets/fonts/TabBarIconsFill.ttf"),
		[DM_SERIF_FONT]: require("../assets/fonts/DMSerifDisplay-Regular.ttf"),
	});

	// Only the feed makes the launch animation wait for a first card. A shared
	// link opens on its own page, where there is none to wait for.
	const pathname = usePathname();
	const ready = fontsLoaded || !!fontsError;

	// A new version is taken as the app starts, by the launch layer below, and
	// when it is come back to (phase1654, phase1655).
	const path = useRef(pathname);
	path.current = pathname;
	const where = useCallback(() => path.current, []);
	useEffect(() => startSeamlessUpdates(where), [where]);

	useEffect(() => {
		if (ready && pathname !== "/" && pathname !== "/feed") releaseSplash();
	}, [ready, pathname]);

	// A tapped notification opens its screen, the one that started the app
	// included (phase945) — once the stack is there to push onto.
	useEffect(() => {
		if (!ready) return;
		let stop: (() => void) | null = null;
		let left = false;
		void routeNotifications((href) => router.push(href)).then((s) => {
			if (left) s();
			else stop = s;
		});
		return () => {
			left = true;
			stop?.();
		};
	}, [ready]);

	// Every page the buyer lands on (phase586).
	useEffect(() => {
		if (!ready) return;
		noteScreen(pathname);
		trackUsage({ type: "screen_view", path: pathname });
	}, [ready, pathname]);

	// Font load failure must NOT white-screen the app — fall through and let
	// the system fallback render (a few tofu glyphs beat a dead app).
	//
	// One tree for both states: the launch layer has to stay MOUNTED across the
	// font gate, or its drawing would start over when the fonts land.
	return (
		<GestureHandlerRootView style={{ flex: 1 }}>
			{ready ? (
				<SafeAreaProvider>
					<StatusBar style="dark" />
					<Stack
						screenOptions={{ headerShown: false }}
						screenLayout={GuardedScreen}
					>
						{/* The message sheet, over the page it was opened from (phase1137). */}
						<Stack.Screen
							name="ask"
							options={{
								presentation: "transparentModal",
								animation: "fade",
							}}
						/>
					</Stack>
					<RoleGate />
					<ShareVideoNotice />
					<AgentSharePanel />
					<MenuSheet />
				</SafeAreaProvider>
			) : (
				<View style={{ flex: 1, backgroundColor: colors.bg }} />
			)}
			<LaunchAnimation path={where} />
		</GestureHandlerRootView>
	);
}
