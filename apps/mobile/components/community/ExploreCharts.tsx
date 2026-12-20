/**
 * The chart the community explore page draws (phase339): a line. Drawn twice
 * — small on the Potential tile, full in its sheet — so it lives here, apart
 * from both.
 *
 * Plain Views, like `components/city/CityCharts.tsx`: the app ships no chart or
 * SVG library. The geometry is `lib/community/explore.ts` (pure, tested).
 */
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { pointAt, strokes } from "../../lib/community/explore";
import { colors } from "../../theme/tokens";

// ─── lines ──────────────────────────────────────────────────────────────────

export interface LineSeries {
	values: readonly number[];
	color: string;
	weight: number;
	/** Mark the last point. */
	endDot?: boolean;
}

/** Series over one shared axis that starts at zero and ends at `max`. */
export function Lines({
	height,
	max,
	series,
}: { height: number; max: number; series: readonly LineSeries[] }) {
	const [width, setWidth] = useState(0);
	return (
		<View
			style={{ height }}
			onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
		>
			{width > 0 &&
				series.map((s) => {
					const end = pointAt(
						s.values,
						s.values.length - 1,
						width,
						height,
						max,
					);
					return (
						<View key={s.color} style={StyleSheet.absoluteFill}>
							{strokes(s.values, width, height, max).map((st) => (
								<View
									key={st.cx}
									style={{
										position: "absolute",
										// A piece runs half a weight past each point, so two
										// pieces meet in a round joint rather than a notch.
										left: st.cx - (st.length + s.weight) / 2,
										top: st.cy - s.weight / 2,
										width: st.length + s.weight,
										height: s.weight,
										borderRadius: s.weight / 2,
										backgroundColor: s.color,
										transform: [{ rotate: `${st.angle}rad` }],
									}}
								/>
							))}
							{s.endDot && (
								<View
									style={[
										styles.endDot,
										{
											left: end.x - 5,
											top: end.y - 5,
											backgroundColor: s.color,
										},
									]}
								/>
							)}
						</View>
					);
				})}
		</View>
	);
}

const styles = StyleSheet.create({
	endDot: {
		position: "absolute",
		width: 10,
		height: 10,
		borderRadius: 5,
		borderWidth: 2,
		borderColor: colors.surface,
	},
});
