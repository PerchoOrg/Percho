/**
 * What homes have cost, month by month, on a line a finger is drawn along
 * (phase1596) — in Explore's Price section, on a community's page, a city's
 * and a metro area's.
 *
 * In the place of a picture two thumbs wide that said "+60% since 2020"
 * (owner, 2026-12-31: 「价格走势截图不好看也不好用」). The finger moves a month
 * at a time and the price over the line follows; let go, and it is the newest
 * month again. The dashed line is the metro area's, moved to start where the
 * place's does, so that what is seen is which has risen more. What each says
 * is `lib/place/price-trend.ts`.
 *
 * The pan is `Slider.tsx`'s — sideways it is the line's, up or down the
 * page's — and a finger that rests on the line takes it too.
 */
import type { PriceTrend as Trend } from "@percho/shared/price-trend";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { useRowTouch } from "../../lib/gesture/row-touch";
import {
	EDGE,
	PLOT_H,
	type Range,
	type TrendShape,
	type TrendSource,
	cutTrend,
	linePath,
	mixShapes,
	monthAt,
	rangeFor,
	rangesOf,
	readTrend,
	trendShape,
	trendSources,
	washPath,
	xOf,
} from "../../lib/place/price-trend";
import { colors, explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, useTx } from "../Text";

/** Sideways this far and the drag is the line's; up or down, the page's. */
const TAKE_X = 4;
const LEAVE_Y = 14;
/** A finger resting this long is on the line, wherever it goes next. */
const REST_MS = 180;
const DRAW_MS = 900;
const TURN_MS = 420;
const PIN = 13;

/** The two strokes. Alone, so that a finger moving over them draws neither again. */
const Strokes = memo(function Strokes({
	shape,
	width,
}: {
	shape: Pick<TrendShape, "own" | "base">;
	width: number;
}) {
	return (
		<Svg width={width} height={PLOT_H}>
			<Defs>
				<LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
					<Stop offset="0" stopColor={explore.costBar2} stopOpacity={0.38} />
					<Stop offset="1" stopColor={explore.costBar2} stopOpacity={0} />
				</LinearGradient>
			</Defs>
			<Path d={washPath(shape.own, width)} fill="url(#wash)" />
			{shape.base && (
				<Path
					d={linePath(shape.base, width)}
					fill="none"
					stroke={colors.ink3}
					strokeOpacity={0.75}
					strokeWidth={1.5}
					strokeDasharray="4 4"
				/>
			)}
			<Path
				d={linePath(shape.own, width)}
				fill="none"
				stroke={colors.accent}
				strokeWidth={2.5}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</Svg>
	);
});

/** The shape on the screen on its way to `to`: a range or a line taken for another. */
function useTurning(
	to: TrendShape,
	still: boolean,
): Pick<TrendShape, "own" | "base"> {
	const [shown, setShown] = useState<Pick<TrendShape, "own" | "base">>(to);
	const last = useRef(shown);
	last.current = shown;
	const first = useRef(true);
	useEffect(() => {
		if (first.current || still) {
			first.current = false;
			setShown(to);
			return;
		}
		const from = { ...last.current, at: [] };
		const began = Date.now();
		let frame = requestAnimationFrame(function step() {
			const part = Math.min(1, (Date.now() - began) / TURN_MS);
			setShown(part < 1 ? mixShapes(from, to, 1 - (1 - part) ** 3) : to);
			if (part < 1) frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	}, [to, still]);
	return shown;
}

export function PriceTrend({ trend }: { trend: Trend }) {
	const say = useTx();
	const still = useReducedMotion();
	const sources = trendSources(trend);
	const [source, setSource] = useState<TrendSource>(
		sources[0]?.source ?? "area",
	);
	const [asked, setAsked] = useState<Range | undefined>(undefined);
	const line = trend[source];
	const range = line ? rangeFor(line, asked) : 0;
	const cut = useMemo(
		() => cutTrend(trend, source, range),
		[trend, source, range],
	);
	const [held, setHeld] = useState<number | null>(null);
	const [width, setWidth] = useState(0);
	const shape = useMemo(
		() => (cut ? trendShape(cut) : { own: [], base: null, at: [] }),
		[cut],
	);
	const shown = useTurning(shape, still);

	// Drawn from the left the first time it is there to be seen.
	const drawn = useRef(new Animated.Value(still ? 1 : 0)).current;
	useEffect(() => {
		if (width > 0)
			Animated.timing(drawn, {
				toValue: 1,
				duration: DRAW_MS,
				easing: Easing.bezier(0.3, 0, 0.2, 1),
				// A width is layout; the native driver cannot move it.
				useNativeDriver: false,
			}).start();
	}, [drawn, width]);

	// The pans are made once; they read what is current through this.
	const months = cut?.k.length ?? 0;
	const now = useRef({ width, months });
	now.current = { width, months };
	const pan = useMemo(() => {
		const hold = (x: number) => {
			const { width, months } = now.current;
			if (width > 0 && months > 1) setHeld(monthAt(x, months, width));
		};
		const along = () =>
			Gesture.Pan()
				.runOnJS(true)
				.onStart((e) => hold(e.x))
				.onUpdate((e) => hold(e.x))
				// Of the two, the one that did not get the finger ends without this.
				.onEnd(() => setHeld(null));
		return Gesture.Race(
			along().activeOffsetX([-TAKE_X, TAKE_X]).failOffsetY([-LEAVE_Y, LEAVE_Y]),
			along().activateAfterLongPress(REST_MS),
		);
	}, []);
	// On a feed card's page a sideways drag turns the page; not from here.
	const rowTouch = useRowTouch();

	if (!cut || !line) return null;
	const last = months - 1;
	const at = Math.min(held ?? last, last);
	const read = readTrend(cut, held === null ? null : at);
	const pinX = xOf(at, months, width);
	const step = (by: number) => {
		const to = Math.max(0, Math.min(last, at + by));
		setHeld(to === last ? null : to);
	};
	return (
		<View style={styles.wrap}>
			{sources.length > 1 && (
				<View style={styles.sources}>
					{sources.map((s) => (
						<Pressable
							key={s.source}
							style={[styles.source, s.source === source && styles.sourceOn]}
							onPress={() => {
								setHeld(null);
								setSource(s.source);
							}}
							accessibilityRole="tab"
							accessibilityState={{ selected: s.source === source }}
							hitSlop={6}
						>
							<Text
								style={[
									styles.sourceWord,
									s.source === source && styles.sourceWordOn,
								]}
							>
								{s.label}
							</Text>
						</Pressable>
					))}
				</View>
			)}
			<View style={styles.read}>
				{read.price ? (
					<>
						<Text style={styles.price}>{read.price}</Text>
						<Text style={styles.month}>{read.month}</Text>
					</>
				) : (
					<Text style={styles.whose} numberOfLines={1}>
						{read.whose}
					</Text>
				)}
				<View style={styles.changed}>
					<Text style={styles.change}>{read.change}</Text>
					<Text style={styles.since}>{read.since}</Text>
				</View>
			</View>
			<GestureDetector gesture={pan}>
				<View
					style={styles.plot}
					collapsable={false}
					{...rowTouch}
					onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
					accessible
					accessibilityRole="adjustable"
					accessibilityLabel={say("Price history")}
					accessibilityValue={{
						text: `${say(read.month)}, ${read.price ?? ""} ${read.change}`,
					}}
					accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
					onAccessibilityAction={(e) =>
						step(e.nativeEvent.actionName === "increment" ? 12 : -12)
					}
				>
					{width > 0 && (
						<>
							<Animated.View
								style={{
									height: PLOT_H,
									overflow: "hidden",
									width: drawn.interpolate({
										inputRange: [0, 1],
										outputRange: [0, width],
									}),
								}}
							>
								<Strokes shape={shown} width={width} />
							</Animated.View>
							{held !== null && <View style={[styles.hair, { left: pinX }]} />}
							<View
								style={[
									styles.pin,
									{ left: pinX, top: shape.at[at] ?? PLOT_H },
								]}
							/>
						</>
					)}
				</View>
			</GestureDetector>
			{(!!read.sold || !!read.base) && (
				<View style={styles.keys}>
					{!!read.sold && (
						<View style={styles.key}>
							<View style={styles.keyLine} />
							<Text style={styles.keyWord}>{read.sold}</Text>
						</View>
					)}
					{read.base && (
						<View style={styles.key}>
							<View style={styles.keyDash} />
							<View style={styles.keyDash} />
							<Text style={styles.keyWord}>{read.base.name}</Text>
							<Text style={styles.keyFigure}>{read.base.change}</Text>
						</View>
					)}
				</View>
			)}
			<View style={styles.ranges}>
				{rangesOf(line).map((r) => (
					<Pressable
						key={r}
						style={[styles.range, r === range && styles.rangeOn]}
						onPress={() => {
							setHeld(null);
							setAsked(r);
						}}
						accessibilityRole="button"
						accessibilityState={{ selected: r === range }}
						hitSlop={{ top: 6, bottom: 8 }}
					>
						<Text style={[styles.rangeWord, r === range && styles.rangeWordOn]}>
							{r === 0 ? "All" : `${r}Y`}
						</Text>
					</Pressable>
				))}
			</View>
		</View>
	);
}

const figures = { fontVariant: ["tabular-nums" as const] };
const styles = StyleSheet.create({
	wrap: { marginTop: 10 },
	sources: {
		flexDirection: "row",
		gap: 16,
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
		marginBottom: 6,
	},
	source: {
		paddingTop: 4,
		paddingBottom: 7,
		marginBottom: -1,
		borderBottomWidth: 2,
		borderBottomColor: "transparent",
	},
	sourceOn: { borderBottomColor: colors.accent },
	sourceWord: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 17,
		fontWeight: "600",
		color: colors.ink3,
	},
	sourceWordOn: { color: colors.accent },
	read: { flexDirection: "row", alignItems: "baseline", gap: 6 },
	price: {
		...textStyles.footnote,
		...figures,
		fontSize: 17,
		lineHeight: 22,
		fontWeight: "800",
		color: colors.ink,
	},
	month: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	whose: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 22,
		fontWeight: "600",
		color: colors.ink,
		flexShrink: 1,
	},
	changed: {
		flexDirection: "row",
		alignItems: "baseline",
		gap: 4,
		marginLeft: "auto",
	},
	change: {
		...textStyles.footnote,
		...figures,
		fontSize: 14,
		fontWeight: "700",
		color: colors.accent,
	},
	since: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	// Out over the card's padding: the line's own clear ends are that wide.
	plot: { height: PLOT_H, marginTop: 2, marginHorizontal: -EDGE },
	hair: {
		position: "absolute",
		top: 0,
		bottom: 0,
		width: 1,
		marginLeft: -0.5,
		backgroundColor: colors.accent,
		opacity: 0.55,
	},
	pin: {
		position: "absolute",
		width: PIN,
		height: PIN,
		marginLeft: -PIN / 2,
		marginTop: -PIN / 2,
		borderRadius: PIN / 2,
		borderWidth: 2.5,
		borderColor: colors.surface,
		backgroundColor: colors.accent,
	},
	keys: {
		flexDirection: "row",
		flexWrap: "wrap",
		columnGap: 12,
		rowGap: 2,
		marginTop: 4,
	},
	key: { flexDirection: "row", alignItems: "center", gap: 3 },
	keyLine: {
		width: 12,
		height: 2.5,
		borderRadius: 1.25,
		marginRight: 2,
		backgroundColor: colors.accent,
	},
	keyDash: { width: 5, height: 1.5, backgroundColor: colors.ink3 },
	keyWord: {
		...textStyles.note,
		...figures,
		fontSize: 12,
		lineHeight: 17,
		color: colors.ink2,
		marginLeft: 2,
	},
	keyFigure: {
		...textStyles.note,
		...figures,
		fontSize: 12,
		lineHeight: 17,
		fontWeight: "600",
		color: colors.ink,
	},
	ranges: {
		flexDirection: "row",
		gap: 4,
		padding: 2,
		borderRadius: 9,
		marginTop: 7,
		backgroundColor: explore.chip,
	},
	range: {
		flex: 1,
		height: 26,
		borderRadius: 7,
		alignItems: "center",
		justifyContent: "center",
	},
	rangeOn: {
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.14,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
		elevation: 1,
	},
	rangeWord: {
		...textStyles.footnote,
		fontSize: 12.5,
		lineHeight: 16,
		fontWeight: "600",
		color: colors.ink2,
	},
	rangeWordOn: { color: colors.ink },
});
