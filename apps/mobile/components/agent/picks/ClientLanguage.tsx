/**
 * The language a client reads their picks in (phase1135; owner, 2026-12-22:
 * 「发送picks的时候agent选择语言 不要在这个网页里给5种语言的选项」): a row on Send
 * picks' letter, which is written in it, and on the page that changes a list
 * already sent. Their page has no choice of its own.
 */
import { LANG_NAMES, type Lang } from "@percho/shared/lang";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { LanguagePicker } from "../../you/LanguageSheet";
import { ui } from "./flow-ui";

export function ClientLanguage({
	value,
	onChange,
}: {
	value: Lang;
	onChange: (lang: Lang) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Pressable
				style={({ pressed }) => [styles.row, pressed && styles.pressed]}
				onPress={() => setOpen(true)}
				accessibilityRole="button"
				accessibilityLabel={`Their language: ${LANG_NAMES[value]}`}
			>
				<View style={ui.rowText}>
					<Text style={ui.rowTitle}>Their language</Text>
					<Text style={ui.rowSub}>Their page, and the tours’ subtitles</Text>
				</View>
				<Text style={styles.value}>{LANG_NAMES[value]} ›</Text>
			</Pressable>
			<LanguagePicker
				visible={open}
				onClose={() => setOpen(false)}
				now={value}
				onChoose={onChange}
			/>
		</>
	);
}

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 12,
		marginBottom: 6,
	},
	pressed: { opacity: 0.6 },
	value: { ...textStyles.body, fontWeight: "600", color: colors.accent },
});
