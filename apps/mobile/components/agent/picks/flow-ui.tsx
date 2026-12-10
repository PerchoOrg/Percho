/**
 * What every step of New picks shares (phase894): the bar with Back and
 * "STEP n OF 4", the question, the tick, and the button at the foot. One
 * question a screen (owner: 「点击new pick 空间有点逼仄」).
 */
import type { ReactNode } from "react";
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export const STEPS = 4;

export function StepBar({
	step,
	back,
	onBack,
	top,
}: {
	step: number;
	back: string;
	onBack: () => void;
	top: number;
}) {
	return (
		<View style={[ui.bar, { paddingTop: top + 4 }]}>
			<Pressable onPress={onBack} hitSlop={10} accessibilityRole="button">
				<Text style={ui.barSide}>{back}</Text>
			</Pressable>
			<Text style={ui.barStep}>
				STEP {step} OF {STEPS}
			</Text>
		</View>
	);
}

export function Question({ title, line }: { title: string; line?: string }) {
	return (
		<View style={ui.question}>
			<Text style={ui.questionTitle}>{title}</Text>
			{line ? <Text style={ui.questionLine}>{line}</Text> : null}
		</View>
	);
}

export function Tick({ on, blocked }: { on: boolean; blocked?: boolean }) {
	return (
		<View
			style={[ui.tick, !on && ui.tickOff, !on && blocked && ui.tickBlocked]}
		>
			{on ? <Text style={ui.tickTxt}>✓</Text> : null}
		</View>
	);
}

export function Foot({
	label,
	onPress,
	disabled,
	busy,
	bottom,
	hint,
	extra,
}: {
	label: string;
	onPress: () => void;
	disabled?: boolean;
	busy?: boolean;
	bottom: number;
	hint?: string;
	/** A second, outlined button above the main one. */
	extra?: ReactNode;
}) {
	return (
		<View style={[ui.foot, { paddingBottom: bottom + 12 }]}>
			{extra}
			<Pressable
				style={[ui.cta, (disabled || busy) && ui.ctaOff]}
				onPress={onPress}
				disabled={disabled || busy}
				accessibilityRole="button"
			>
				{busy ? (
					<ActivityIndicator color={colors.onCard} />
				) : (
					<Text style={ui.ctaTxt}>{label}</Text>
				)}
			</Pressable>
			{hint ? <Text style={ui.hint}>{hint}</Text> : null}
		</View>
	);
}

export const ui = StyleSheet.create({
	bar: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingBottom: 6,
	},
	barSide: { ...textStyles.headline, color: colors.accent },
	barStep: { ...textStyles.caption, color: colors.ink3, fontWeight: "700" },
	question: { marginTop: 6, marginBottom: 14 },
	questionTitle: { ...textStyles.title1, color: colors.ink },
	questionLine: { ...textStyles.body, color: colors.ink2, marginTop: 4 },
	body: { paddingHorizontal: 20, paddingBottom: 24 },
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 2,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 11,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowFirst: { borderTopWidth: 0 },
	rowText: { flex: 1, minWidth: 0 },
	rowTitle: { ...textStyles.headline, color: colors.ink },
	rowSub: { ...textStyles.footnote, color: colors.ink2 },
	tick: {
		width: 24,
		height: 24,
		borderRadius: 12,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOff: {
		backgroundColor: colors.bg,
		borderWidth: 1.5,
		borderColor: colors.seriesMuted,
	},
	tickBlocked: { backgroundColor: colors.surface2, borderColor: colors.border },
	tickTxt: { color: colors.onCard, fontSize: 14, fontWeight: "700" },
	field: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingTop: 9,
		paddingBottom: 10,
		marginBottom: 10,
	},
	fieldLabel: { ...textStyles.footnote, color: colors.ink2 },
	fieldInput: { ...textStyles.body, color: colors.ink, paddingVertical: 3 },
	label: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 16,
		marginBottom: 8,
	},
	foot: {
		paddingHorizontal: 20,
		paddingTop: 10,
		gap: 8,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		backgroundColor: colors.bg,
	},
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
	},
	ctaOff: { opacity: 0.45 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	ghost: {
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		borderWidth: 1.5,
		borderColor: colors.accent,
	},
	ghostTxt: { ...textStyles.headline, color: colors.accent },
	hint: { ...textStyles.footnote, color: colors.ink2, textAlign: "center" },
	thumb: {
		width: 48,
		height: 48,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
});
