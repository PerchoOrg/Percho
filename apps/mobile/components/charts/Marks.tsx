/**
 * The small marks the place pages and the side-by-side draw their figures
 * with (phase390): a bar, a ring, a row of level pips.
 *
 * They began in the neighbourhood comparison (phase386–389). Owner on that
 * screen, 2026-11-24: "把多样的可视化推广到community和city card里的explore界面
 * 里" — so they live here, and each tile picks the mark its figure calls for:
 * a standing out of 100 is a ring, a distance is a bar, a grade on a fixed
 * scale is pips. Since phase1083 a tile is one figure and the marks are in
 * the sheets it opens.
 *
 * Plain Views and RN `Animated`: the app ships no chart or SVG library.
 */
import { type ReactNode, useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { colors } from "../../theme/tokens";

/** 0 → 1 once, on mount: a mark grows into place. */
export function useGrow(delay = 0): Animated.Value {
	const v = useRef(new Animated.Value(0)).current;
	useEffect(() => {
		Animated.timing(v, {
			toValue: 1,
			duration: 560,
			delay,
			easing: Easing.out(Easing.cubic),
			// Width and height are layout; the native driver cannot move them.
			useNativeDriver: false,
		}).start();
	}, [v, delay]);
	return v;
}

// ─── bar ────────────────────────────────────────────────────────────────────

/** A horizontal bar filled to `pct`. The track stays when there is no figure. */
export function Bar({
	pct,
	color = colors.accent,
	index = 0,
	height = 8,
}: {
	pct: number | undefined;
	color?: string;
	/** Its place in a run of bars: each starts a beat after the last. */
	index?: number;
	height?: number;
}) {
	const grow = useGrow(index * 90);
	const shape = { height, borderRadius: height / 2 };
	return (
		<View style={[styles.track, shape]}>
			{pct !== undefined && (
				<Animated.View
					style={[
						shape,
						{
							backgroundColor: color,
							width: grow.interpolate({
								inputRange: [0, 1],
								outputRange: ["0%", `${Math.max(3, Math.min(100, pct))}%`],
							}),
						},
					]}
				/>
			)}
		</View>
	);
}

// ─── ring ───────────────────────────────────────────────────────────────────

/**
 * An arc from the top, clockwise, to `pct` of the circle.
 *
 * No SVG, so the arc is two half-rings, each turning inside a clip the width
 * of half the circle: the right clip shows the first 180°, the left the rest.
 */
function Arc({
	size,
	weight,
	pct,
	color,
	grow,
}: {
	size: number;
	weight: number;
	pct: number;
	color: string;
	grow: Animated.Value;
}) {
	const angle = Math.max(0, Math.min(100, pct)) * 3.6;
	if (angle <= 0) return null;
	// Where the sweep crosses from the right half into the left.
	const turn = angle > 180 ? 180 / angle : 1;
	const box = { width: size, height: size };
	const half = (rotate: Animated.AnimatedInterpolation<string>) => (
		<Animated.View style={[styles.layer, box, { transform: [{ rotate }] }]}>
			<View style={[styles.clip, { width: size / 2, height: size }]}>
				<View
					style={[
						box,
						{ borderRadius: size / 2, borderWidth: weight, borderColor: color },
					]}
				/>
			</View>
		</Animated.View>
	);
	return (
		<>
			<View
				style={[
					styles.clip,
					styles.layer,
					{ left: size / 2, width: size / 2, height: size },
				]}
			>
				<View style={[styles.layer, box, { left: -size / 2 }]}>
					{half(
						grow.interpolate({
							inputRange: [0, turn, 1],
							outputRange: [
								"0deg",
								`${Math.min(angle, 180)}deg`,
								`${Math.min(angle, 180)}deg`,
							],
						}),
					)}
				</View>
			</View>
			{angle > 180 && (
				<View
					style={[styles.clip, styles.layer, { width: size / 2, height: size }]}
				>
					{half(
						grow.interpolate({
							inputRange: [0, turn, 1],
							outputRange: ["180deg", "180deg", `${angle}deg`],
						}),
					)}
				</View>
			)}
		</>
	);
}

/** A ring filled to `pct`, with its figure inside. */
export function Ring({
	size,
	pct,
	color = colors.accent,
	index = 0,
	children,
}: {
	size: number;
	pct: number | undefined;
	color?: string;
	index?: number;
	children?: ReactNode;
}) {
	const grow = useGrow(index * 90);
	const weight = Math.round(size / 9);
	const box = { width: size, height: size };
	return (
		<View style={box}>
			<View
				style={[
					styles.layer,
					box,
					styles.ringTrack,
					{ borderRadius: size / 2, borderWidth: weight },
				]}
			/>
			<Arc
				size={size}
				weight={weight}
				pct={pct ?? 0}
				color={color}
				grow={grow}
			/>
			<View style={[styles.layer, box, styles.center]}>{children}</View>
		</View>
	);
}

// ─── pips ───────────────────────────────────────────────────────────────────

/** A grade on a fixed scale: `of` pips, the first `level` of them filled. */
export function Pips({
	level,
	of = 5,
	color = colors.ink,
}: { level: number; of?: number; color?: string }) {
	return (
		<View style={styles.pips}>
			{Array.from({ length: of }, (_, i) => (
				<View
					// A fixed run of identical pips: the position is the identity.
					// biome-ignore lint/suspicious/noArrayIndexKey: see above
					key={i}
					style={[styles.pip, i < level && { backgroundColor: color }]}
				/>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	track: { backgroundColor: colors.surface2, overflow: "hidden" },

	layer: { position: "absolute", left: 0, top: 0 },
	clip: { overflow: "hidden" },
	ringTrack: { borderColor: colors.surface2 },
	center: { alignItems: "center", justifyContent: "center" },

	pips: { flexDirection: "row", gap: 2 },
	pip: {
		width: 9,
		height: 6,
		borderRadius: 2,
		backgroundColor: colors.surface2,
	},
});
