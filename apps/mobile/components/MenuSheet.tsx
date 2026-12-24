/**
 * Android's stand-in for iOS's action sheet (phase1229): the lines of a short
 * menu at the foot of the screen, Cancel last. A tap outside, Cancel or the
 * back key closes it. See `state/menu.ts`.
 */
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMenu } from "../state/menu";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";

export function MenuSheet() {
	const lines = useMenu((s) => s.lines);
	const cancel = useMenu((s) => s.cancel);
	const title = useMenu((s) => s.title);
	const close = useMenu((s) => s.close);
	const insets = useSafeAreaInsets();
	return (
		<Modal
			visible={lines !== null}
			transparent
			animationType="fade"
			onRequestClose={close}
		>
			<Pressable
				style={[StyleSheet.absoluteFill, styles.veil]}
				onPress={close}
				accessibilityLabel={cancel}
			/>
			<View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
				{title ? (
					<Text style={styles.title} numberOfLines={1}>
						{title}
					</Text>
				) : null}
				{(lines ?? []).map((line, i) => (
					<Pressable
						key={line.label}
						style={({ pressed }) => [
							styles.item,
							(i > 0 || !!title) && styles.rule,
							pressed && styles.down,
						]}
						onPress={() => {
							close();
							line.go();
						}}
						accessibilityRole="button"
					>
						<Text style={[styles.txt, line.destructive && styles.neg]}>
							{line.label}
						</Text>
					</Pressable>
				))}
				<Pressable
					style={({ pressed }) => [
						styles.item,
						styles.rule,
						pressed && styles.down,
					]}
					onPress={close}
					accessibilityRole="button"
				>
					<Text style={[styles.txt, styles.cancel]}>{cancel}</Text>
				</Pressable>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	veil: { backgroundColor: "rgba(0,0,0,0.32)" },
	sheet: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		paddingTop: 8,
		borderTopLeftRadius: 20,
		borderTopRightRadius: 20,
		backgroundColor: colors.surface,
	},
	title: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		paddingHorizontal: 24,
		paddingTop: 8,
		paddingBottom: 14,
	},
	item: { minHeight: 56, justifyContent: "center", paddingHorizontal: 24 },
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	txt: { ...textStyles.body, color: colors.ink },
	neg: { color: colors.neg },
	cancel: { fontWeight: "600" },
	down: { opacity: 0.6 },
});
