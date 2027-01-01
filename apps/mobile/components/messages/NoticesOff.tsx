/**
 * "Notifications are off. You won't hear when Grace writes. · Turn on", over a
 * conversation (phase1636, `/demos/picks-who-opened-v2` part 1; owner,
 * 2026-12-31: 「接收到的人在 App 里收到一个推送 notification」): a phone that was
 * never asked, or said no, is told of nothing, and until then nothing in the
 * app said so. Both sides have it: the agent is told of a shortlist the same
 * way. Gone as soon as they are on; a build that cannot be pushed to shows
 * nothing.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Pressable, StyleSheet, View } from "react-native";
import { type PushState, askForPush, pushState } from "../../lib/push/device";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export function NoticesOff({ name }: { name: string }) {
	const [state, setState] = useState<PushState | null>(null);
	const read = useCallback(() => void pushState().then(setState), []);
	useFocusEffect(read);
	// Back from Settings, where they may have been turned on.
	useEffect(() => {
		const sub = AppState.addEventListener("change", (s) => {
			if (s === "active") read();
		});
		return () => sub.remove();
	}, [read]);
	if (state !== "ask" && state !== "off") return null;
	const turnOn = async () => {
		// The system asks once; after a "no" it is changed in Settings alone.
		if (state === "off") await Linking.openSettings().catch(() => {});
		else await askForPush();
		read();
	};
	return (
		<View style={styles.band}>
			<Text
				style={styles.line}
			>{`Notifications are off. You won't hear when ${name} writes.`}</Text>
			<Pressable
				onPress={() => void turnOn()}
				hitSlop={12}
				accessibilityRole="button"
			>
				<Text style={styles.on}>Turn on</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	band: {
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		backgroundColor: colors.surface2,
		borderRadius: radii.tile,
		marginHorizontal: 16,
		marginTop: 10,
		paddingHorizontal: 14,
		paddingVertical: 11,
	},
	line: { ...textStyles.footnote, color: colors.ink2, flex: 1 },
	on: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
});
