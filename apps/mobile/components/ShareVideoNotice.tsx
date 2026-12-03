/**
 * "Preparing video… 40%" over whatever page the agent shared from
 * (phase592). Fetching a film's file takes from a few seconds to a minute;
 * the share sheet opens when it is on the phone. Not a Modal — the share
 * sheet could not be presented over one.
 */
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useShareVideo } from "../state/share-video";
import { colors, radii } from "../theme/tokens";

export function ShareVideoNotice() {
	const label = useShareVideo((s) => s.label);
	const insets = useSafeAreaInsets();
	if (!label) return null;
	return (
		<View
			pointerEvents="none"
			style={[styles.wrap, { bottom: insets.bottom + 96 }]}
		>
			<View style={styles.pill}>
				<ActivityIndicator color={colors.onBand} />
				<Text style={styles.text}>{label}</Text>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
	pill: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 12,
		paddingHorizontal: 18,
		borderRadius: radii.pill,
		backgroundColor: colors.band,
	},
	text: { color: colors.onBand, fontSize: 15, fontWeight: "600" },
});
