/**
 * One Spotlight as a banner the page's width (phase1151; owner 2026-12-22:
 * 「my spotlights 进去默认用横屏的 更沉浸」, then 「做」 on
 * `/demos/messages-tab-v6`, b): its picture, the state at the top left, its
 * name over the picture's foot. Three small upright covers stood across the
 * page until then (phase1148).
 */
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text } from "react-native";
import type { FilmListItem } from "../../lib/agent/api";
import { STATE_LABEL } from "../../lib/agent/words";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export const BANNER_HEIGHT = 196;

export function SpotlightBanner({ film }: { film: FilmListItem }) {
	return (
		<Pressable
			style={({ pressed }) => [styles.banner, pressed && styles.down]}
			onPress={() =>
				router.push({ pathname: "/agent/[id]", params: { id: film.id } })
			}
			accessibilityRole="button"
			accessibilityLabel={film.community.name}
		>
			{film.coverUrl ? (
				<Image
					resizeMethod="resize"
					source={{ uri: film.coverUrl }}
					style={StyleSheet.absoluteFill}
				/>
			) : null}
			<LinearGradient
				colors={[colors.cardGradFrom, colors.cardGradTo]}
				style={styles.shade}
				pointerEvents="none"
			/>
			<Text style={[styles.state, film.line.state === "live" && styles.live]}>
				{STATE_LABEL[film.line.state] ?? STATE_LABEL.needs_material}
			</Text>
			<Text style={styles.name} numberOfLines={1}>
				{film.community.name}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	banner: {
		height: BANNER_HEIGHT,
		borderRadius: 18,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	down: { opacity: 0.9 },
	shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 86 },
	state: {
		position: "absolute",
		left: 10,
		top: 10,
		backgroundColor: colors.bg,
		color: colors.ink2,
		fontSize: 12,
		fontWeight: "700",
		borderRadius: 8,
		paddingHorizontal: 8,
		paddingVertical: 2,
		overflow: "hidden",
	},
	live: { color: colors.accent },
	name: {
		...textStyles.sectionHead,
		color: colors.onCard,
		position: "absolute",
		left: 14,
		right: 14,
		bottom: 12,
	},
});
