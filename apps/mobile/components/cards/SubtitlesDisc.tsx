import { Pressable } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { redline } from "../../theme/tokens";
import { CORNER_DISC_STYLE } from "./CardCorner";

/** The two C's. */
const LETTERS = "M10.6 10.4a2.3 2.3 0 1 0 0 3.2M17.4 10.4a2.3 2.3 0 1 0 0 3.2";
/** The letters on the filled plate: the disc's own dark. */
const CUT = "#1B1A18";

/**
 * A film's subtitles, on or off (phase1607; owner's pick "G" off
 * `/demos/subtitle-switch-v2`, 2026-12-31): one of the corner's discs, right
 * over the words it is for. Filled while they are on; an outline struck
 * through, as the speaker's, when they are not. It picks no language: that is
 * on Settings (「你不可能在屏幕上选择语言」).
 */
export function SubtitlesDisc({
	on,
	onPress,
	onTouchStart,
}: {
	on: boolean;
	onPress: () => void;
	/** Arms the stack's `tapSlot`, as a corner disc's does. */
	onTouchStart?: () => void;
}) {
	return (
		<Pressable
			onTouchStart={onTouchStart}
			onPress={onTouchStart ? undefined : onPress}
			accessibilityRole="switch"
			accessibilityLabel="Subtitles"
			accessibilityState={{ checked: on }}
			hitSlop={8}
			style={({ pressed }) => [CORNER_DISC_STYLE, pressed && { opacity: 0.7 }]}
		>
			<Svg
				width={23}
				height={23}
				viewBox="0 0 24 24"
				fill="none"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				{on ? (
					<>
						<Rect
							x={2}
							y={4.5}
							width={20}
							height={15}
							rx={4}
							fill={redline.onPhoto}
						/>
						<Path d={LETTERS} stroke={CUT} strokeWidth={2} />
					</>
				) : (
					<>
						<Rect
							x={2.5}
							y={5}
							width={19}
							height={14}
							rx={3.5}
							stroke={redline.onPhoto}
							strokeWidth={1.9}
						/>
						<Path
							d={`${LETTERS}M3.5 21.5 20.5 2.5`}
							stroke={redline.onPhoto}
							strokeWidth={1.9}
						/>
					</>
				)}
			</Svg>
		</Pressable>
	);
}
