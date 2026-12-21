/**
 * A two-thumb slider over a row of stops — Search's Price (phase1095).
 *
 * Owner, 2026-12-21: 「price不能用拖拽的bar吗更flexible」. It stood here once
 * before (phase742), under a bar chart of the asking prices; on the phone he
 * wanted the price plain (phase744: 「price进去直接给区间就好 不用图」) and both
 * went, the chart and the slider. The slider is back on his word; the chart
 * is not.
 *
 * The responder system and plain Views, as before: the app has no slider and
 * a native one would need a store build, and this works inside the sheet's
 * Modal. It moves by whole stops — a price is a round figure. `onChange`
 * follows the finger; `onRelease` says where it was let go, so the list and
 * the server are asked once, not at every stop.
 */
import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
import { colors } from "../../theme/tokens";

const THUMB = 30;
/** A thumb is easier to catch than it looks. */
const SLOP = 12;

export function RangeSlider({
	stops,
	low,
	high,
	onChange,
	onRelease,
	accessibilityLabel,
}: {
	/** The index of the last stop; the first is 0. */
	stops: number;
	low: number;
	high: number;
	onChange: (low: number, high: number) => void;
	onRelease: (low: number, high: number) => void;
	accessibilityLabel: string;
}) {
	const [width, setWidth] = useState(0);
	// The responders are made once; they read what is current through this.
	const now = useRef({ low, high, width, stops, onChange, onRelease });
	now.current = { low, high, width, stops, onChange, onRelease };

	const responders = useMemo(() => {
		const make = (which: "low" | "high") => {
			let from = 0;
			return PanResponder.create({
				onStartShouldSetPanResponder: () => true,
				onMoveShouldSetPanResponder: () => true,
				onPanResponderTerminationRequest: () => false,
				onPanResponderGrant: () => {
					from = now.current[which];
				},
				onPanResponderMove: (_e, g) => {
					const c = now.current;
					if (c.width <= 0) return;
					const at = Math.round(from + (g.dx / c.width) * c.stops);
					// Kept here as well as sent: a finger let go before the
					// screen draws again must still report where it stopped.
					if (which === "low") {
						const next = Math.max(0, Math.min(c.high - 1, at));
						if (next !== c.low) {
							c.low = next;
							c.onChange(next, c.high);
						}
					} else {
						const next = Math.min(c.stops, Math.max(c.low + 1, at));
						if (next !== c.high) {
							c.high = next;
							c.onChange(c.low, next);
						}
					}
				},
				onPanResponderRelease: () =>
					now.current.onRelease(now.current.low, now.current.high),
				onPanResponderTerminate: () =>
					now.current.onRelease(now.current.low, now.current.high),
			});
		};
		return { low: make("low"), high: make("high") };
	}, []);

	const x = (stop: number) => (stops > 0 ? (stop / stops) * width : 0);
	return (
		<View
			style={styles.wrap}
			onLayout={(e) => setWidth(e.nativeEvent.layout.width - THUMB)}
			accessibilityRole="adjustable"
			accessibilityLabel={accessibilityLabel}
		>
			<View style={styles.track} />
			<View
				style={[
					styles.between,
					{ left: THUMB / 2 + x(low), width: Math.max(0, x(high) - x(low)) },
				]}
			/>
			{(["low", "high"] as const).map((which) => (
				<View
					key={which}
					style={[styles.thumb, { left: x(which === "low" ? low : high) }]}
					hitSlop={SLOP}
					{...responders[which].panHandlers}
				/>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { height: THUMB + 14, justifyContent: "center" },
	track: {
		position: "absolute",
		left: THUMB / 2,
		right: THUMB / 2,
		height: 4,
		borderRadius: 2,
		backgroundColor: colors.border,
	},
	between: {
		position: "absolute",
		height: 4,
		backgroundColor: colors.accent,
	},
	thumb: {
		position: "absolute",
		width: THUMB,
		height: THUMB,
		borderRadius: THUMB / 2,
		backgroundColor: colors.surface,
		borderWidth: 1,
		borderColor: colors.border,
		shadowColor: "#000",
		shadowOpacity: 0.22,
		shadowRadius: 3,
		shadowOffset: { width: 0, height: 2 },
		elevation: 3,
	},
});
