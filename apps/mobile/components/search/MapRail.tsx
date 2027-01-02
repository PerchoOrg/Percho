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
 * swiping the rail rings the mark the card belongs to. On Search the map comes
 * to that mark as well (phase1661), and the cards are held as they were: what
 * is in view changes with the map, and would reshuffle them under the finger.
 *
 * What a card opens is the tab's to say (`onOpen`). Since phase1083 a
 * community with a film opens its film, in a deck of the rail's filmed
 * communities; one with no film, and a home, open their page.
 *
 * A card holds the same row as the Saved list (`PlaceRow`, phase958): the
 * kind leads the second line, since communities and homes share the rail. Its
 * outline has the kind's colour (`KindOutline`).
 *
 * Send picks' map lays the same rail (phase1132), and the homes an agent sends:
 * there a card has a tick at its right, which picks, and the card opens as it
 * does here (phase1676; it picked until then).
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { useEffect, useRef } from "react";
import {
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import {
	KIND_WORD,
	type PlaceKind,
	type PlaceLines,
} from "../../lib/place/lines";
import { type KindWord, colors, radii } from "../../theme/tokens";
import { PlaceRow } from "../PlaceRow";
import { TickButton } from "../agent/picks/flow-ui";
import { KindOutline } from "./KindOutline";

/** One mark on the map, as its card. */
export interface MapRailCard {
	/** Its page's route — also what identifies it to the map's tap resolver. */
	path: string;
	/** Leads the second line; left out where every card is a community. */
	kind?: PlaceKind | "metro";
	lines: PlaceLines;
	thumbUrl?: string;
	mlsNumber?: string;
	/** A last small line, where there is no FMLS number. */
	foot?: string;
	/** Choosing: whether it is picked. Undefined where nothing is. */
	picked?: boolean;
	/** No more can be picked. */
	blocked?: boolean;
}

/** What a card is: a community where nothing is said, as on Send picks. */
const kindOf = (kind: MapRailCard["kind"]): KindWord =>
	kind === "metro" ? "Metro area" : KIND_WORD[kind ?? "community"];

const CARD_W = 300;
const CARD_GAP = 10;
const RAIL_PAD = 16;

export function MapRail({
	cards,
	active,
	onActive,
	onOpen,
	onPick,
}: {
	cards: readonly MapRailCard[];
	/** The card that is up — set by a swipe here or by a mark tap. */
	active: string | null;
	/** The rail settled on another card. */
	onActive: (path: string) => void;
	onOpen: (path: string) => void;
	/** Choosing: the tick of a card was tapped. */
	onPick?: (path: string) => void;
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
			{cards.map((c) => {
				const foot = fmlsNumberLabel(c.mlsNumber) ?? c.foot;
				const kind = kindOf(c.kind);
				return (
					<View key={c.path} style={styles.card}>
						<PlaceRow
							{...(c.thumbUrl ? { imageUrl: c.thumbUrl } : {})}
							lines={c.lines}
							{...(c.kind ? { kindWord: kind } : {})}
							edge={false}
							{...(foot ? { foot } : {})}
							{...(onPick ? { right: <View style={styles.tickRoom} /> } : {})}
							onPress={() => onOpen(c.path)}
						/>
						{onPick && (
							<TickButton
								on={c.picked ?? false}
								blocked={c.blocked ?? false}
								label={c.lines.name}
								onPress={() => onPick(c.path)}
								style={styles.tick}
							/>
						)}
						<KindOutline kind={kind} up={c.path === active} />
					</View>
				);
			})}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	/** The tick's own room in the row; its button lies over it, the card's height. */
	tickRoom: { width: 24 },
	tick: {
		position: "absolute",
		right: 0,
		top: 0,
		bottom: 0,
		marginRight: 0,
		paddingRight: 13,
		paddingTop: 12,
		justifyContent: "flex-start",
	},
	railBox: { flexGrow: 0 },
	rail: { gap: CARD_GAP, paddingHorizontal: RAIL_PAD },
	card: {
		width: CARD_W,
		paddingHorizontal: 13,
		paddingVertical: 1,
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		shadowColor: "#000",
		shadowOpacity: 0.1,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 2 },
		elevation: 3,
	},
});
