/**
 * `/agents` — the agents a buyer can write to (phase1151), from the Messages
 * tab: its "Find an agent" while the tab is empty, its ＋ once it has rows
 * (`components/messages/AgentFinder.tsx`).
 */
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentFinder } from "../components/messages/AgentFinder";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../hooks/use-page-collapse";
import { colors } from "../theme/tokens";

const TITLE = "Agents on Percho";

export default function AgentsScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={TITLE}
				collapsed={collapsed}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{TITLE}
				</PageTitle>
				<View style={styles.gap} />
				<AgentFinder />
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20 },
	/** Under the large title, before the box. */
	gap: { height: 14 },
});
