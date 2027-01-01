/**
 * The one top bar of every pushed screen (phase915; owner off the page-bar
 * sheet, option C: 「c」), modelled on Airbnb's:
 *
 *     (‹)                  Title                  Edit
 *     Title
 *
 *   · **Back** is a 32pt round disc at the top left holding a drawn green
 *     chevron — the disc the home page's title bar and a place's page on the
 *     feed already drew (phase543, phase404.9). No word beside it: until now
 *     each screen wrote its own ("‹ You", "‹ Agent", "‹ Saved", "‹ Back",
 *     a bare serif "‹"), at its own size and place.
 *   · **Close** is the same disc with a drawn ×, also at the top LEFT — for
 *     the screens that are a step out of the app (sign in, a form, a
 *     recording). The grey "Cancel" at the top right is gone.
 *   · **On a photo or a film** the disc is dark glass with a white chevron.
 *   · **The title** is a large heading UNDER the bar (`PageTitle`, the tab
 *     roots' `title1`). Once the content scrolls it away, the same words fade
 *     into the bar's middle and a hairline comes under the bar
 *     (`usePageCollapse`; the threshold is `lib/page-bar.ts`'s).
 *   · **The right side** holds the screen's own actions: words (Edit, Save,
 *     Done) as `PageBarAction`, or a glyph, centred in the 44pt row.
 *
 * Everything is drawn from `View`s: the app bundles no SVG renderer.
 */
import { type ReactNode, useEffect, useRef } from "react";
import {
	Animated,
	type Insets,
	type LayoutChangeEvent,
	Pressable,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	PAGE_BAR_ROW,
	PAGE_BAR_TOP_GAP,
	PAGE_DISC,
	PAGE_DISC_SLOP,
} from "../../lib/page-bar";
import { colors, feedHeader, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

/** On the white page, or over a photo / film / dark screen. */
export type PageBarTone = "plain" | "onPhoto";

const EDGE = 16;
/** The chevron: a 9pt box, two of its borders, turned 45°. */
const ARM = 9;
const STROKE = 2;
/** The ×: two 14pt strokes crossed. */
const CROSS = 14;
/** The small title keeps clear of a disc and an action word on either side. */
const TITLE_CLEAR = 76;
const FADE_MS = 160;

const SLOP: Insets = {
	top: PAGE_DISC_SLOP,
	bottom: PAGE_DISC_SLOP,
	left: PAGE_DISC_SLOP,
	right: PAGE_DISC_SLOP,
};

interface DiscProps {
	onPress: () => void;
	tone?: PageBarTone;
	/**
	 * The feed's place block draws everything at its own scale
	 * (`theme/header-scale.ts`); the disc and its mark scale with it.
	 */
	scale?: number;
	accessibilityLabel?: string;
	hitSlop?: Insets;
	style?: StyleProp<ViewStyle>;
}

/** The way back: the round disc with a drawn chevron. */
export function BackDisc(props: DiscProps) {
	return <Disc {...props} mark="back" />;
}

/** The way out of a modal-like screen: the same disc with a drawn ×. */
export function CloseDisc(props: DiscProps) {
	return <Disc {...props} mark="close" />;
}

function Disc({
	onPress,
	tone = "plain",
	scale = 1,
	accessibilityLabel,
	hitSlop = SLOP,
	style,
	mark,
}: DiscProps & { mark: "back" | "close" }) {
	const size = PAGE_DISC * scale;
	const ink = tone === "onPhoto" ? redline.onPhoto : feedHeader.backArm;
	const stroke = STROKE * scale;
	return (
		<Pressable
			onPress={onPress}
			hitSlop={hitSlop}
			accessibilityRole="button"
			accessibilityLabel={
				accessibilityLabel ?? (mark === "back" ? "Back" : "Close")
			}
			style={({ pressed }) => [
				styles.disc,
				{ width: size, height: size, borderRadius: size / 2 },
				tone === "onPhoto"
					? [styles.discOnPhoto, pressed && styles.pressedOnPhoto]
					: [styles.discPlain, pressed && styles.pressedPlain],
				style,
			]}
		>
			{mark === "back" ? (
				// Nudged right a third of its width so the turned box sits centred.
				<View
					style={[
						styles.arm,
						{
							width: ARM * scale,
							height: ARM * scale,
							marginLeft: (ARM / 3) * scale,
							borderLeftWidth: stroke,
							borderBottomWidth: stroke,
							borderColor: ink,
						},
					]}
				/>
			) : (
				<>
					<View
						style={[
							styles.cross,
							{ width: CROSS * scale, height: stroke, backgroundColor: ink },
						]}
					/>
					<View
						style={[
							styles.cross,
							styles.crossOther,
							{ width: CROSS * scale, height: stroke, backgroundColor: ink },
						]}
					/>
				</>
			)}
		</Pressable>
	);
}

interface PageBarProps {
	/** The way back (the chevron disc). */
	onBack?: () => void;
	/** Or the way out (the × disc) — a screen that is a step out of the app. */
	onClose?: () => void;
	/**
	 * The disc's label when "Back" / "Close" is not the whole of it: "Cancel"
	 * where the × cancels an edit.
	 */
	discLabel?: string;
	/** The page's name, shown small in the bar's middle once `collapsed`. */
	title?: string;
	/** From `usePageCollapse`: the large title has scrolled under the bar. */
	collapsed?: boolean;
	/** The screen's own actions: `PageBarAction`s, or a glyph. */
	right?: ReactNode;
	tone?: PageBarTone;
}

export function PageBar({
	onBack,
	onClose,
	discLabel,
	title,
	collapsed = false,
	right,
	tone = "plain",
}: PageBarProps) {
	const insets = useSafeAreaInsets();
	const shown = useRef(new Animated.Value(collapsed ? 1 : 0)).current;
	useEffect(() => {
		Animated.timing(shown, {
			toValue: collapsed ? 1 : 0,
			duration: FADE_MS,
			useNativeDriver: true,
		}).start();
	}, [collapsed, shown]);

	return (
		<View
			style={[
				styles.wrap,
				tone === "plain" && styles.wrapPlain,
				{ paddingTop: insets.top + PAGE_BAR_TOP_GAP },
			]}
		>
			<View style={styles.row}>
				{onBack !== undefined ? (
					<BackDisc
						onPress={onBack}
						tone={tone}
						{...(discLabel ? { accessibilityLabel: discLabel } : {})}
					/>
				) : onClose !== undefined ? (
					<CloseDisc
						onPress={onClose}
						tone={tone}
						{...(discLabel ? { accessibilityLabel: discLabel } : {})}
					/>
				) : null}
				<View style={styles.fill} />
				{right}
				{title !== undefined && title !== "" && (
					<Animated.View
						style={[styles.title, { opacity: shown }]}
						pointerEvents="none"
						accessibilityElementsHidden={!collapsed}
						importantForAccessibility={
							collapsed ? "auto" : "no-hide-descendants"
						}
					>
						<Text
							style={[
								styles.titleText,
								tone === "onPhoto" && styles.titleOnPhoto,
							]}
							numberOfLines={1}
						>
							{title}
						</Text>
					</Animated.View>
				)}
			</View>
			{tone === "plain" && (
				<Animated.View
					style={[styles.hairline, { opacity: shown }]}
					pointerEvents="none"
				/>
			)}
		</View>
	);
}

/** A word on the bar's right: Edit, Save, Done. */
export function PageBarAction({
	label,
	onPress,
	disabled = false,
	accessibilityLabel,
}: {
	label: string;
	onPress: () => void;
	disabled?: boolean;
	accessibilityLabel?: string;
}) {
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			hitSlop={10}
			accessibilityRole="button"
			accessibilityState={{ disabled }}
			{...(accessibilityLabel ? { accessibilityLabel } : {})}
		>
			{({ pressed }) => (
				<Text
					style={[
						styles.action,
						disabled && styles.actionOff,
						pressed && styles.actionPressed,
					]}
				>
					{label}
				</Text>
			)}
		</Pressable>
	);
}

/**
 * The page's name, large, under the bar — the tab roots' heading. Give it
 * `onLayout` from `usePageCollapse` when the page scrolls.
 */
export function PageTitle({
	children,
	onLayout,
	tone = "plain",
	flush = false,
}: {
	children: string;
	onLayout?: (e: LayoutChangeEvent) => void;
	tone?: PageBarTone;
	/** Inside content that is already 20 in from the screen's edges. */
	flush?: boolean;
}) {
	return (
		<View
			style={[styles.pageTitle, flush && styles.pageTitleFlush]}
			{...(onLayout ? { onLayout } : {})}
		>
			<Text
				style={[
					styles.pageTitleText,
					tone === "onPhoto" && styles.titleOnPhoto,
				]}
				accessibilityRole="header"
			>
				{children}
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { zIndex: 5 },
	wrapPlain: { backgroundColor: colors.bg },
	row: {
		height: PAGE_BAR_ROW,
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
		paddingHorizontal: EDGE,
	},
	fill: { flex: 1 },
	disc: {
		alignItems: "center",
		justifyContent: "center",
		flexShrink: 0,
	},
	discPlain: { backgroundColor: feedHeader.backFill },
	pressedPlain: { backgroundColor: feedHeader.backPressed },
	/** The film's own corner discs' glass (`CardCorner`). */
	discOnPhoto: { backgroundColor: redline.photoPill },
	pressedOnPhoto: { opacity: 0.7 },
	arm: { transform: [{ rotate: "45deg" }] },
	cross: {
		position: "absolute",
		borderRadius: 1,
		transform: [{ rotate: "45deg" }],
	},
	crossOther: { transform: [{ rotate: "-45deg" }] },
	/** Centred on the screen, clear of the disc and an action word. */
	title: {
		...StyleSheet.absoluteFill,
		paddingHorizontal: TITLE_CLEAR,
		alignItems: "center",
		justifyContent: "center",
	},
	titleText: { ...textStyles.headline, color: colors.ink },
	titleOnPhoto: { color: redline.onPhoto },
	hairline: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: StyleSheet.hairlineWidth,
		backgroundColor: colors.border,
	},
	action: { ...textStyles.headline, color: colors.accent },
	actionOff: { color: colors.ink3 },
	actionPressed: { opacity: 0.6 },
	/** No room below: what follows keeps the margin it had under its title. */
	pageTitle: { paddingHorizontal: 20, paddingTop: 4 },
	pageTitleFlush: { paddingHorizontal: 0 },
	pageTitleText: { ...textStyles.title1, color: colors.ink },
});
