/**
 * Who took the Google photo on screen, in small type at the frame's lower
 * right (phase1067).
 *
 * Google's Places policies ask for the author wherever a Places photo is
 * shown; the owner's form, off `/demos/photo-credit-v2`, is the author and
 * "Google Photo" and nothing else, tight to the corner (「google photo： 作者
 * 紧靠右下角」). Drawn by the phone, not burned into the film: the card and
 * the full-screen player crop a film differently and keep different controls
 * at the bottom, so only the screen knows where its corner is.
 *
 * A photograph on the card of a place with no film may be a listing's
 * (phase1554): the server then sends the whole line (`line`).
 *
 * The caller places it (`style`) and says which credit is on screen; the
 * timings come with the film (`frameCredits`, `apps/web/lib/feed/photo-credits.ts`).
 */
import { type StyleProp, StyleSheet, Text, type TextStyle } from "react-native";
import { fonts } from "../theme/tokens";

export function FrameCredit({
	author,
	line,
	style,
}: {
	/** The whole credit, said as it is sent; `author` is then not read. */
	line?: string | undefined;
	/** The photographer, or nothing when the shot on screen is not a Google photo. */
	author?: string | null | undefined;
	style: StyleProp<TextStyle>;
}) {
	if (!author && !line) return null;
	return (
		<Text
			style={[styles.credit, style]}
			numberOfLines={1}
			pointerEvents="none"
			accessibilityLabel={line ?? `Photo by ${author} on Google`}
		>
			{line ?? `Google Photo: ${author}`}
		</Text>
	);
}

const styles = StyleSheet.create({
	credit: {
		position: "absolute",
		maxWidth: "70%",
		fontFamily: fonts.ui,
		fontSize: 9,
		lineHeight: 11,
		// Faint on purpose — the owner's B off `/demos/photo-credit-v5`
		// (「字再浅一点 不要影响视频体验」): read when looked for, not seen while watching.
		color: "rgba(255,255,255,0.4)",
		textShadowColor: "rgba(0,0,0,0.25)",
		textShadowOffset: { width: 0, height: 0.5 },
		textShadowRadius: 1,
		zIndex: 4,
	},
});
