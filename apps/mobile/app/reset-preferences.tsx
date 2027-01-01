/**
 * Reset preferences (phase1161) — a row on Settings opens it.
 *
 * It was the last row of the You tab's preferences, in red, with an alert
 * that counted what it would clear. Owner, 2026-12-23: 「reset prefernces -
 * 这个需要嘛？有别的推荐app有这个吗？」 — they do, two or three levels into
 * their settings, as a plain row and a page that says what happens — then
 * 「这个能藏的深一点吗」. So: You → Settings → here, and the button.
 *
 * The page is the recap spec §5.3 asks of a reset, so the button asks nothing
 * more. What it clears is `clearSignals` (`state/feed-session.ts`): the likes
 * and passes, the answers, what was shown. Saved is another store, and so is
 * "What matters to you" — neither is touched, and the page says so.
 */
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../components/Text";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import { haptics } from "../lib/haptics";
import { useFeedSession } from "../state/feed-session";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export default function ResetPreferences() {
	const insets = useSafeAreaInsets();
	const clearSignals = useFeedSession((s) => s.clearSignals);

	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} />
			<View style={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
				<PageTitle flush>Reset preferences</PageTitle>
				<Text style={[styles.say, styles.lead]}>
					Start your recommendations over. This clears:
				</Text>
				<View style={styles.item}>
					<Text style={styles.say}>•</Text>
					<Text style={[styles.say, styles.itemWords]}>
						Your likes and passes
					</Text>
				</View>
				<View style={styles.item}>
					<Text style={styles.say}>•</Text>
					<Text style={[styles.say, styles.itemWords]}>
						Your answers to questions
					</Text>
				</View>
				<View style={styles.item}>
					<Text style={styles.say}>•</Text>
					<Text style={[styles.say, styles.itemWords]}>
						What you have watched
					</Text>
				</View>
				<Text style={[styles.say, styles.after]}>
					Saved and What matters to you stay as they are.
				</Text>

				<Pressable
					style={({ pressed }) => [styles.cta, pressed && styles.down]}
					onPress={() => {
						clearSignals();
						router.back();
					}}
					onPressIn={() => haptics.press()}
					accessibilityRole="button"
				>
					<Text style={styles.ctaTxt}>Reset preferences</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { flex: 1, paddingHorizontal: 20 },
	say: { ...textStyles.body, lineHeight: 25, color: colors.ink },
	lead: { marginTop: 14, marginBottom: 6 },
	item: { flexDirection: "row", gap: 10, paddingLeft: 6 },
	itemWords: { flex: 1 },
	after: { marginTop: 6 },
	cta: {
		marginTop: 26,
		minHeight: 50,
		borderRadius: radii.pill,
		backgroundColor: colors.cta,
		alignItems: "center",
		justifyContent: "center",
	},
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	down: { opacity: 0.7 },
});
