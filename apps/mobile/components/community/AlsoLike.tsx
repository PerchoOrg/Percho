/**
 * "You may also like" — the three filmed neighbourhoods most like this one,
 * side by side at the foot of its Explore page (phase469; the owner's pick
 * "A" on `/demos/also-like-v2`, with 「不用给原因」: a photo, the name and the
 * city, no reason). Each opens its own Explore page.
 *
 * The same white card as the page's others, without a › — there is nothing
 * behind it to open. Nothing at all while the pool is loading or when no
 * other place qualifies.
 */
import { router } from "expo-router";
import {
	Image,
	Pressable,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { alsoLike } from "../../lib/community/also-like";
import { useFeedSession } from "../../state/feed-session";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { GAP, PAGE_PAD, parts } from "./ExploreParts";

const NONE: readonly string[] = [];
/** Inside the card: its own padding, and the gap between two photos. */
const PAD = 12;
const BETWEEN = 8;

export function AlsoLike({
	hereId,
	herePoint,
}: {
	hereId: string;
	herePoint?: { lat: number; lng: number } | undefined;
}) {
	const { width } = useWindowDimensions();
	const { pool } = useFeedPool({
		stage: 4,
		cities: NONE,
		likedCommunityIds: NONE,
		enabled: true,
	});
	const signals = useFeedSession((s) => s.signals);
	const hiddenIds = useFeedSession((s) => s.hiddenIds);
	const places = alsoLike({ hereId, herePoint, pool, signals, hiddenIds });
	if (places.length === 0) return null;

	const photoW = Math.floor(
		(width - PAGE_PAD * 2 - PAD * 2 - BETWEEN * (places.length - 1)) / 3,
	);
	return (
		<View style={styles.card}>
			<Text style={parts.tileLabel}>You may also like</Text>
			<View style={styles.row}>
				{places.map((c) => (
					<Pressable
						key={c.id}
						style={({ pressed }) => [
							{ width: photoW },
							pressed && styles.pressed,
						]}
						onPress={() => router.push(`/community/${c.slug}`)}
						accessibilityRole="button"
						accessibilityLabel={`${c.name}, ${c.city}`}
					>
						<Image
							source={{ uri: c.heroUrl }}
							style={[
								styles.photo,
								{ width: photoW, height: Math.round(photoW * 1.15) },
							]}
							resizeMode="cover"
						/>
						{/* One line: a long name gives size, not letters. */}
						<Text
							style={styles.name}
							numberOfLines={1}
							adjustsFontSizeToFit
							minimumFontScale={0.75}
						>
							{c.name}
						</Text>
						<Text style={styles.city} numberOfLines={1}>
							{c.city}
						</Text>
					</Pressable>
				))}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		marginTop: GAP,
		backgroundColor: colors.surface,
		borderRadius: radii.btn,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: PAD,
		paddingTop: 10,
		paddingBottom: 12,
	},
	row: { flexDirection: "row", gap: BETWEEN, marginTop: 9 },
	photo: { borderRadius: 10, backgroundColor: colors.border },
	name: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 7,
	},
	city: {
		...textStyles.footnote,
		fontSize: 11.5,
		color: colors.ink2,
		marginTop: 1,
	},
	pressed: { opacity: 0.7 },
});
