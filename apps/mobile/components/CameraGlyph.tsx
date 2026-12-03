import Svg, { Circle, Path } from "react-native-svg";
import { colors } from "../theme/tokens";

/** Phosphor's "camera" outline, drawn at the label's size. */
export function CameraGlyph() {
	return (
		<Svg width={20} height={20} viewBox="0 0 256 256" fill="none">
			<Path
				d="M208 208H48a16 16 0 0 1-16-16V80a16 16 0 0 1 16-16h32l16-24h64l16 24h32a16 16 0 0 1 16 16v112a16 16 0 0 1-16 16Z"
				stroke={colors.cta}
				strokeWidth={20}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<Circle cx={128} cy={132} r={36} stroke={colors.cta} strokeWidth={20} />
		</Svg>
	);
}
