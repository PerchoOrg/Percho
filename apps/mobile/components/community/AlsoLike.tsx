/**
 * "You may also like" — the three filmed neighbourhoods most like this one,
 * side by side at the foot of its Explore page (phase469; the owner's pick
 * "A" on `/demos/also-like-v2`, with 「不用给原因」: a photo, the name and the
 * city, no reason). Each opens its card, in a deck of the dozen (phase1469;
 * owner, 2026-12-29: 「进feed」); it was its own Explore page.
 *
 * The same white card as the page's others, without a › — there is nothing
 * behind it to open. "Show others" in its corner swaps in the next three of
 * the dozen most alike (owner, 2026-11-29: 「这个推荐可以支持换一批」), round
 * to the first three again after the last; it is not drawn when there are no
 * others to show. Nothing at all while the pool is loading or when no other
 * place qualifies.
 */
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { coverThirdUrl } from "../../lib/api/base";
import { BATCH, alsoLike, batchOf } from "../../lib/community/also-like";
import type { FeedPool } from "../../lib/feed/generate-feed";
import { openPlace } from "../../lib/place/open-card";
import { useFeedSession } from "../../state/feed-session";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { TimedImage } from "../TimedImage";
import { GAP, PAGE_PAD, parts } from "./ExploreParts";

const NONE: readonly string[] = [];
/** Inside the card: its own padding, and the gap between two photos. */
const PAD = 12;
const BETWEEN = 8;

export function AlsoLike({
	hereId,
	herePoint,
	width,
	pool: given,
}: {
	hereId: string;
	herePoint?: { lat: number; lng: number } | undefined;
	/** What the page is laid out in, its side padding included. */
	width: number;
	/** The places to choose from; read for itself when not given. */
	pool?: FeedPool | undefined;
}) {
	const own = useFeedPool({
		stage: 4,
		cities: NONE,
		likedCommunityIds: NONE,
		enabled: given === undefined,
	});
	const pool = given ?? own.pool;
	const signals = useFeedSession((s) => s.signals);
	const [batch, setBatch] = useState(0);
	const ranked = alsoLike({ hereId, herePoint, pool, signals });
	if (ranked.length === 0) return null;
	const places = batchOf(ranked, batch);

	const photoW = Math.floor(
		(width - PAGE_PAD * 2 - PAD * 2 - BETWEEN * (BATCH - 1)) / BATCH,
	);
	return (
		<View style={styles.card}>
			<View style={styles.head}>
				<Text style={parts.tileLabel}>You may also like</Text>
				{ranked.length > BATCH && (
					<Pressable
						onPress={() => setBatch((b) => b + 1)}
						hitSlop={10}
						accessibilityRole="button"
						accessibilityLabel="Show other places like this one"
						style={({ pressed }) => pressed && styles.pressed}
					>
						<Text style={styles.others}>Show others</Text>
					</Pressable>
				)}
			</View>
			<View style={styles.row}>
				{places.map((c) => (
					<Pressable
						key={c.id}
						style={({ pressed }) => [
							{ width: photoW },
							pressed && styles.pressed,
						]}
						onPress={() =>
							openPlace(
								ranked.map((r) => `/community/${r.slug}`),
								`/community/${c.slug}`,
								"feed",
							)
						}
						accessibilityRole="button"
						accessibilityLabel={`${c.name}, ${c.city}`}
					>
						<TimedImage
							source={{ uri: coverThirdUrl(c.heroUrl) }}
							style={[
								styles.photo,
								{ width: photoW, height: Math.round(photoW * 1.15) },
							]}
							resizeMode="cover"
							// Android: decoded at the size drawn (`CardPhoto`).
							resizeMethod="resize"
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
	head: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	others: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: colors.accent,
	},
	row: { flexDirection: "row", gap: BETWEEN, marginTop: 9 },
	photo: { borderRadius: 10, backgroundColor: colors.border },
	name: {
		...textStyles.footnote,
		fontSize: 15,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 7,
	},
	city: {
		...textStyles.footnote,
		fontSize: 13,
		color: colors.ink2,
		marginTop: 1,
	},
	pressed: { opacity: 0.7 },
});
