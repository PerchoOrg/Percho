/**
 * A one-thumb slider over a row of stops — the payment calculator's price,
 * down payment and rate (phase1540).
 *
 * The app has no slider and a native one would need a store build, so this is
 * a pan and plain Views, as `components/search/RangeSlider.tsx` is. Its pan is
 * the gesture handler's and not the responder system's, which that one uses in
 * a sheet: this one stands on a pushed page, where iOS takes a drag to the
 * right for the way back, and a responder's touch is taken from it ten points
 * in. A drag up or down from the thumb is still the page's scroll.
 *
 * `onChange` follows the finger. The figure beside it can be typed past either
 * end; the thumb then rests at that end.
 */
import { useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useRowTouch } from "../../lib/gesture/row-touch";
import { colors } from "../../theme/tokens";

const THUMB = 28;
/** Sideways this far and the drag is the thumb's; up or down, the page's. */
const TAKE_X = 4;
const LEAVE_Y = 14;

export function Slider({
	stops,
	at,
	onChange,
	label,
	say,
}: {
	/** The index of the last stop; the first is 0. */
	stops: number;
	at: number;
	onChange: (at: number) => void;
	/** What the thumb is, for VoiceOver: "Home price". */
	label: string;
	/** A stop in words, for VoiceOver: "$900,000". */
	say: (at: number) => string;
}) {
	const [width, setWidth] = useState(0);
	const held = Math.max(0, Math.min(stops, at));
	// The pan is made once; it reads what is current through this.
	const now = useRef({ at: held, width, stops, onChange });
	now.current = { at: held, width, stops, onChange };

	// Where the thumb stood when the drag began. A ref and not a variable of
	// the memo: each of the gesture's callbacks is given its own copy of what
	// it closes over, and one would never see what the other wrote.
	const from = useRef(0);
	const pan = useMemo(
		() =>
			Gesture.Pan()
				.runOnJS(true)
				.activeOffsetX([-TAKE_X, TAKE_X])
				.failOffsetY([-LEAVE_Y, LEAVE_Y])
				.onStart(() => {
					from.current = now.current.at;
				})
				.onUpdate((e) => {
					const c = now.current;
					if (c.width <= 0) return;
					const next = Math.max(
						0,
						Math.min(
							c.stops,
							Math.round(from.current + (e.translationX / c.width) * c.stops),
						),
					);
					if (next !== c.at) {
						c.at = next;
						c.onChange(next);
					}
				}),
		[],
	);
	// On a feed card's page a sideways drag turns the page; not from here.
	const rowTouch = useRowTouch();

	const x = stops > 0 ? (held / stops) * width : 0;
	// VoiceOver's swipe up and down: a twentieth of the way.
	const step = Math.max(1, Math.round(stops / 20));
	return (
		// The pan is the row's and not the thumb's: the thumb moves under the
		// finger, and a drag measured from a view that moves comes out wrong.
		<GestureDetector gesture={pan}>
			<View
				style={styles.wrap}
				collapsable={false}
				{...rowTouch}
				onLayout={(e) => setWidth(e.nativeEvent.layout.width - THUMB)}
			>
				<View style={styles.track} />
				<View style={[styles.done, { width: x }]} />
				<View
					style={[styles.thumb, { left: x }]}
					accessible
					accessibilityRole="adjustable"
					accessibilityLabel={label}
					accessibilityValue={{ text: say(held) }}
					accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
					onAccessibilityAction={(e) =>
						onChange(
							Math.max(
								0,
								Math.min(
									stops,
									held +
										(e.nativeEvent.actionName === "increment" ? step : -step),
								),
							),
						)
					}
				/>
			</View>
		</GestureDetector>
	);
}

const styles = StyleSheet.create({
	wrap: { height: THUMB + 12, justifyContent: "center" },
	track: {
		position: "absolute",
		left: THUMB / 2,
		right: THUMB / 2,
		height: 4,
		borderRadius: 2,
		backgroundColor: colors.border,
	},
	done: {
		position: "absolute",
		left: THUMB / 2,
		height: 4,
		borderRadius: 2,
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
