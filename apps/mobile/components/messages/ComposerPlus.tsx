/**
 * The ＋ beside the message field (phase1172; owner, 2026-12-22: 「对话框打开
 * 应该有个加号啥的 可以发送照片视频 picks等等等」, then 「2a」 off
 * `/demos/client-chat-v1`): a grey disc at the field's left that opens a short
 * list over itself — what can be sent beside words. The list is the Agent
 * tab's own (`PlusMenu`), standing on the button instead of hanging from it.
 *
 * The mark is two bars, as `PlusButton`'s: the app bundles no SVG renderer.
 */
import { useRef, useState } from "react";
import {
	Modal,
	Pressable,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export type PlusItem = { label: string; onPress: () => void };

/** The field's own height: the two stand on one line. */
const DISC = 48;
const ARM = 18;
const STROKE = 2;

export function ComposerPlus({ items }: { items: readonly PlusItem[] }) {
	const disc = useRef<View>(null);
	const { height } = useWindowDimensions();
	/** Where the list stands, measured as it opens: the keyboard moves the field. */
	const [at, setAt] = useState<{ left: number; bottom: number } | null>(null);
	const close = () => setAt(null);
	return (
		<>
			<Pressable
				ref={disc}
				style={({ pressed }) => [styles.disc, pressed && styles.down]}
				onPress={() =>
					disc.current?.measureInWindow((x, y) =>
						setAt({ left: x, bottom: height - y + 8 }),
					)
				}
				onPressIn={() => haptics.press()}
				hitSlop={6}
				accessibilityRole="button"
				accessibilityLabel="Add"
			>
				<View style={[styles.bar, { width: ARM, height: STROKE }]} />
				<View style={[styles.bar, { width: STROKE, height: ARM }]} />
			</Pressable>
			<Modal
				visible={at !== null}
				transparent
				animationType="fade"
				onRequestClose={close}
			>
				<Pressable
					style={[StyleSheet.absoluteFill, styles.veil]}
					onPress={close}
					accessibilityLabel="Close"
				/>
				{at ? (
					<View style={[styles.list, at]}>
						{items.map((item, i) => (
							<Pressable
								key={item.label}
								style={({ pressed }) => [
									styles.item,
									i > 0 && styles.rule,
									pressed && styles.down,
								]}
								onPress={() => {
									close();
									item.onPress();
								}}
								accessibilityRole="button"
							>
								<Text style={styles.txt}>{item.label}</Text>
							</Pressable>
						))}
					</View>
				) : null}
			</Modal>
		</>
	);
}

const styles = StyleSheet.create({
	disc: {
		width: DISC,
		height: DISC,
		borderRadius: DISC / 2,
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
		width: 246,
		borderRadius: 16,
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.24,
		shadowRadius: 17,
		shadowOffset: { width: 0, height: 8 },
	},
	item: { minHeight: 52, justifyContent: "center", paddingHorizontal: 16 },
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	txt: { ...textStyles.body, color: colors.ink },
	down: { opacity: 0.6 },
});
