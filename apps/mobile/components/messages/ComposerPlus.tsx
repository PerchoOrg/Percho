/**
 * The ＋ beside the message field (phase1172; owner, 2026-12-22: 「对话框打开
 * 应该有个加号啥的 可以发送照片视频 picks等等等」, then 「2a」 off
 * `/demos/client-chat-v1`): a grey disc at the field's left that opens a short
 * list standing on it — what can be sent beside words.
 *
 * The list is drawn by the conversation's page (`ThreadPage`), inside the part
 * of it the keyboard pushes up, a fixed step over the foot — so it stands on
 * the ＋ wherever the field is (phase1176). It was a modal placed by measuring
 * the disc, and a modal puts the keyboard away: opened with the keyboard up,
 * the list was left in the middle of the screen while the field dropped back to
 * the foot (owner, on his phone: 「点击加号这两个选项浮在上面很奇怪」).
 *
 * The mark is two bars, as `PlusButton`'s: the app bundles no SVG renderer.
 */
import { createContext, useContext } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export type PlusItem = { label: string; onPress: () => void };

/** The page's way to stand a list on the ＋; null where no page holds one. */
export const PlusListContext = createContext<
	((items: readonly PlusItem[]) => void) | null
>(null);

/** The field's own height: the two stand on one line. */
export const PLUS_DISC = 48;
const ARM = 18;
const STROKE = 2;

export function ComposerPlus({ items }: { items: readonly PlusItem[] }) {
	const open = useContext(PlusListContext);
	if (!open) return null;
	return (
		<Pressable
			style={({ pressed }) => [styles.disc, pressed && styles.down]}
			onPress={() => open(items)}
			onPressIn={() => haptics.press()}
			hitSlop={6}
			accessibilityRole="button"
			accessibilityLabel="Add"
		>
			<View style={[styles.bar, { width: ARM, height: STROKE }]} />
			<View style={[styles.bar, { width: STROKE, height: ARM }]} />
		</Pressable>
	);
}

/** The list over a veil; a tap on the veil closes it. `bottom` is where its foot stands. */
export function PlusList({
	items,
	bottom,
	onClose,
}: {
	items: readonly PlusItem[];
	bottom: number;
	onClose: () => void;
}) {
	return (
		<View style={StyleSheet.absoluteFill}>
			<Pressable
				style={[StyleSheet.absoluteFill, styles.veil]}
				onPress={onClose}
				accessibilityLabel="Close"
			/>
			<View style={[styles.list, { bottom }]}>
				{items.map((item, i) => (
					<Pressable
						key={item.label}
						style={({ pressed }) => [
							styles.item,
							i > 0 && styles.rule,
							pressed && styles.down,
						]}
						onPress={() => {
							onClose();
							item.onPress();
						}}
						accessibilityRole="button"
					>
						<Text style={styles.txt}>{item.label}</Text>
					</Pressable>
				))}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	disc: {
		width: PLUS_DISC,
		height: PLUS_DISC,
		borderRadius: PLUS_DISC / 2,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	bar: {
		position: "absolute",
		borderRadius: STROKE / 2,
		backgroundColor: colors.ink,
	},
	veil: { backgroundColor: "rgba(0,0,0,0.14)" },
	list: {
		position: "absolute",
		left: 16,
		width: 246,
		borderRadius: 16,
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.24,
		shadowRadius: 17,
		shadowOffset: { width: 0, height: 8 },
		elevation: 8,
	},
	item: { minHeight: 52, justifyContent: "center", paddingHorizontal: 16 },
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	txt: { ...textStyles.body, color: colors.ink },
	down: { opacity: 0.6 },
});
