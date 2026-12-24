/**
 * What the Agent tab's ＋ opens (phase1148; `/demos/messages-tab-v3`, screen
 * 2): a short list under the button — a new list of Community Picks, a new
 * Spotlight. A tap outside closes it.
 */
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export type PlusMenuItem = { label: string; onPress: () => void };

export function PlusMenu({
	visible,
	top,
	items,
	onClose,
}: {
	visible: boolean;
	/** Where the list's top edge is, from the top of the screen. */
	top: number;
	items: readonly PlusMenuItem[];
	onClose: () => void;
}) {
	return (
		<Modal
			visible={visible}
			transparent
			animationType="fade"
			onRequestClose={onClose}
		>
			<Pressable
				style={[StyleSheet.absoluteFill, styles.veil]}
				onPress={onClose}
				accessibilityLabel="Close"
			/>
			<View style={[styles.list, { top }]}>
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
		</Modal>
	);
}

const styles = StyleSheet.create({
	veil: { backgroundColor: "rgba(0,0,0,0.14)" },
	list: {
		position: "absolute",
		right: 20,
		width: 250,
		borderRadius: 16,
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.24,
		shadowRadius: 17,
		shadowOffset: { width: 0, height: 8 },
		elevation: 8,
	},
	item: { minHeight: 50, justifyContent: "center", paddingHorizontal: 16 },
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	txt: { ...textStyles.body, color: colors.ink },
	down: { opacity: 0.6 },
});
