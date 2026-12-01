/**
 * The Search map's preview rail (phase503): the communities and homes on the
 * map, as a row of cards along its foot.
 *
 * Owner, 2026-12-01: 「可以一边看地图 一边在下面看到preview 再点开」, then, of
 * the first attempt that put his SAVES here: 「不是展示saved个数 是对地图上
 * community等的横向滑动列表预览的补充」. The pattern is the Saved tab's old Map
 * view (phase386); what it lists is whatever the map is showing.
 *
 * The CARD is how a place is opened. A tap on a mark brings its card up, and
 * swiping the rail rings the mark the card belongs to — the map itself does
 * not move, since every card is already in view and a flight would re-ask
 * the viewport feed and reshuffle the rail under the finger.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { useEffect, useRef } from "react";
import {
	Image,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** One mark on the map, as its card. */
export interface MapRailCard {
	/** The route it opens — also what identifies it to the map's tap resolver. */
	path: string;
	title: string;
	sub: string;
	thumbUrl?: string;
	mlsNumber?: string;
}

const CARD_W = 248;
const CARD_GAP = 10;
const RAIL_PAD = 16;

export function MapRail({
	cards,
	active,
	onActive,
	onOpen,
}: {
	cards: readonly MapRailCard[];
	/** The card that is up — set by a swipe here or by a mark tap. */
	active: string | null;
	/** The rail settled on another card. */
	onActive: (path: string) => void;
	onOpen: (path: string) => void;
}) {
	const railRef = useRef<ScrollView>(null);
	/** Where the rail last settled, so a swipe is not answered with a scroll. */
	const settled = useRef<string | null>(null);

	// A mark tap, or a new set of cards after a pan: put the active card under
	// the eye. Not animated when the set changed — the rail was rebuilt, and a
	// slide across cards that were not there a moment ago reads as a glitch.
	const cardsKey = cards.map((c) => c.path).join(",");
	const lastKey = useRef(cardsKey);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `cardsKey` stands in for `cards`
	useEffect(() => {
		const rebuilt = lastKey.current !== cardsKey;
		lastKey.current = cardsKey;
		if (!rebuilt && active === settled.current) return;
		const i = Math.max(
			0,
			cards.findIndex((c) => c.path === active),
		);
		settled.current = active;
		railRef.current?.scrollTo({
			x: i * (CARD_W + CARD_GAP),
			animated: !rebuilt,
		});
	}, [active, cardsKey]);

	const onRailSettled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const i = Math.round(e.nativeEvent.contentOffset.x / (CARD_W + CARD_GAP));
		const card = cards[Math.max(0, Math.min(cards.length - 1, i))];
		if (!card || card.path === settled.current) return;
		settled.current = card.path;
		onActive(card.path);
	};

	return (
		<ScrollView
			ref={railRef}
			horizontal
			showsHorizontalScrollIndicator={false}
			snapToInterval={CARD_W + CARD_GAP}
			decelerationRate="fast"
			onMomentumScrollEnd={onRailSettled}
			contentContainerStyle={styles.rail}
			style={styles.railBox}
		>
			{cards.map((c) => (
				<Pressable
					key={c.path}
					style={[styles.card, c.path === active && styles.cardActive]}
					onPress={() => onOpen(c.path)}
					accessibilityRole="button"
					accessibilityLabel={`${c.title}, ${c.sub}`}
				>
					{c.thumbUrl ? (
						<Image source={{ uri: c.thumbUrl }} style={styles.cardPh} />
					) : (
						<View style={styles.cardPh} />
					)}
					<View style={styles.cardBody}>
						<Text style={styles.cardTitle} numberOfLines={1}>
							{c.title}
						</Text>
						<Text style={styles.cardSub} numberOfLines={2}>
							{c.sub}
						</Text>
						{!!fmlsNumberLabel(c.mlsNumber) && (
							<Text style={styles.cardSub} numberOfLines={1}>
								{fmlsNumberLabel(c.mlsNumber)}
							</Text>
						)}
					</View>
					<Text style={styles.cardChevron}>›</Text>
				</Pressable>
			))}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	railBox: { flexGrow: 0 },
	rail: { gap: CARD_GAP, paddingHorizontal: RAIL_PAD },
	card: {
		width: CARD_W,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		padding: 8,
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: 1,
		borderColor: colors.border,
		shadowColor: "#000",
		shadowOpacity: 0.1,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 2 },
	},
	cardActive: { borderColor: colors.ink },
	cardPh: {
		width: 64,
		height: 64,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	cardBody: { flex: 1, gap: 1 },
	cardTitle: { ...textStyles.headline, color: colors.ink },
	cardSub: { ...textStyles.note, color: colors.ink2 },
	cardChevron: { ...textStyles.headline, color: colors.ink3 },
});
