/**
 * What every step of Send picks shares (phase894; drawn again in phase900 —
 * owner 「a 可以」 off the v4 design): the bar with Back and a progress line
 * that names the four steps, the question, the tick, and the bar of buttons
 * at the foot. One question a screen (owner: 「点击new pick 空间有点逼仄」).
 */
import { type ReactNode, useRef, useState } from "react";
import {
	ActivityIndicator,
	Image,
	type LayoutChangeEvent,
	Pressable,
	type StyleProp,
	StyleSheet,
	Text,
	View,
	type ViewStyle,
} from "react-native";
import { type TitleFit, titleFit } from "../../../lib/agent/title-fit";
import { PAGE_BAR_ROW, PAGE_BAR_TOP_GAP } from "../../../lib/page-bar";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { BackDisc, CloseDisc } from "../../page-bar/PageBar";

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
	closes,
	onBack,
	onClose,
	onJump,
	top,
}: {
	/** 1–4; 0 draws the bar without the progress. */
	step: number;
	/** The furthest step reached; its name and every one before open it (phase902). */
	reached?: number;
	/**
	 * Step 1 leaves the flow: the page bar's × disc. After it, the chevron
	 * disc goes a step back (phase915; they were "Close" / "‹ Back" in words).
	 */
	closes: boolean;
	onBack: () => void;
	/**
	 * Past step 1, a × at the bar's right that leaves the flow where it stands
	 * (phase1181; owner, on the last step: 「这个页面应该有个x退出 并保存成草稿」).
	 * Nothing is lost by it: every answer is in the draft as it is given.
	 */
	onClose?: () => void;
	onJump?: (step: number) => void;
	top: number;
}) {
	return (
		<View style={[ui.bar, { paddingTop: top + PAGE_BAR_TOP_GAP }]}>
			<View style={ui.barRow}>
				{closes ? (
					<CloseDisc onPress={onBack} />
				) : (
					<BackDisc onPress={onBack} />
				)}
				<View style={ui.barRight}>
					{onClose && !closes ? (
						<CloseDisc
							onPress={onClose}
							accessibilityLabel="Close and keep as a draft"
						/>
					) : null}
				</View>
			</View>
			{step > 0 ? (
				<View style={ui.barProgress}>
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

/** A small button at the end of the question's line. */
export type QuestionButton = {
	label: string;
	/** Said instead where `label` would make the title much smaller. */
	short: string;
	onPress: () => void;
};

/**
 * The question of a step, and under it a line on what is asked. A step may
 * hang a small grey button at the right end of the title's line (phase1187;
 * owner, off `/demos/saved-picks-entry-v2`: 「1」): step 2's Saved picks, which
 * was a green word in the bar that he did not see there. The two share the
 * line as `titleFit` says, from their measured widths.
 */
export function Question({
	title,
	line,
	button,
}: {
	title: string;
	line?: string;
	button?: QuestionButton | undefined;
}) {
	const [fit, setFit] = useState<TitleFit>({ short: false, scale: 1 });
	const widths = useRef({ row: 0, title: 0, button: 0 });
	const measured =
		(part: "row" | "title" | "button") => (e: LayoutChangeEvent) => {
			const w = widths.current;
			// The title is measured once, at its whole size.
			if (part === "title" && w.title > 0) return;
			w[part] = e.nativeEvent.layout.width;
			if (w.row === 0 || w.title === 0 || w.button === 0) return;
			const next = titleFit({
				room: w.row - QUESTION_GAP,
				title: w.title,
				button: w.button,
				short: fit.short,
			});
			if (next.short !== fit.short || Math.abs(next.scale - fit.scale) > 0.005)
				setFit(next);
		};
	const size = ui.questionTitle.fontSize * fit.scale;
	return (
		<View style={ui.question}>
			{button ? (
				<View style={ui.questionRow} onLayout={measured("row")}>
					<Text
						style={[
							ui.questionTitle,
							ui.questionTitleWhole,
							{ fontSize: size },
						]}
						numberOfLines={1}
						onLayout={measured("title")}
					>
						{title}
					</Text>
					<Pressable
						style={ui.questionButton}
						onPress={button.onPress}
						onLayout={measured("button")}
						hitSlop={10}
						accessibilityRole="button"
						accessibilityLabel={button.label}
					>
						<Text style={ui.questionButtonTxt}>
							{fit.short ? button.short : button.label}
						</Text>
					</Pressable>
				</View>
			) : (
				<Text style={ui.questionTitle}>{title}</Text>
			)}
			{line ? <Text style={ui.questionLine}>{line}</Text> : null}
		</View>
	);
}

/** The room kept between the title and its button when the two are fitted. */
const QUESTION_GAP = 8;

export function Tick({ on, blocked }: { on: boolean; blocked?: boolean }) {
	return (
		<View
			style={[ui.tick, !on && ui.tickOff, !on && blocked && ui.tickBlocked]}
		>
			{on ? <Text style={ui.tickTxt}>✓</Text> : null}
		</View>
	);
}

/**
 * The tick as a button of its own, beside what opens the home or the place
 * (phase1676, `lib/agent/look.ts`): the circle, and round it the row's height
 * and the page's margin for a thumb.
 */
export function TickButton({
	on,
	blocked = false,
	label,
	onPress,
	style,
}: {
	on: boolean;
	/** As many are picked as can be, and this is not one of them. */
	blocked?: boolean;
	/** What it picks: "Windward". */
	label: string;
	onPress: () => void;
	style?: StyleProp<ViewStyle>;
}) {
	return (
		<Pressable
			style={[ui.tickButton, style]}
			onPress={onPress}
			disabled={blocked}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: on, disabled: blocked }}
			accessibilityLabel={`Select ${label}`}
		>
			<Tick on={on} blocked={blocked} />
		</Pressable>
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

/**
 * The photographs of what is chosen so far and how many of how many, over the
 * button. A tap opens one: what is chosen may have gone from the list with the
 * filters, and is taken out on its own page (phase1676).
 */
export function CoverTray({
	covers,
	count,
	onOpen,
}: {
	covers: readonly { id: string; name: string; uri: string | null }[];
	count: string;
	onOpen: (id: string) => void;
}) {
	return (
		<View style={ui.tray}>
			<View style={ui.trayCovers}>
				{covers.map(({ id, name, uri }) => (
					<Pressable
						key={id}
						style={({ pressed }) => pressed && ui.pressed}
						onPress={() => onOpen(id)}
						hitSlop={TRAY_SLOP}
						accessibilityRole="imagebutton"
						accessibilityLabel={`See ${name}`}
					>
						{uri ? (
							<Image
								resizeMethod="resize"
								source={{ uri }}
								style={ui.trayCover}
							/>
						) : (
							<View style={ui.trayCover} />
						)}
					</Pressable>
				))}
			</View>
			<Text style={ui.trayCount}>{count}</Text>
		</View>
	);
}

/** As far as the next cover at the sides. */
const TRAY_SLOP = { top: 8, bottom: 8, left: 3, right: 3 };

export const ui = StyleSheet.create({
	pressed: { opacity: 0.7 },
	bar: { paddingBottom: 4 },
	barRight: { flexDirection: "row", alignItems: "center", gap: 16 },
	/** The shared page bar's row (`components/page-bar`): the disc alone. */
	barRow: {
		height: PAGE_BAR_ROW,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 16,
	},
	barProgress: { paddingHorizontal: 20 },
	progress: { flexDirection: "row", gap: 4, marginTop: 2 },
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
	questionRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	/** Beside a button: on one line, at the width its size gives it. */
	questionTitleWhole: { flexShrink: 0 },
	questionButton: {
		height: 30,
		borderRadius: 15,
		paddingHorizontal: 11,
		justifyContent: "center",
		backgroundColor: colors.surface2,
	},
	questionButtonTxt: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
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
	tickButton: {
		alignSelf: "stretch",
		width: 56,
		marginRight: -20,
		paddingRight: 20,
		alignItems: "flex-end",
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
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 16,
		marginBottom: 10,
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
	tray: { flexDirection: "row", alignItems: "center", gap: 10 },
	trayCovers: {
		flex: 1,
		flexDirection: "row",
		gap: 6,
		alignItems: "center",
		minHeight: 38,
	},
	trayCover: {
		width: 38,
		height: 38,
		borderRadius: 9,
		backgroundColor: colors.surface2,
	},
	trayCount: { ...textStyles.headline, fontSize: 15, color: colors.accent },
	/** The pale green of a chosen thing (an added client, a chosen card). */
	soft: { backgroundColor: explore.posBg },
	thumb: {
		width: 48,
		height: 48,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
});
