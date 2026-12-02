/**
 * FmlsDisclosure — the FMLS logo with "Listings marked with the FMLS logo come
 * from FMLS." (VOW rule 12.3(i)), the FMLS IDX disclosure (rule 13.7(e)) and
 * the Technical Entity statement (rule 13.8). Same wording as the web app's, from
 * `@percho/shared/fmls`; this only lays it out.
 *
 *   variant="results"  under a list of listing previews (Saved, Search, Compare)
 *   variant="detail"   at the bottom of the listing screen
 *
 * Render it only when an FMLS listing is on screen — callers gate on the
 * listing's `mlsNumber`.
 */
import {
	FMLS_DMCA_URL,
	FMLS_LOGO_STATEMENT,
	FMLS_RESULTS_DISCLOSURE,
	type LinkedText,
	TECHNICAL_ENTITY_STATEMENT,
	fmlsDetailDisclosure,
} from "@percho/shared/fmls";
import {
	type StyleProp,
	StyleSheet,
	Text,
	View,
	type ViewStyle,
} from "react-native";
import { openLink } from "../lib/open-link";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { FmlsLogo } from "./FmlsListingTag";

export function FmlsDisclosure({
	variant,
	style,
}: {
	variant: "results" | "detail";
	style?: StyleProp<ViewStyle>;
}) {
	const text: LinkedText =
		variant === "detail"
			? fmlsDetailDisclosure(new Date().getFullYear())
			: FMLS_RESULTS_DISCLOSURE;
	return (
		<View style={[styles.wrap, style]}>
			<View style={styles.logoRow}>
				<FmlsLogo />
				<Text style={[styles.text, styles.logoText]}>
					{FMLS_LOGO_STATEMENT}
				</Text>
			</View>
			<Text style={styles.text}>
				{text.before}
				<Text
					style={styles.link}
					accessibilityRole="link"
					onPress={() => {
						void openLink(FMLS_DMCA_URL);
					}}
				>
					{text.link}
				</Text>
				{text.after}
			</Text>
			<Text style={styles.text}>{TECHNICAL_ENTITY_STATEMENT}</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { gap: 6 },
	logoRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	logoText: { flexShrink: 1 },
	text: {
		...textStyles.footnote,
		fontSize: 13,
		lineHeight: 19,
		color: colors.ink2,
	},
	link: { textDecorationLine: "underline" },
});
