/**
 * What every step of Send picks shares (phase894; drawn again in phase900 —
 * owner 「a 可以」 off the v4 design): the bar with Back and a progress line
 * that names the four steps, the question, the tick, and the bar of buttons
 * at the foot. One question a screen (owner: 「点击new pick 空间有点逼仄」).
 */
import type { ReactNode } from "react";
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export const STEP_NAMES = [
	"Clients",
	"Communities",
	"Name",
	"Message",
] as const;
export const STEPS = STEP_NAMES.length;

export function StepBar({
	step,
	reached = step,
	back,
	onBack,
	onJump,
	top,
}: {
	/** 1–4; 0 draws the bar without the progress (the preview, "Sent"). */
	step: number;
	/** The furthest step reached; its name and every one before open it (phase902). */
	reached?: number;
	back: string;
	onBack: () => void;
	onJump?: (step: number) => void;
	top: number;
}) {
	return (
		<View style={[ui.bar, { paddingTop: top + 4 }]}>
			<Pressable
				onPress={onBack}
				hitSlop={10}
				accessibilityRole="button"
				style={ui.barBack}
			>
				<Text style={ui.barSide}>{back}</Text>
			</Pressable>
			{step > 0 ? (
				<View>
					<View style={ui.progress}>
						{STEP_NAMES.map((n, i) => (
							<View
								key={n}
								style={[ui.progressPart, i < step && ui.progressOn]}
							/>
						))}
					</View>
					<View style={ui.progressNames}>
						{STEP_NAMES.map((n, i) => {
							const open =
								onJump !== undefined && i + 1 <= reached && i + 1 !== step;
							return (
								<Pressable
									key={n}
									style={ui.progressNameBox}
									onPress={() => onJump?.(i + 1)}
									disabled={!open}
									hitSlop={6}
									accessibilityRole="button"
									accessibilityLabel={`Step ${i + 1}: ${n}`}
									accessibilityState={{
										selected: i + 1 === step,
										disabled: !open,
									}}
								>
									<Text
										style={[
											ui.progressName,
											i + 1 <= reached && ui.progressNameReached,
											i === step - 1 && ui.progressNameOn,
										]}
									>
										{n}
									</Text>
								</Pressable>
							);
						})}
					</View>
				</View>
			) : null}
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
	tray,
}: {
	label: string;
	onPress: () => void;
	disabled?: boolean;
	busy?: boolean;
	bottom: number;
	hint?: string;
	/** A second, outlined button above the main one. */
	extra?: ReactNode;
	/** What is chosen so far, above the buttons (step 2's covers). */
	tray?: ReactNode;
}) {
	return (
		<View style={[ui.foot, { paddingBottom: bottom + 12 }]}>
			{tray}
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
	bar: { paddingHorizontal: 20, paddingBottom: 4 },
	barBack: { alignSelf: "flex-start", minHeight: 30, justifyContent: "center" },
	barSide: { ...textStyles.headline, color: colors.accent },
	progress: { flexDirection: "row", gap: 4, marginTop: 6 },
	progressPart: {
		flex: 1,
		height: 4,
		borderRadius: 2,
		backgroundColor: colors.border,
	},
	progressOn: { backgroundColor: colors.accent },
	progressNames: { flexDirection: "row", marginTop: 4 },
	progressNameBox: { flex: 1 },
	progressName: {
		...textStyles.caption,
		fontSize: 11,
		textTransform: "none",
		letterSpacing: 0,
		color: colors.ink3,
		fontWeight: "600",
	},
	progressNameReached: { color: colors.ink2 },
	progressNameOn: { color: colors.accent },
	question: { marginTop: 14, marginBottom: 14 },
	questionTitle: {
		...textStyles.title2,
		fontSize: 24,
		lineHeight: 29,
		color: colors.ink,
	},
	questionLine: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 20,
		color: colors.ink2,
		marginTop: 6,
	},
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
	/** The pale green of a chosen thing (an added client, a chosen card). */
	soft: { backgroundColor: explore.posBg },
	thumb: {
		width: 48,
		height: 48,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
});
