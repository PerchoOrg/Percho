/**
 * The language the app is in (phase1123; owner off `/demos/languages-v1`,
 * 2026-12-21). "Same as phone" is what it starts on; each language is written
 * in itself, so the person who reads it finds it whatever the app is in now.
 */
import { LANGS, LANG_NAMES, type Lang } from "@percho/shared/lang";
import {
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { useLangStore } from "../../state/lang";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";

const ROW = 54;
/** The sheet's head, the title and the six rows, with the foot's room. */
const NEEDS = 48 + 40 + ROW * (LANGS.length + 1) + 34;

export function LanguageSheet({
	visible,
	onClose,
}: {
	visible: boolean;
	onClose: () => void;
}) {
	const { height } = useWindowDimensions();
	const phone = useLangStore((s) => s.phone);
	const chosen = useLangStore((s) => s.chosen);
	const choose = useLangStore((s) => s.choose);
	const row = (lang: Lang | null) => (
		<Pressable
			key={lang ?? "phone"}
			style={styles.row}
			onPress={() => {
				choose(lang);
				onClose();
			}}
			accessibilityRole="button"
			accessibilityState={{ selected: chosen === lang }}
		>
			<View>
				{lang === null ? (
					<Text style={styles.name}>Same as phone</Text>
				) : (
					<NativeText style={styles.name}>{LANG_NAMES[lang]}</NativeText>
				)}
				{lang === null && (
					<NativeText style={styles.now}>{LANG_NAMES[phone]}</NativeText>
				)}
			</View>
			{chosen === lang && <NativeText style={styles.check}>✓</NativeText>}
		</Pressable>
	);
	return (
		<BottomSheet
			visible={visible}
			detent={height * 0.5 >= NEEDS ? "medium" : "large"}
			onClose={onClose}
		>
			<Text style={styles.title}>Language</Text>
			<ScrollView contentContainerStyle={styles.list}>
				{row(null)}
				{LANGS.map(row)}
			</ScrollView>
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	title: {
		...textStyles.headline,
		color: colors.ink,
		paddingHorizontal: 20,
		paddingBottom: 6,
	},
	list: { paddingHorizontal: 20, paddingBottom: 34 },
	row: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: ROW,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	name: { ...textStyles.body, color: colors.ink },
	now: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	check: { ...textStyles.headline, color: colors.accent },
});
