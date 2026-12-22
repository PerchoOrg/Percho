/** The message field and its round green button (phase1137). */
import { MESSAGE_MAX } from "@percho/shared/messages";
import { Pressable, StyleSheet, View } from "react-native";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, TextInput } from "../Text";

export function Composer({
	value,
	onChange,
	onSend,
	sending,
	placeholder,
}: {
	value: string;
	onChange: (text: string) => void;
	onSend: () => void;
	sending: boolean;
	placeholder: string;
}) {
	const off = sending || value.trim() === "";
	return (
		<View style={styles.field}>
			<TextInput
				style={styles.input}
				value={value}
				onChangeText={onChange}
				placeholder={placeholder}
				placeholderTextColor={colors.ink3}
				maxLength={MESSAGE_MAX}
				multiline
			/>
			<Pressable
				style={[styles.send, off && styles.sendOff]}
				onPress={() => {
					haptics.press();
					onSend();
				}}
				disabled={off}
				hitSlop={8}
				accessibilityRole="button"
				accessibilityLabel="Send"
				accessibilityState={{ disabled: off }}
			>
				<Text style={styles.arrow}>↑</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	field: {
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 8,
		minHeight: 48,
		borderRadius: 24,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.surface,
		paddingLeft: 16,
		paddingRight: 5,
		paddingVertical: 5,
	},
	/** The first line stands in the middle of the 36 pt button. */
	input: {
		...textStyles.body,
		color: colors.ink,
		flex: 1,
		minHeight: 36,
		maxHeight: 128,
		paddingTop: 7,
		paddingBottom: 7,
	},
	send: {
		width: 36,
		height: 36,
		borderRadius: 18,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	sendOff: { backgroundColor: colors.border },
	arrow: {
		color: colors.onCard,
		fontSize: 20,
		lineHeight: 24,
		fontWeight: "700",
	},
});
