/**
 * `/welcome` — "agent or buyer?", asked once after sign-in (phase506; the
 * rule is in `lib/agent/role-ask.ts`, the push in `components/RoleGate.tsx`).
 *
 * Two answers and no way round them: an agent goes straight on to their card
 * (`/agent/join`, which leads to their first Spotlight); a buyer goes back to
 * where they were. The You tab's "I'm an agent" row stays for a change of mind.
 */
import { Stack, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SPOTLIGHT } from "../lib/agent/words";
import { useAuthStore } from "../state/auth";
import { useRoleAsk } from "../state/role-ask";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export default function WelcomeScreen() {
	const insets = useSafeAreaInsets();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);

	const mark = useRoleAsk((s) => s.mark);

	const answer = (agent: boolean) => {
		if (userId) mark(userId);
		if (agent) router.replace("/agent/join");
		else router.back();
	};

	return (
		<View
			style={[
				styles.screen,
				{ paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 },
			]}
		>
			<Stack.Screen options={{ gestureEnabled: false }} />
			<Text style={styles.title}>Welcome to Percho</Text>
			<Text style={styles.sub}>
				One question, so we show you the right things.
			</Text>

			<Pressable
				style={styles.choice}
				onPress={() => answer(true)}
				accessibilityRole="button"
			>
				<Text style={styles.choiceTitle}>I’m a real estate agent</Text>
				<Text style={styles.choiceSub}>
					Make a {SPOTLIGHT.full} with your name on it
				</Text>
			</Pressable>
			<Pressable
				style={styles.choice}
				onPress={() => answer(false)}
				accessibilityRole="button"
			>
				<Text style={styles.choiceTitle}>I’m looking for a home</Text>
				<Text style={styles.choiceSub}>
					Find the neighborhoods that fit you
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24 },
	title: { ...textStyles.title1, color: colors.ink },
	sub: {
		...textStyles.body,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 32,
	},
	choice: {
		borderWidth: 1.5,
		borderColor: colors.accent,
		borderRadius: radii.btn,
		paddingHorizontal: 18,
		paddingVertical: 18,
		marginBottom: 14,
	},
	choiceTitle: { ...textStyles.headline, color: colors.accent },
	choiceSub: { ...textStyles.footnote, color: colors.ink2, marginTop: 4 },
});
