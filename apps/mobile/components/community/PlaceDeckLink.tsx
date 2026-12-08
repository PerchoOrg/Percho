/**
 * The way into a place's own deck, on its Explore page (phase404.3):
 *
 *     Communities in Suwanee ›     a city → its neighbourhoods
 *     Homes in Edinburgh ›          a neighbourhood → its homes
 *
 * Owner, 2026-11-26, on `/demos/feed-focus-v2`: 「感觉放在explore page里比较好」 —
 * "only this place" is asked for here, on the page the buyer opened because
 * the place interested them, as well as on the place's card in the feed.
 *
 * Drawn only when the deck has something in it: it asks for the place's pool
 * (the request the deck itself makes, so the answer is already cached when the
 * page opens) — so on a neighbourhood's page it draws nothing in a build
 * without homes. No count. Until that answer it goes by what is already known
 * (owner, 2026-12-05: the button 「总是过几秒才load出来」): this place's last
 * answer this session, else the feed's pool — the same test that puts the
 * pill over the place's card.
 *
 * The place's name is in the label here (owner, 2026-12-04: "make it
 * explicit"); the feed's pill over the card keeps the short word, where the
 * name is on the card right under it (`app/(tabs)/feed.tsx`).
 *
 * The Map control's material — the pale sage fill and the accent's ink — so
 * the page has one kind of "go somewhere else" button.
 */
import { router } from "expo-router";
import { useRef } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import {
	primePlacePool,
	useFeedPool,
	wholePool,
} from "../../hooks/use-feed-pool";
import { useTestHomes } from "../../hooks/use-test-homes";
import type { ListingCardV3 } from "../../lib/feed/card-types";
import {
	type PlaceFocus,
	type SwipeHistory,
	placeDeck,
	placeLinkAccessibilityLabel,
} from "../../lib/feed/place-deck";
import { placePool } from "../../lib/feed/test-homes";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const NONE: readonly string[] = [];
/** Whether there is a deck at all does not depend on what was swiped. */
const NO_HISTORY: SwipeHistory = {
	seenIds: new Set(),
	passedIds: new Set(),
};

export function PlaceDeckLink({ focus }: { focus: PlaceFocus }) {
	const { pool } = useFeedPool({
		stage: 4,
		cities: NONE,
		likedCommunityIds: NONE,
		enabled: true,
		focus,
	});
	const testHomes = useTestHomes();
	const deck = placeDeck(
		placePool(pool, focus, testHomes),
		focus.kind,
		NO_HISTORY,
	);
	const key = `${focus.kind}:${focus.id}`;
	// The pool the hook started from; any other is the server's answer.
	const first = useRef(pool);
	const answered = pool !== first.current;
	if (answered) {
		hasDeck.set(key, deck.length > 0);
		if (deck.length > 0) primePlacePool(focus, pool);
	}
	const show =
		deck.length > 0 ||
		(!answered && (hasDeck.get(key) ?? feedHasDeck(focus, testHomes)));
	if (!show) return null;
	const label = placeLinkAccessibilityLabel(focus);
	return (
		<Pressable
			onPress={() => {
				// The answer this button was drawn from is the page's first pool.
				if (deck.length > 0) primePlacePool(focus, pool);
				router.push({
					pathname: "/place",
					params: { kind: focus.kind, id: focus.id, name: focus.name },
				});
			}}
			style={({ pressed }) => [styles.link, pressed && styles.pressed]}
			accessibilityRole="button"
			accessibilityLabel={label}
		>
			<Text style={styles.label} numberOfLines={2}>
				{label} ›
			</Text>
		</Pressable>
	);
}

/** Each place's last answer, by `kind:id`: whether its deck had a card. */
const hasDeck = new Map<string, boolean>();

/** Whether the feed's pool puts the pill over this place's card. */
function feedHasDeck(
	focus: PlaceFocus,
	testHomes: readonly ListingCardV3[],
): boolean {
	const whole = wholePool();
	if (!whole) return false;
	const pool = placePool(whole, focus, testHomes);
	return focus.kind === "city"
		? pool.communities.some((c) => c.geoUnitId === focus.id)
		: pool.listings.some((l) => l.communityId === focus.id) ||
				(whole.communities.find((c) => c.slug === focus.id)?.homesForSale ??
					0) > 0;
}

const styles = StyleSheet.create({
	link: {
		marginTop: 16,
		minHeight: 50,
		borderRadius: 25,
		paddingHorizontal: 18,
		alignItems: "center",
		justifyContent: "center",
		// The page's one button: the green, white label (phase492). It was the
		// feed header's sage pill, which is amber now and stays on the band.
		backgroundColor: colors.cta,
	},
	pressed: { backgroundColor: colors.accentDeep },
	label: { ...textStyles.headline, color: colors.onBand, textAlign: "center" },
});
