/**
 * Where a Spotlight stands, as a small badge (phase426; labels phase439):
 * the same four states on the You tab's list and on the Spotlight's page.
 */
import { StyleSheet, Text } from "react-native";
import type { FilmState } from "../../lib/agent/api";
import { STATE_LABEL } from "../../lib/agent/words";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const LOOK: Record<FilmState, { label: string; bg: string; ink: string }> = {
	needs_material: {
		label: STATE_LABEL.needs_material,
		bg: colors.surface2,
		ink: colors.ink2,
	},
	checking: {
		label: STATE_LABEL.checking,
		bg: explore.negBg,
		ink: explore.negInk,
	},
	live: { label: STATE_LABEL.live, bg: explore.posBg, ink: explore.posInk },
	not_published: {
		label: STATE_LABEL.not_published,
		bg: colors.surface2,
		ink: colors.neg,
	},
	off: { label: STATE_LABEL.off, bg: colors.surface2, ink: colors.ink3 },
};

export function StateBadge({ state }: { state: FilmState }) {
	// A state this build does not know (a newer server) reads as a draft's
	// grey rather than crashing the list.
	const look = LOOK[state] ?? LOOK.needs_material;
	return (
		<Text style={[styles.badge, { backgroundColor: look.bg, color: look.ink }]}>
			{look.label}
		</Text>
	);
}

const styles = StyleSheet.create({
	badge: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		overflow: "hidden",
		borderRadius: radii.pill,
		paddingHorizontal: 8,
		paddingVertical: 2,
	},
});
