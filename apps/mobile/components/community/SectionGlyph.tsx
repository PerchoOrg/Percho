/**
 * The line drawings on a community's Explore sections (phase1540): one in
 * each section's head, and one a figure where a row of figures would read as
 * a table (owner, 2026-12-30: 「整体感觉还是内容平了一些，大片大片的文字和数字」).
 *
 * Drawn as paths: the app's icon font is Phosphor's fill weight cut down to
 * the glyphs the cards use, and these are outlines it does not hold.
 */
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { SectionIcon } from "../../lib/community/sections";
import { colors } from "../../theme/tokens";

const PATHS: Record<SectionIcon, readonly string[]> = {
	tag: [
		"M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z",
		"M7 7h.01",
	],
	home: ["M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M9 22V12h6v10"],
	users: [
		"M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2",
		"M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
	],
	school: [
		"M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z",
		"M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z",
	],
	pin: ["M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"],
	car: ["M5 17H3v-5l2-5h14l2 5v5h-2M7 17h10"],
	report: [
		"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z",
		"M14 2v6h6M16 13H8M16 17H8",
	],
	area: [
		"M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3",
	],
	bed: ["M2 19v-8a3 3 0 0 1 3-3h10a5 5 0 0 1 5 5v6M2 15h20M22 15v4M6 11.5h4"],
	lot: ["M12 22v-6M12 3l5 6h-2.5l4.5 7H5l4.5-7H7z"],
	road: ["M5 22L8 2M19 22L16 2M12 4v3M12 10.5v3M12 17v3"],
	work: ["M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"],
	shop: [
		"M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0",
	],
	city: [
		"M3 22V9l6-3v16M9 22V3l7 3v16M16 22V11l5 2v9M2 22h20M12 9h.01M12 13h.01M12 17h.01",
	],
	plane: [
		"M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z",
	],
};

export function SectionGlyph({
	name,
	size = 16,
	color = colors.accent,
}: {
	name: SectionIcon;
	size?: number;
	color?: string;
}) {
	const line = {
		stroke: color,
		strokeWidth: 2,
		strokeLinecap: "round" as const,
		strokeLinejoin: "round" as const,
		fill: "none",
	};
	return (
		<Svg width={size} height={size} viewBox="0 0 24 24">
			{PATHS[name].map((d) => (
				<Path key={d} d={d} {...line} />
			))}
			{name === "users" && <Circle cx={9} cy={7} r={4} {...line} />}
			{name === "pin" && <Circle cx={12} cy={10} r={3} {...line} />}
			{name === "car" && (
				<>
					<Circle cx={7} cy={17} r={2} {...line} />
					<Circle cx={17} cy={17} r={2} {...line} />
				</>
			)}
			{name === "work" && (
				<Rect x={2} y={7} width={20} height={14} rx={2} {...line} />
			)}
		</Svg>
	);
}
