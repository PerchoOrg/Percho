import { Pressable } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { redline } from "../../theme/tokens";
import { CORNER_DISC, CORNER_DISC_STYLE } from "./CardCorner";

/** The glyph's share of its disc: 18 of 36, two plain bars. */
const GLYPH_SHARE = 18 / 36;

/**
 * Stops a film and keeps it stopped (phase1687; owner, 2027-01-02, on his
 * phone with phase1685: 「但是没法暂停」). A tap on the film turns its picture
 * and a hold stops it only while the finger is down, so nothing on screen said
 * how to stop it, or let it stay so. A stopped film still turns by a tap, and
 * stays stopped: its photographs, one at a time. Beside the subtitles' button
 * on a card; over the full-screen one on a place's page (`TourHero`).
 */
export function PauseDisc({
	paused,
	onPress,
	onTouchStart,
	size = CORNER_DISC,
}: {
	paused: boolean;
	onPress?: () => void;
	/** Arms the stack's `tapSlot`, as a corner disc's does. */
	onTouchStart?: () => void;
	size?: number;
}) {
	const glyph = size * GLYPH_SHARE;
	return (
		<Pressable
			onTouchStart={onTouchStart}
			onPress={onTouchStart ? undefined : onPress}
			accessibilityRole="button"
			accessibilityLabel={paused ? "Play" : "Pause"}
			hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
			style={({ pressed }) => [
				CORNER_DISC_STYLE,
				{ width: size, height: size, borderRadius: size / 2 },
				pressed && { opacity: 0.7 },
			]}
		>
			<Svg
				width={glyph}
				height={glyph}
				viewBox="0 0 24 24"
				fill={redline.onPhoto}
			>
				{paused ? (
					<Path d="M6.5 3.6v16.8a1 1 0 0 0 1.5.86l13.6-8.4a1 1 0 0 0 0-1.72L8 2.74a1 1 0 0 0-1.5.86Z" />
				) : (
					<>
						<Rect x={4.5} y={3} width={5} height={18} rx={1.5} />
						<Rect x={14.5} y={3} width={5} height={18} rx={1.5} />
					</>
				)}
			</Svg>
		</Pressable>
	);
}
