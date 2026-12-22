/**
 * ActionDock (phase119 spec §3.10) — "Request a tour", pinned to the page foot
 * over a gradient fade (no hard edge). Event emission is the screen's job.
 *
 * It held ✕ ("not for me", which left the page) and a save beside the button
 * until phase1083: the title bar already has Back and save, and the owner
 * (2026-12-20, 「全部按照推荐的做」 on `/demos/app-subtraction-v1`) took the
 * repeats off. The button has the dock's whole width.
 */
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, View } from "react-native";
import { explore, fonts, radii } from "../../../theme/tokens";
import { Text } from "../../Text";

export interface ActionDockProps {
	bottomInset: number;
	onTour: () => void;
}

/** The page bg with alpha ramps for the dock's fade. */
const FADE_FROM = "rgba(246,241,232,0)";

export function ActionDock(props: ActionDockProps) {
	const { bottomInset, onTour } = props;
	return (
		<View style={styles.wrap} pointerEvents="box-none">
			<LinearGradient
				colors={[FADE_FROM, explore.bg]}
				locations={[0, 0.55]}
				style={StyleSheet.absoluteFill}
				pointerEvents="none"
			/>
			<View style={[styles.row, { paddingBottom: bottomInset + 6 }]}>
				<Pressable onPress={onTour} style={styles.primary}>
					<Text style={styles.primaryLabel}>Request a tour</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 9 },
	row: {
		flexDirection: "row",
		paddingHorizontal: 14,
		paddingTop: 12,
	},
	primary: {
		flex: 1,
		height: 50,
		borderRadius: radii.pill,
		backgroundColor: explore.brand,
		alignItems: "center",
		justifyContent: "center",
	},
	primaryLabel: {
		fontSize: 15,
		fontWeight: "600",
		color: explore.surface,
		fontFamily: fonts.ui,
	},
});
