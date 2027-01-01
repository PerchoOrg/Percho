/**
 * Call and Email, under a message field (phase1137). Owner, 2026-12-21:
 * 「message > call > email, but we need all of them somewhere available for
 * buyers to contact」. Call shows only for an agent who gave a phone.
 */
import { Pressable, StyleSheet, View } from "react-native";
import { callAgent, emailAgent } from "../../lib/agent/contact";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export function Reach({
	phone,
	email,
}: {
	phone?: string | null;
	email: string;
}) {
	return (
		<View style={styles.row}>
			{phone ? (
				<Pressable
					style={styles.pill}
					onPress={() => callAgent(phone)}
					accessibilityRole="button"
				>
					<Text style={styles.txt}>Call</Text>
				</Pressable>
			) : null}
			<Pressable
				style={styles.pill}
				onPress={() => emailAgent(email)}
				accessibilityRole="button"
			>
				<Text style={styles.txt}>Email</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	row: { flexDirection: "row", gap: 10 },
	pill: {
		flex: 1,
		height: 44,
		borderRadius: radii.pill,
		borderWidth: 1,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	txt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
});
