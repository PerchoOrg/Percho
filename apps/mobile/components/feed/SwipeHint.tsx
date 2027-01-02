/**
 * The one thing a new phone is told (phase1514): how to get to the next
 * place. A line over the film, which goes on playing under it.
 *
 * Owner, 2026-12-29, 「按照你说的做」 on `/demos/content-first-v1`, told that
 * it takes back the walk-through he set on 2026-12-12 (「一次一个」, three
 * steps since phase1084): that one was a dark page over a held film, and of
 * 22 phones that ended it 9 had skipped it. The heart and Explore are not
 * taught: each is a button with its own picture and word.
 *
 * Since phase1526 there are two (`lib/feed/swipe-hint.ts`), in the app's one
 * look for a hint (`components/Hint.tsx`): the way on, and on the next film
 * the way back. A line leaves with its card, under the finger.
 *
 * When it shows and when it is done with is the feed's (`app/(tabs)/feed.tsx`).
 * It takes no touch.
 */
import { StyleSheet } from "react-native";
import Animated, {
	FadeIn,
	FadeOut,
	useAnimatedStyle,
} from "react-native-reanimated";
import {
	SWIPE_HINTS,
	type SwipeHintKind,
	hintFade,
} from "../../lib/feed/swipe-hint";
import { Hint } from "../Hint";
import type { DeckFollow } from "../SwipeStack";

const FADE_MS = 300;

export function SwipeHint({
	kind,
	top,
	cardKey,
	follow,
	line = SWIPE_HINTS[kind].line,
}: {
	kind: SwipeHintKind;
	/** In place of the kind's own: what comes after a place opened by itself. */
	line?: string | undefined;
	top: number;
	/** The card it came up over, by its key in the stack. */
	cardKey: string;
	follow: DeckFollow | null;
}) {
	const withCard = useAnimatedStyle(() => {
		const ui = follow?.uiIndexOf.value[cardKey];
		return {
			opacity:
				follow === null || ui === undefined
					? 1
					: hintFade(follow.at.value - ui),
		};
	});
	return (
		<Animated.View
			entering={FadeIn.duration(FADE_MS)}
			exiting={FadeOut.duration(FADE_MS)}
			pointerEvents="none"
			style={[styles.wrap, { top }]}
		>
			<Animated.View style={[styles.line, withCard]}>
				{/* The tap has no way to point. */}
				{kind === "turn" ? (
					<Hint line={line} on="picture" />
				) : (
					<Hint
						line={line}
						arrow={kind === "on" ? "left" : "right"}
						on="picture"
					/>
				)}
			</Animated.View>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	wrap: { position: "absolute", left: 0, right: 0, zIndex: 200 },
	line: { alignItems: "center" },
});
