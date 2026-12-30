/**
 * The photographs of a place with no film, played as its film would be
 * (phase1554) — what `CardVideo` is to a film: it fills the card and writes
 * `progress`, which everything else on the card reads. The rules are
 * `lib/feed/stills.ts`.
 */
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
	type SharedValue,
	useAnimatedStyle,
	useFrameCallback,
	useSharedValue,
} from "react-native-reanimated";
import {
	STILL_MS,
	nextStill,
	stillOpacity,
	stillScale,
} from "../../lib/feed/stills";
import { useTourCardsStore } from "../../state/tour-cards";
import { colors } from "../../theme/tokens";

export function CardStills({
	cardId,
	stills,
	isTop,
	suspended,
	progress,
	scrubbing,
}: {
	cardId: string;
	stills: readonly string[];
	isTop: boolean;
	/** The feed screen is not in front: the photograph on screen stays. */
	suspended?: boolean | undefined;
	/** 0..1 over all of them. */
	progress: SharedValue<number>;
	/** A finger is on the bar and says where it is. */
	scrubbing: SharedValue<boolean>;
}) {
	const n = stills.length;
	/** The first round is over (`stillOpacity`). */
	const looped = useSharedValue(false);

	const play = useFrameCallback((frame) => {
		if (scrubbing.value) {
			looped.value = false;
			return;
		}
		const next =
			progress.value + (frame.timeSincePreviousFrame ?? 0) / (n * STILL_MS);
		if (next >= 1) looped.value = true;
		progress.value = next % 1;
	}, false);
	const playing = isTop && !suspended && n > 1;
	useEffect(() => {
		play.setActive(playing);
		return () => play.setActive(false);
	}, [play, playing]);

	// Like a film, it starts over when the card comes back.
	useEffect(() => {
		if (isTop) return;
		progress.value = 0;
		looped.value = false;
	}, [isTop, progress, looped]);

	/** A tap: on to the next one. */
	const taps = useTourCardsStore((s) => s.next[cardId] ?? 0);
	useEffect(() => {
		if (taps === 0) return;
		const to = nextStill(n, progress.value);
		if (to === 0) looped.value = true;
		progress.value = to;
	}, [taps, n, progress, looped]);

	return (
		<View style={styles.frame}>
			{/* A card behind the one in front needs its first alone. */}
			{(isTop ? stills : stills.slice(0, 1)).map((url, i) => (
				<Still
					key={url}
					url={url}
					i={i}
					n={n}
					progress={progress}
					looped={looped}
				/>
			))}
		</View>
	);
}

function Still({
	url,
	i,
	n,
	progress,
	looped,
}: {
	url: string;
	i: number;
	n: number;
	progress: SharedValue<number>;
	looped: SharedValue<boolean>;
}) {
	const shown = useAnimatedStyle(() => ({
		opacity: stillOpacity(i, n, progress.value, looped.value),
		transform: [{ scale: stillScale(i, n, progress.value) }],
	}));
	return (
		<Animated.Image
			source={{ uri: url }}
			style={[StyleSheet.absoluteFill, shown]}
			resizeMode="cover"
			// Android: decoded at the size drawn (`CardPhoto`).
			resizeMethod="resize"
		/>
	);
}

const styles = StyleSheet.create({
	frame: {
		...StyleSheet.absoluteFill,
		overflow: "hidden",
		backgroundColor: colors.cardPlainTo,
	},
});
