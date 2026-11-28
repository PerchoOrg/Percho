/**
 * Where a Spotlight stands, as a small badge (phase426): the same four
 * states on the You tab's list and on the Spotlight's own page.
 */
import { StyleSheet, Text } from "react-native";
import type { FilmState } from "../../lib/agent/api";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const LOOK: Record<FilmState, { label: string; bg: string; ink: string }> = {
	needs_material: { label: "Draft", bg: colors.surface2, ink: colors.ink2 },
	checking: {
		label: "Percho is checking it",
		bg: explore.negBg,
		ink: explore.negInk,
	},
	live: { label: "Live", bg: explore.posBg, ink: explore.posInk },
	not_published: {
		label: "Not published",
		bg: colors.surface2,
		ink: colors.neg,
	},
};

export function StateBadge({ state }: { state: FilmState }) {
	const look = LOOK[state];
	return (
		<Text style={[styles.badge, { backgroundColor: look.bg, color: look.ink }]}>
			{look.label}
		</Text>
	);
}

const styles = StyleSheet.create({
	badge: {
		...textStyles.footnote,
		fontSize: 11,
		fontWeight: "600",
		overflow: "hidden",
		borderRadius: radii.pill,
		paddingHorizontal: 8,
		paddingVertical: 2,
	},
});
