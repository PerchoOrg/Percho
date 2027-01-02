/**
 * "Pending" or "Under contract" beside a home's price where an agent chooses
 * homes to send (phase1676): one in twenty-four of those for sale here is
 * spoken for, and only its page said so. Nothing for one that is not.
 */
import { fmlsStatusLabel } from "@percho/shared/fmls";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function StatusTag({ status }: { status?: string | null | undefined }) {
	const mark = fmlsStatusLabel(status);
	return mark ? (
		<View style={styles.tag}>
			<Text style={styles.txt}>{mark}</Text>
		</View>
	) : null;
}

const styles = StyleSheet.create({
	tag: {
		borderWidth: 1,
		borderColor: colors.seriesMuted,
		borderRadius: 5,
		paddingHorizontal: 6,
		paddingVertical: 1,
	},
	txt: { ...textStyles.note, fontWeight: "600", color: colors.ink },
});
