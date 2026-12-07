/**
 * A two-thumb slider over a row of stops (phase742) — the finder's budget.
 *
 * Written here because the app has no slider and a native one would need a
 * store build; this is the responder system and plain Views, so it goes out
 * with an OTA and works inside the sheet's Modal.
 *
 * It moves by whole stops: a price is a round figure, and the bars above it
 * are counted between the same stops.
 */
import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
import { colors } from "../../theme/tokens";

const THUMB = 28;
/** A thumb is easier to catch than it looks. */
const SLOP = 10;

export function RangeSlider({
	stops,
	low,
	high,
	onChange,
	accessibilityLabel,
}: {
	/** The index of the last stop; the first is 0. */
	stops: number;
	low: number;
	high: number;
	onChange: (low: number, high: number) => void;
	accessibilityLabel: string;
}) {
	const [width, setWidth] = useState(0);
	// The responders are made once; they read what is current through this.
	const now = useRef({ low, high, width, stops, onChange });
	now.current = { low, high, width, stops, onChange };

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
					if (which === "low") {
						const next = Math.max(0, Math.min(c.high - 1, at));
						if (next !== c.low) c.onChange(next, c.high);
					} else {
						const next = Math.min(c.stops, Math.max(c.low + 1, at));
						if (next !== c.high) c.onChange(c.low, next);
					}
				},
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
	wrap: { height: THUMB + 8, justifyContent: "center" },
	track: {
		position: "absolute",
		left: THUMB / 2,
		right: THUMB / 2,
		height: 2,
		backgroundColor: colors.border,
	},
	between: { position: "absolute", height: 2, backgroundColor: colors.accent },
	thumb: {
		position: "absolute",
		width: THUMB,
		height: THUMB,
		borderRadius: THUMB / 2,
		backgroundColor: colors.surface,
		borderWidth: 1.5,
		borderColor: colors.accent,
	},
});
