/**
 * The way into a place's own deck, on its page's name band (phase404.3; in
 * the band since phase1111):
 *
 *     Browse communities ›     a city → its neighbourhoods
 *     7 homes for sale ›       a neighbourhood → its homes
 *     Browse cities ›          a metro area → its cities (`AreaDeckLink`)
 *
 * Owner, 2026-11-26, on `/demos/feed-focus-v2`: 「感觉放在explore page里比较好」 —
 * "only this place" is asked for here, on the page the buyer opened because
 * the place interested them, as well as on the place's card in the feed.
 *
 * Drawn only when the deck has something in it: it asks for the place's pool
 * (the request the deck itself makes, so the answer is already cached when the
 * page opens) — so on a neighbourhood's page it draws nothing in a build
 * without homes. Until that answer it goes by what is already known (owner,
 * 2026-12-05: the button 「总是过几秒才load出来」): this place's last answer
 * this session, else the feed's pool — the same test that puts the pill over
 * the place's card.
 *
 * It was the page's one green button, the whole width under the band, saying
 * "Homes in Edinburgh" (owner, 2026-12-04: "make it explicit"). Owner,
 * 2026-12-21: into the band where Map was (C on `/demos/place-name-band-v2`),
 * its words 「7homes for sale and browse communities」 (v3). The look is v3's
 * first, the band's small white pill — he named no other. The count is the
 * server's (`homesForSale`, every active listing there), not the deck's
 * length: the deck's first page holds twelve.
 */
import { router } from "expo-router";
import { useRef } from "react";
import { Pressable, StyleSheet } from "react-native";
import {
	primePlacePool,
	useFeedPool,
	wholePool,
} from "../../hooks/use-feed-pool";
import { useTestHomes } from "../../hooks/use-test-homes";
import type { ListingCardV3 } from "../../lib/feed/card-types";
import type { FeedPool } from "../../lib/feed/generate-feed";
import {
	AREA_BAND_LABEL,
	type AreaFocus,
	type PlaceFocus,
	type SwipeHistory,
	areaCities,
	placeBandAccessibilityLabel,
	placeBandLabel,
	placeDeck,
	placeParams,
} from "../../lib/feed/place-deck";
import { placePool } from "../../lib/feed/test-homes";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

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
		known.set(key, { has: deck.length > 0, homes: homesIn(pool, focus) });
		if (deck.length > 0) primePlacePool(focus, pool);
	}
	const show =
		deck.length > 0 ||
		(!answered && (known.get(key)?.has ?? feedHasDeck(focus, testHomes)));
	if (!show) return null;
	const whole = wholePool();
	const homes =
		homesIn(pool, focus) ??
		known.get(key)?.homes ??
		(whole ? homesIn(whole, focus) : undefined);
	return (
		<Pressable
			onPress={() => {
				// The answer this button was drawn from is the page's first pool.
				if (deck.length > 0) primePlacePool(focus, pool);
				router.push({ pathname: "/place", params: placeParams(focus) });
			}}
			hitSlop={10}
			style={({ pressed }) => [styles.link, pressed && styles.pressed]}
			accessibilityRole="button"
			accessibilityLabel={placeBandAccessibilityLabel(focus, homes)}
		>
			<Text style={styles.label} numberOfLines={1}>
				{placeBandLabel(focus, homes)} ›
			</Text>
		</Pressable>
	);
}

/**
 * The same pill on a metro area's band (phase1470; owner 2026-12-29, of what
 * a city's page has and an area's lacked: 「都做」): its cities that have a
 * film, as the feed's own city cards, nearest the area's centre first. The
 * area's card on the feed opens the same deck ("Cities", phase1523).
 *
 * Nothing is asked of the server for the area: its cities are cut from the
 * whole pool, which holds every filmed city (`areaCities`) — read here as
 * "You may also like" reads it, from the feed's last answer at once. Drawn
 * only when at least one of them is in it.
 */
export function AreaDeckLink({ focus }: { focus: AreaFocus }) {
	const { pool } = useFeedPool({
		stage: 4,
		cities: NONE,
		likedCommunityIds: NONE,
		enabled: true,
	});
	if (areaCities(pool, focus.citySlugs).length === 0) return null;
	return (
		<Pressable
			onPress={() =>
				router.push({ pathname: "/place", params: placeParams(focus) })
			}
			hitSlop={10}
			style={({ pressed }) => [styles.link, pressed && styles.pressed]}
			accessibilityRole="button"
			accessibilityLabel={`${AREA_BAND_LABEL} in ${focus.name}`}
		>
			<Text style={styles.label} numberOfLines={1}>
				{AREA_BAND_LABEL} ›
			</Text>
		</Pressable>
	);
}

/**
 * Each place's last answer, by `kind:id`: whether its deck had a card, and a
 * neighbourhood's count of homes for sale.
 */
const known = new Map<string, { has: boolean; homes: number | undefined }>();

/** The server's count of homes for sale in a neighbourhood, off its card. */
function homesIn(pool: FeedPool, focus: PlaceFocus): number | undefined {
	return focus.kind === "community"
		? pool.communities.find((c) => c.slug === focus.id)?.homesForSale
		: undefined;
}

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
				(homesIn(whole, focus) ?? 0) > 0;
}

const styles = StyleSheet.create({
	/** White on the band, the page's one thing to press; at the line's right. */
	link: {
		marginLeft: "auto",
		minHeight: 28,
		borderRadius: 14,
		paddingHorizontal: 14,
		paddingVertical: 4,
		justifyContent: "center",
		backgroundColor: colors.onBand,
	},
	pressed: { opacity: 0.7 },
	label: { ...textStyles.footnote, fontWeight: "600", color: colors.band },
});
