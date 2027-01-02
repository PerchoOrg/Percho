/**
 * The foot of an Explore page an agent opened from where they choose
 * (phase1676, `lib/agent/look.ts`): Select this home, or Remove once it is
 * picked. Either goes back to the list, where the next one is. Nothing on a
 * page opened any other way.
 *
 * English, as every agent's screen is.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Choice, choiceFor } from "../../../lib/agent/look";
import { colors } from "../../../theme/tokens";
import { ui } from "./flow-ui";

/** What this page was opened to choose; null when it was not. */
export function useChoice(): Choice | null {
	const { pick } = useLocalSearchParams<{ pick?: string }>();
	// As it was handed over: another page may be opened over this one.
	const [choice] = useState(() => choiceFor(pick));
	return choice;
}

export function PickFoot({
	choice: { what, on, full, toggle },
}: {
	choice: Choice;
}) {
	const insets = useSafeAreaInsets();
	const blocked = full !== undefined;
	return (
		<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
			<Pressable
				style={[ui.cta, on && styles.remove, blocked && styles.full]}
				onPress={() => {
					toggle();
					router.back();
				}}
				disabled={blocked}
				accessibilityRole="button"
			>
				<Text
					style={[ui.ctaTxt, on && styles.removeTxt, blocked && styles.fullTxt]}
				>
					{on
						? "Remove"
						: blocked
							? `${full} of ${full} selected`
							: `Select this ${what}`}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	remove: {
		backgroundColor: colors.bg,
		borderWidth: 1.5,
		borderColor: colors.accent,
	},
	removeTxt: { color: colors.accent },
	full: { backgroundColor: colors.surface2 },
	fullTxt: { color: colors.ink3 },
});
