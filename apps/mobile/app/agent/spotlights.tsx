/**
 * My Spotlights (phase1148; `/demos/messages-tab-v3` screen 4) — every
 * Spotlight the agent has made, each with its state: a banner the page's
 * width since phase1151 (`SpotlightBanner`; three upright covers across
 * until then). The ＋ starts a new one.
 *
 * A page of this name went in phase1083, when it held the same films as the
 * row of covers at the Agent tab's foot. That row is what went this time
 * (owner 2026-12-22: 「community picks /my spotlights 并且右上角有个加号（子页面
 * 也要加号）」); the films are here, and the dashed "New spotlight" tile that
 * led the row is this page's ＋.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PLUS_PAGE, PlusButton } from "../../components/agent/PlusButton";
import { SpotlightBanner } from "../../components/agent/SpotlightBanner";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const EDGE = 20;

export default function MySpotlightsScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const films = useAgentStore((s) => s.films);
	const userId = useAgentStore((s) => s.userId);
	const load = useAgentStore((s) => s.load);
	// Asked each time the page is shown: a Spotlight's state moves on the
	// server while the app is elsewhere.
	useFocusEffect(
		useCallback(() => {
			if (userId) void load(userId);
		}, [userId, load]),
	);
	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={SPOTLIGHT.mine}
				collapsed={collapsed}
				right={
					<PlusButton
						size={PLUS_PAGE}
						onPress={() => router.push("/agent/new")}
						accessibilityLabel={SPOTLIGHT.create}
					/>
				}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{SPOTLIGHT.mine}
				</PageTitle>
				{films.length > 0 ? (
					<View style={styles.list}>
						{films.map((f) => (
							<SpotlightBanner key={f.id} film={f} />
						))}
					</View>
				) : (
					<Text style={styles.empty}>
						Your own tour of a neighborhood, with you in it, to share anywhere.
						Tap ＋ to make one.
					</Text>
				)}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: EDGE },
	list: { gap: 12, marginTop: 14 },
	empty: { ...textStyles.footnote, color: colors.ink2, marginTop: 14 },
});
