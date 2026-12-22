/**
 * `/agents` — the agents a buyer can write to (phase1151), from the ＋ of a
 * Messages tab that already has rows. The same finder an empty tab shows
 * (`components/messages/AgentFinder.tsx`).
 */
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentFinder } from "../components/messages/AgentFinder";
import { PageBar } from "../components/page-bar/PageBar";
import { colors } from "../theme/tokens";

export default function AgentsScreen() {
	const insets = useSafeAreaInsets();
	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} />
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				keyboardShouldPersistTaps="handled"
			>
				<AgentFinder />
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20, paddingTop: 8 },
});
