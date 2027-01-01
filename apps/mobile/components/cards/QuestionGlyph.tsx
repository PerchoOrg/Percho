/**
 * The glyphs of the question cards (phase968), drawn as the owner's
 * `Percho-V4.html` draws them: 24-unit outlines, round caps and joins. The
 * answers' glyphs (`QuestionGlyphName`) and the card's own controls — the
 * tick, Skipped, Undo, My picks, close and edit.
 *
 * Paths copied from the design file, unchanged. `react-native-svg` has been in
 * every store build since 1.1.2 (`LaunchAnimation`), so this ships by update.
 */
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { QuestionGlyphName } from "../../lib/feed/card-types";

export type ControlGlyphName =
	| "check"
	| "skip"
	| "undo"
	| "settings"
	| "close"
	| "edit";

export function QuestionGlyph({
	name,
	size = 24,
	color,
	strokeWidth = 1.75,
}: {
	name: QuestionGlyphName | ControlGlyphName;
	size?: number;
	color: string;
	strokeWidth?: number;
}) {
	return (
		<Svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke={color}
			strokeWidth={strokeWidth}
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			{name === "highway" && (
				<Path d="m7.5 3-4 18M16.5 3l4 18M12 3v3m0 4v4m0 4v3M3 7h18M4 7V4.5M20 7V4.5" />
			)}
			{name === "house" && (
				<Path d="M2.1 11.2 12 3l9.9 8.2M4.5 9.3v10a1 1 0 0 0 1 1H10v-6.6h4v6.6h4.5a1 1 0 0 0 1-1v-10" />
			)}
			{name === "laptop" && (
				<>
					<Rect x={4.2} y={4} width={15.6} height={12} rx={1.6} />
					<Path d="m4.2 16-2.5 3.1a.65.65 0 0 0 .5 1h19.6a.65.65 0 0 0 .5-1L19.8 16M10.5 18h3" />
				</>
			)}
			{name === "school" && (
				<Path d="m2 9.4 10-5.5 10 5.5L12 15 2 9.4ZM5.5 11.4v5.2Q12 22 18.5 16.6v-5.2M22 9.4v6.8" />
			)}
			{name === "book" && (
				<Path d="M12 6.5c-2.8-2-5.6-2.3-9.6-1.9v13.8c4-.6 6.8-.3 9.6 1.5 2.8-1.8 5.6-2.1 9.6-1.5V4.6c-4-.4-6.8-.1-9.6 1.9Zm0 0v13" />
			)}
			{name === "leaf" && (
				<Path d="M5.5 18.7C-2 2 16 7.4 20.6 2.8c0 10.5-.3 21-15.1 15.9Zm-2 2.2L16 9.6" />
			)}
			{name === "key" && (
				<>
					<Circle cx={8} cy={15.5} r={4.6} />
					<Path d="m11.4 12.2 8.6-8.6M16.4 7.2l2.6 2.6M13.9 9.7l1.8 1.8" />
				</>
			)}
			{name === "compass" && (
				<>
					<Circle cx={12} cy={12} r={9.4} />
					<Path d="m15.7 8.3-2.4 5-5 2.4 2.4-5z" />
				</>
			)}
			{name === "briefcase" && (
				<>
					<Rect x={3} y={7.5} width={18} height={12.5} rx={2} />
					<Path d="M9 7.5V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6v1.9M3 13h18" />
				</>
			)}
			{name === "check" && (
				<Path d="m5.5 12.4 4.4 4.2L19 7.5" strokeWidth={2.65} />
			)}
			{name === "skip" && <Path d="M5 6v12l10-6zM19 6v12" />}
			{name === "undo" && (
				<Path d="M8 4 3.5 8.5 8 13m-4.5-4.5H15a5.6 5.6 0 1 1 0 11.2h-4" />
			)}
			{name === "settings" && (
				<>
					<Path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
					<Circle cx={8.5} cy={7} r={2.5} />
					<Circle cx={15.5} cy={17} r={2.5} />
				</>
			)}
			{name === "close" && <Path d="m6 6 12 12M6 18 18 6" />}
			{name === "edit" && (
				<Path d="m4.5 14.5 11-11a2 2 0 0 1 2.9 0l2.1 2.1a2 2 0 0 1 0 2.9l-11 11-6.1 1.1 1.1-6.1Zm8.8-8.8 5 5M4.5 14.5l5 5" />
			)}
		</Svg>
	);
}

/** The Percho mark as the design's header draws it: the roof and the bird. */
export function PerchoMark({ width }: { width: number }) {
	return (
		<Svg
			width={width}
			height={(width * 48) / 52}
			viewBox="0 0 52 48"
			fill="none"
		>
			<Path
				d="M3.8 43.3 26 26.2l22.2 17.1"
				stroke="#104C3B"
				strokeLinejoin="round"
				strokeLinecap="round"
				strokeWidth={5.4}
			/>
			<Path
				d="M4.1 21.2 19 11.4C23.9 4.9 28.1 1.3 34 1.8c4.1.2 5.7 2.4 6.9 3.3L46 7.3l-5.1 1.6c.8 9-3.5 15.1-11.4 15.1-3.8 0-7.3-1.4-9.8-4.5L6.2 24.3z"
				fill="#FFB229"
			/>
			<Circle cx={36} cy={6.7} r={1.16} fill="#104C3B" />
		</Svg>
	);
}
