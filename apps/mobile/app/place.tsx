/**
 * `/place` — one place's own deck (phase404.3): a city's neighbourhoods, or a
 * neighbourhood's homes, as the feed's own swipe cards and nothing else.
 *
 * Opened from the place's card on the feed and its Explore page
 * ("Communities ›", "Homes ›"). Owner,
 * 2026-11-26, on `/demos/feed-focus-v2`: 「感觉放在explore page里比较好」 — the
 * way in is there, not on the feed.
 *
 * The feed screen itself, over a pool the server narrowed to the place
 * (`/api/mobile/feed?city=…`): one deck, one set of faces, one swipe.
 * A pushed page, so back is the way out and nothing is remembered: the app
 * always opens on the feed.
 *
 * Since phase742 it also opens on a `list` — the places a screen lists, from
 * the one tapped, which is how every place outside the feed opens
 * (`lib/place/open-card.ts`) — and since
 * phase1470 on a metro area's cities ("Browse cities ›" on its page), their
 * pages' slugs in `cities`.
 */
import { Redirect, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { parsePlaceFocus } from "../lib/feed/place-deck";
import FeedScreen from "./(tabs)/feed";

export default function PlaceScreen() {
	const { kind, id, name, cities } = useLocalSearchParams<{
		kind?: string;
		id?: string;
		name?: string;
		cities?: string;
	}>();
	const focus = useMemo(
		() => parsePlaceFocus({ kind, id, name, cities }),
		[kind, id, name, cities],
	);
	if (!focus) return <Redirect href="/feed" />;
	return <FeedScreen focus={focus} />;
}
