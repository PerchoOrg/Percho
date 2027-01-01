/**
 * The mark for Directions (phase1605): the road sign's turning arrow in a
 * small disc — white on a community's name band, the pale green after a
 * home's address. One mark on both pages (owner, 2026-12-31: A and A on
 * `/demos/directions-v1`).
 */
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors, explore } from "../theme/tokens";

export function DirectionsDisc({ on }: { on: "band" | "page" }) {
	const line = {
		stroke: colors.accent,
		strokeWidth: 2,
		strokeLinecap: "round" as const,
		strokeLinejoin: "round" as const,
		fill: "none",
	};
	return (
		<View style={[styles.disc, on === "page" && styles.onPage]}>
			<Svg width={18} height={18} viewBox="0 0 24 24">
				<Path
					{...line}
					d="M2.9 10.6a2 2 0 0 0 0 2.8l7.7 7.7a2 2 0 0 0 2.8 0l7.7-7.7a2 2 0 0 0 0-2.8l-7.7-7.7a2 2 0 0 0-2.8 0z"
				/>
				<Path
					{...line}
					d="M8.5 15.2v-2.4a2 2 0 0 1 2-2h5M13.2 8.3l2.5 2.5-2.5 2.5"
				/>
			</Svg>
		</View>
	);
}

const styles = StyleSheet.create({
	disc: {
		width: 28,
		height: 28,
		borderRadius: 14,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.onBand,
	},
	/** Taller than the address, and the lines round it stay where they were. */
	onPage: { backgroundColor: explore.posBg, marginVertical: -5 },
});
