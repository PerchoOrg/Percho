/**
 * The language the app is in (phase1123; owner off `/demos/languages-v1`,
 * 2026-12-21). It starts on the phone's own; the list had a "Same as phone" row
 * for that until phase1131 (owner: 「去掉"本机语言"这个选项」). Each language is
 * written in itself, so the person who reads it finds it whatever the app is
 * in now.
 */
import { LANGS, LANG_NAMES, type Lang } from "@percho/shared/lang";
import {
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	useWindowDimensions,
} from "react-native";
import { useLangStore } from "../../state/lang";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";

const ROW = 48;
/** The sheet's head, the title and the rows, with the foot's room. */
const NEEDS = 48 + 40 + ROW * LANGS.length + 34;

export function LanguageSheet({
	visible,
	onClose,
}: {
	visible: boolean;
	onClose: () => void;
}) {
	const now = useLangStore((s) => s.lang);
	const choose = useLangStore((s) => s.choose);
	return (
		<LanguagePicker
			visible={visible}
			onClose={onClose}
			now={now}
			onChoose={choose}
		/>
	);
}

/** The same list for any choice of a language: a client's, as their agent sends them picks (phase1135). */
export function LanguagePicker({
	visible,
	onClose,
	now,
	onChoose,
}: {
	visible: boolean;
	onClose: () => void;
	now: Lang;
	onChoose: (lang: Lang) => void;
}) {
	const { height } = useWindowDimensions();
	const row = (lang: Lang) => (
		<Pressable
			key={lang}
			style={styles.row}
			onPress={() => {
				onChoose(lang);
				onClose();
			}}
			accessibilityRole="button"
			accessibilityState={{ selected: now === lang }}
		>
			<NativeText style={styles.name}>{LANG_NAMES[lang]}</NativeText>
			{now === lang && <NativeText style={styles.check}>✓</NativeText>}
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
	check: { ...textStyles.headline, color: colors.accent },
});
