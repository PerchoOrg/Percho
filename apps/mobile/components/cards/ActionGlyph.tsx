import Svg, { Circle, Path } from "react-native-svg";

/**
 * The action buttons' drawings: an "i" in a ring for Explore (a compass until
 * phase587; owner's pick "E2 h1 c1" off `/demos/card-button-icons-v1`), one
 * house, a pair of houses, a tower with a mast between two lower buildings for
 * a metro area's cities (phase1532; owner's pick "B" off
 * `/demos/cities-icon-v1`). On the card's round buttons and, since phase725,
 * in the worded buttons at the head of the page after the film.
 */
export function ActionGlyph({
	name,
	color,
}: {
	name: "explore" | "home" | "homes" | "cities";
	color: string;
}) {
	return (
		<Svg
			width={24}
			height={24}
			viewBox="0 0 24 24"
			fill="none"
			stroke={color}
			strokeWidth={1.9}
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			{name === "explore" && (
				<>
					<Circle cx={12} cy={12} r={9} />
					<Path d="M12 11.2v5.3" />
					<Circle cx={12} cy={7.9} r={1.25} fill={color} stroke="none" />
				</>
			)}
			{name === "home" && (
				<>
					<Path d="M3.5 11L12 4l8.5 7" />
					<Path d="M5.5 9.8V20h13V9.8" />
					<Path d="M10 20v-5.5h4V20" />
				</>
			)}
			{name === "homes" && (
				<>
					<Path d="M2.5 12.5L8 8l5.5 4.5" />
					<Path d="M4 11.5V19h8v-7.5" />
					<Path d="M12 9l3.5-3 6 5" />
					<Path d="M15 19h5v-8.8" />
				</>
			)}
			{name === "cities" && (
				<>
					<Path d="M2.5 20h19" />
					<Path d="M4 20v-6.5h4" />
					<Path d="M8 20V9h8v11" />
					<Path d="M10 9V5.5h4V9" />
					<Path d="M12 5.5v-3" />
					<Path d="M16 12.5h4V20" />
				</>
			)}
		</Svg>
	);
}
