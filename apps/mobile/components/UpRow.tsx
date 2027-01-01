/**
 * The way up a level (phase1612): a home to its community, a community to its
 * city, a city to its metro area. A row the page's width, with the place's
 * photograph, what it is and its name; it opens the place's card.
 *
 * The owner, 2026-12-31, off `/demos/places-lead-up-v3`: 「换成整行的卡片」. As
 * white words on the band and green ones under the address it was 「不太明显，
 * 不像是一个可以点击可以看的地方」.
 */
import { Image, Pressable, StyleSheet, View } from "react-native";
import { openPlace } from "../lib/place/open-card";
import { colors, explore, kindFill, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { Text } from "./Text";

const KIND = {
	community: "Community",
	city: "City",
	area: "Metro area",
} as const;

export function UpRow({
	kind,
	slug,
	name,
	photo,
}: {
	kind: keyof typeof KIND;
	/** Absent while the place is being read: the row keeps its height, and opens nothing. */
	slug?: string;
	name: string;
	/** At the size of a row (`coverWideUrl`, or as our API sends it). */
	photo?: string;
}) {
	return (
		<Pressable
			disabled={!slug}
			onPress={() => void openPlace([], `/${kind}/${slug}`, "feed")}
			style={({ pressed }) => [styles.row, pressed && styles.pressed]}
			accessibilityRole="button"
			accessibilityLabel={name}
		>
			{photo ? (
				<Image
					source={{ uri: photo }}
					style={styles.photo}
					resizeMode="cover"
				/>
			) : (
				!slug && <View style={styles.photo} />
			)}
			<View style={styles.words}>
				<Text style={[styles.kind, { color: kindFill[KIND[kind]] }]}>
					{KIND[kind]}
				</Text>
				<Text style={styles.name} numberOfLines={1}>
					{name}
				</Text>
			</View>
			<View style={styles.go}>
				<Text style={styles.arrow}>›</Text>
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 74,
		padding: 8,
		paddingRight: 14,
		borderRadius: radii.card,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.surface,
	},
	pressed: { opacity: 0.7 },
	photo: {
		width: 76,
		height: 56,
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
	},
	words: { flex: 1, minWidth: 0 },
	kind: { ...textStyles.note, fontWeight: "600" },
	name: { ...textStyles.headline, color: colors.ink },
	go: {
		width: 28,
		height: 28,
		borderRadius: radii.pill,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: explore.posBg,
	},
	arrow: {
		fontSize: 18,
		lineHeight: 20,
		fontWeight: "600",
		color: colors.accent,
	},
});
