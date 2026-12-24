/**
 * FmlsListingTag — what every FMLS listing carries wherever the app shows it,
 * as on the web (`apps/web/.../FmlsListingTag.tsx`): the FMLS logo (VOW rule
 * 12.3(i)), the FMLS number (IDX 13.7.b) and the date the listing was last
 * updated from FMLS (VOW 12.3(h)) — and, ahead of them, its status when it is
 * under contract or pending. Renders nothing without an FMLS number.
 *
 *   tone="light"  white text, on a card's dark scrim
 *   tone="dark"   ink text, on a page
 */
import {
	fmlsNumberLabel,
	fmlsStatusLabel,
	fmlsUpdatedLabel,
} from "@percho/shared/fmls";
import {
	Image,
	type StyleProp,
	StyleSheet,
	Text,
	View,
	type ViewStyle,
} from "react-native";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";

const LOGO = require("../assets/fmls-logo.png");
/** FMLS's IDX logo (2026-12-07 email), trimmed to 480 × 105. */
const LOGO_RATIO = 480 / 105;

/**
 * The FMLS IDX logo as FMLS supplied it, on a white chip so it stays legible over
 * a photo as well as on a page.
 */
export function FmlsLogo({ height = 14 }: { height?: number }) {
	return (
		<View style={styles.chip}>
			<Image
				resizeMethod="resize"
				source={LOGO}
				style={{ height, width: Math.round(height * LOGO_RATIO) }}
				resizeMode="contain"
				accessibilityLabel="FMLS IDX"
			/>
		</View>
	);
}

export function FmlsListingTag({
	mlsNumber,
	updatedAt,
	status,
	tone,
	style,
}: {
	mlsNumber: string | null | undefined;
	updatedAt: string | null | undefined;
	status?: string | null;
	tone: "light" | "dark";
	style?: StyleProp<ViewStyle>;
}) {
	const number = fmlsNumberLabel(mlsNumber);
	if (!number) return null;
	const updated = fmlsUpdatedLabel(updatedAt);
	const mark = fmlsStatusLabel(status);
	const text = tone === "light" ? styles.light : styles.dark;
	return (
		<View style={[styles.row, style]}>
			{mark ? (
				<View style={styles.mark}>
					<Text style={styles.markText}>{mark}</Text>
				</View>
			) : null}
			<FmlsLogo />
			<Text style={[styles.text, text]} numberOfLines={1}>
				{updated ? `${number} · ${updated}` : number}
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	row: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
	chip: {
		backgroundColor: "#FFFFFF",
		borderRadius: 3,
		paddingHorizontal: 3,
		paddingVertical: 2,
	},
	text: { ...textStyles.footnote, fontSize: 13, lineHeight: 18, flexShrink: 1 },
	// White with ink, like the logo chip: legible on a film and on a page.
	mark: {
		backgroundColor: "#FFFFFF",
		borderRadius: 3,
		paddingHorizontal: 5,
		paddingVertical: 2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.ink2,
	},
	markText: {
		...textStyles.footnote,
		fontSize: 12,
		lineHeight: 16,
		fontWeight: "600",
		color: colors.ink,
	},
	light: { color: "rgba(255,255,255,0.8)" },
	dark: { color: colors.ink2 },
});
