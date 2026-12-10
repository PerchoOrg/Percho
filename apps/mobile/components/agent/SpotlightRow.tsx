/**
 * One Spotlight as a list row (phase426's You tab row, moved here in
 * phase890 for the Agent tab's See all page): the picture, the whole name
 * (smaller when long, never cut) and the state — nothing else (owner
 * 2026-11-29: 「就显示状态」, 「名字要写全 太长字可以小一点」).
 */
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { FilmListItem } from "../../lib/agent/api";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { StateBadge } from "./StateBadge";

export function SpotlightRow({
	film,
	first,
}: { film: FilmListItem; first?: boolean }) {
	return (
		<Pressable
			style={[styles.row, first && styles.first]}
			onPress={() =>
				router.push({ pathname: "/agent/[id]", params: { id: film.id } })
			}
			accessibilityRole="button"
		>
			<View style={styles.thumb}>
				{film.coverUrl ? (
					<Image
						source={{ uri: film.coverUrl }}
						style={StyleSheet.absoluteFill}
					/>
				) : null}
			</View>
			<View style={styles.text}>
				<Text
					style={[
						styles.name,
						film.community.name.length > 22 && styles.nameLong,
					]}
					numberOfLines={3}
				>
					{film.community.name}
				</Text>
				{/* Someone else's, listed for the super admin (phase475). */}
				{film.agentName ? (
					<Text style={styles.sub} numberOfLines={1}>
						{film.agentName}
					</Text>
				) : null}
			</View>
			<StateBadge state={film.line.state} />
			<Text style={styles.chevron}>›</Text>
		</Pressable>
	);
}

/**
 * One Spotlight as a tall cover in the Agent tab's row: the picture, the
 * state over its foot, the name under it.
 */
export function SpotlightTile({ film }: { film: FilmListItem }) {
	return (
		<Pressable
			style={styles.tile}
			onPress={() =>
				router.push({ pathname: "/agent/[id]", params: { id: film.id } })
			}
			accessibilityRole="button"
			accessibilityLabel={film.community.name}
		>
			<View style={styles.cover}>
				{film.coverUrl ? (
					<Image
						source={{ uri: film.coverUrl }}
						style={StyleSheet.absoluteFill}
					/>
				) : null}
				<View style={styles.badge}>
					<StateBadge state={film.line.state} />
				</View>
			</View>
			<Text style={styles.tileName} numberOfLines={2}>
				{film.community.name}
			</Text>
		</Pressable>
	);
}

export const TILE_WIDTH = 104;

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	first: { borderTopWidth: 0 },
	thumb: {
		width: 52,
		height: 70,
		borderRadius: 9,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	nameLong: { fontSize: 15, lineHeight: 20 },
	sub: { ...textStyles.footnote, color: colors.ink2 },
	chevron: { fontSize: 26, lineHeight: 28, color: colors.ink3 },
	tile: { width: TILE_WIDTH },
	cover: {
		width: TILE_WIDTH,
		height: Math.round(TILE_WIDTH * 1.36),
		borderRadius: 12,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	badge: { position: "absolute", left: 6, bottom: 6 },
	tileName: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 5,
	},
});
