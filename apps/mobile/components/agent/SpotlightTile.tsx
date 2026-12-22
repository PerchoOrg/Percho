/**
 * One Spotlight as a tall cover: the picture, the state over its top left
 * corner, the name under it. A row of them was on the Agent tab (phase900);
 * since phase1148 they are the grid of My Spotlights
 * (`app/agent/spotlights.tsx`), three across.
 */
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { FilmListItem } from "../../lib/agent/api";
import { STATE_LABEL } from "../../lib/agent/words";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function SpotlightTile({
	film,
	width,
}: {
	film: FilmListItem;
	width: number;
}) {
	return (
		<Pressable
			style={{ width }}
			onPress={() =>
				router.push({ pathname: "/agent/[id]", params: { id: film.id } })
			}
			accessibilityRole="button"
			accessibilityLabel={film.community.name}
		>
			<View
				style={[styles.cover, { width, height: Math.round(width * RATIO) }]}
			>
				{film.coverUrl ? (
					<Image
						source={{ uri: film.coverUrl }}
						style={StyleSheet.absoluteFill}
					/>
				) : null}
				{/* A small label of its own at the top left (phase900): the list's
				    StateBadge over the picture's foot read as a smudge on the phone. */}
				<Text
					style={[
						styles.tileState,
						film.line.state === "live" && styles.tileLive,
					]}
				>
					{STATE_LABEL[film.line.state] ?? STATE_LABEL.needs_material}
				</Text>
			</View>
			<Text style={styles.tileName} numberOfLines={2}>
				{film.community.name}
			</Text>
		</Pressable>
	);
}

/** A cover's height for its width. */
const RATIO = 1.36;

const styles = StyleSheet.create({
	cover: {
		borderRadius: 12,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	tileState: {
		position: "absolute",
		left: 6,
		top: 6,
		backgroundColor: colors.bg,
		color: colors.ink2,
		fontSize: 11,
		fontWeight: "700",
		borderRadius: 6,
		paddingHorizontal: 6,
		paddingVertical: 1,
		overflow: "hidden",
	},
	tileLive: { color: colors.accent },
	tileName: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 5,
	},
});
