/**
 * TabBar (§0.6 #6) — 4-tab bar, 62pt + home indicator inset. Warm-paper base
 * with a hairline top border; active = green, inactive = neutral gray.
 *
 * Presentational only (owner-approved #8): it takes tabs + active key +
 * onSelect. Wiring to expo-router `Tabs` and preserving per-tab nav stacks is a
 * later task's concern.
 *
 * 2026-09-05 (owner: the icons are "not interesting, immersive, cute"): the bar
 * keeps its flat geometry and gains four things, all chosen off the hosted
 * demo at `/demos/tabbar-redesign`:
 *   1. New glyphs — house-line / compass / heart / hand-waving.
 *   2. Icon 24 / label 12 (was 22 / 12.5), so the drawing leads and the word
 *      reads as its caption.
 *   3. A soft green pill behind the ACTIVE icon (10% accent), the only
 *      container in the bar.
 *   4. The active icon is duotone (fill glyph at 22% under the outline) and
 *      pops + tilts when it is selected.
 * 2026-11-25 (owner, off `/demos/tab-icons-v1`): the glyphs are now play-circle
 * / magnifying-glass / heart / sliders-horizontal in Phosphor bold — see
 * `TabBarIconFont.ts`. Geometry, pill, duotone and pop are unchanged.
 * No floating capsule: the bar stays flush to the bottom edge (owner,
 * 2026-08-14), and the cards stay the visual centre.
 * phase756: while the feed's tutorial is up the bar is dimmed with it and
 * takes no taps; a step about tabs leaves them lit, in a ring (`spot`) —
 * three at once since phase785.
 */
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withSequence,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TUTORIAL_SCRIM } from "../lib/feed/tutorial";
import { colors } from "../theme/tokens";
import {
	TAB_BAR_BOX_CENTER_Y,
	TAB_BAR_FONT,
	TAB_BAR_FONT_FILL,
	TAB_BAR_GLYPH,
	TAB_BAR_GLYPH_CENTER_Y,
	TAB_BAR_GLYPH_SCALE,
	TAB_BAR_OPTICAL_SCALE,
	type TabBarIconName,
} from "./TabBarIconFont";
import { Text } from "./Text";

export interface TabItem {
	key: string;
	label: string;
}

/**
 * A buyer's tabs, in bar order. Here rather than in the tabs layout because
 * a place's own deck (`app/place.tsx`, phase404.5) is a pushed page and draws
 * the same bar under itself. Four (§0.6 #6) until phase1148: Messages is the
 * fifth, before You (owner 2026-12-22: 「方案a比较好」 off
 * `/demos/messages-tab-v1` — a buyer's messages were inside the You tab, and
 * the bar did not say the app has them).
 */
export const APP_TABS: readonly TabItem[] = [
	{ key: "feed", label: "Feed" },
	{ key: "search", label: "Search" },
	{ key: "saved", label: "Saved" },
	{ key: "messages", label: "Messages" },
	{ key: "you", label: "You" },
];

/**
 * An agent's bar: a fifth tab, Agent, before You (phase890; owner: 「a」 off
 * `/demos/agent-tab-v1` — Community Picks and Spotlights out of a You tab
 * that ran four screens). Where a buyer's bar has Messages: an agent's
 * messages are their clients', on the Agent tab. Search leads since phase1500
 * (owner, 2026-12-30: 「agents 最常用的就是搜索以及在地图上看」): it is where an
 * agent's app opens (`app/index.tsx`).
 */
export const AGENT_TABS: readonly TabItem[] = [
	{ key: "search", label: "Search" },
	{ key: "feed", label: "Feed" },
	{ key: "saved", label: "Saved" },
	{ key: "agent", label: "Agent" },
	{ key: "you", label: "You" },
];

interface TabBarProps {
	/** A buyer's five, or an agent's. */
	tabs: readonly TabItem[];
	/**
	 * Tabs with something waiting — a red count on the icon (an agent's new
	 * homes to send, phase894; owner: N1 off `/demos/client-picks-v3`).
	 */
	badges?: Readonly<Record<string, number>>;
	activeKey: string;
	onSelect: (key: string) => void;
	/**
	 * A walk-through is up: the bar dims, but for the tabs named here, which
	 * are left lit. Absent or null when none is up.
	 */
	spot?: readonly string[] | null;
}

const BAR_HEIGHT = 62;
/** Icon size (owner, 2026-09-05: demo step B1 — 24 icon over a 12 label). */
const ICON_SIZE = 24;
/** Icon ↔ label gap. */
const ICON_LABEL_GAP = 5;
/** The box the icon sits in — 2× the icon wide, 1.36× tall. It held a tinted
 * pill behind the active icon until phase492. The tab in front is told by
 * its colour, its filled icon and its bold label alone: a roofline drawn
 * over it (phase492–494) read as an arrow — owner: 「不要下面那个箭头」. */
const PILL_WIDTH = ICON_SIZE * 2;
const PILL_HEIGHT = Math.round(ICON_SIZE * 1.36);
/** Active tab colour — the green, on a white bar (a green bar for a few
 * hours in phase493; owner: 「全包围太深了」). */
const ACTIVE_GREEN = colors.accent;
/** Inactive — neutral gray. */
const INACTIVE_GRAY = "#8C8C8C";
/** Opacity of the fill glyph under the outline on the active tab. */
const DUOTONE_OPACITY = 0.22;

export function TabBar({
	tabs,
	badges,
	activeKey,
	onSelect,
	spot,
}: TabBarProps) {
	const insets = useSafeAreaInsets();
	return (
		<View
			style={[
				styles.bar,
				{ height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom },
			]}
		>
			{tabs.map((t) => (
				<Tab
					key={t.key}
					item={t}
					active={t.key === activeKey}
					badge={badges?.[t.key] ?? 0}
					onSelect={onSelect}
				/>
			))}
			{spot != null && (
				// Over the whole bar, so no tab can be pressed while it is up.
				<View
					style={styles.tutorial}
					onStartShouldSetResponder={() => true}
					accessibilityElementsHidden
				>
					{/* A column a tab, the bar's whole height: a lit one holds its
					    icon and its word whatever the safe area (phase994 — the
					    word fell under a dimmed strip). */}
					<View style={styles.tutorialRow}>
						{tabs.map((t) =>
							spot.includes(t.key) ? (
								<View key={t.key} style={styles.tutorialLit}>
									<View style={styles.tutorialRing} />
								</View>
							) : (
								<View key={t.key} style={styles.tutorialDim} />
							),
						)}
					</View>
				</View>
			)}
		</View>
	);
}

/**
 * One tab. Split out of the map so each gets its own `useSharedValue` — hooks
 * cannot run in a loop, and the pop animation is per-tab state.
 */
function Tab({
	item,
	active,
	badge,
	onSelect,
}: {
	item: TabItem;
	active: boolean;
	badge: number;
	onSelect: (key: string) => void;
}) {
	const name = item.key as TabBarIconName;
	const glyph = TAB_BAR_GLYPH[name];
	const fontSize =
		ICON_SIZE * TAB_BAR_OPTICAL_SCALE * TAB_BAR_GLYPH_SCALE[name];
	/** Centre the drawing in the line box — see `TAB_BAR_GLYPH_CENTER_Y`. */
	const translateY =
		(TAB_BAR_GLYPH_CENTER_Y[name] - TAB_BAR_BOX_CENTER_Y) * fontSize;

	const pop = useSharedValue(0);
	useEffect(() => {
		// Only the tab being switched TO animates; going inactive is silent.
		if (!active) return;
		pop.value = withSequence(
			withTiming(1, { duration: 160 }),
			withTiming(0, { duration: 260 }),
		);
	}, [active, pop]);

	const popStyle = useAnimatedStyle(() => ({
		transform: [
			{ scale: 1 + pop.value * 0.22 },
			{ rotate: `${pop.value * -9}deg` },
		],
	}));

	const color = active ? ACTIVE_GREEN : INACTIVE_GRAY;
	/**
	 * The glyph's 1 em box is BIGGER than the icon box in both axes (`fontSize`
	 * is ICON_SIZE × 1.13), so it is placed explicitly rather than left to Yoga:
	 * `top`/`left` centre the em box over the icon box, `translateY` then
	 * centres the drawing inside it. Both layers get the same numbers, which is
	 * what keeps them registered.
	 *
	 * `width` is the horizontal half of that, and it is not optional: a `<Text>`
	 * pinned `left: 0, right: 0` inside the 24pt box gets a 24pt line — narrower
	 * than the glyph's 1 em advance (27.1pt) — and iOS lays the glyph out from
	 * the left of that line and CLIPS the overflow instead of letting it hang.
	 * Measured off the owner's screenshot (2026-09-05): every icon rendered
	 * 0.6–1.4pt narrower than its own outline, cut down the right-hand side —
	 * the heart lost its right lobe, hand-waving its thumb. Heights matched
	 * exactly, which is what pointed at the width.
	 */
	const glyphStyle = {
		fontSize,
		lineHeight: fontSize,
		top: (ICON_SIZE - fontSize) / 2,
		left: (ICON_SIZE - fontSize) / 2,
		width: fontSize,
		transform: [{ translateY }],
	};

	return (
		<Pressable
			style={styles.tab}
			onPress={() => onSelect(item.key)}
			accessibilityRole="tab"
			accessibilityState={{ selected: active }}
		>
			<View style={styles.pill}>
				<Animated.View
					style={[
						styles.iconBox,
						{ width: ICON_SIZE, height: ICON_SIZE },
						popStyle,
					]}
				>
					{active ? (
						<Text
							allowFontScaling={false}
							style={[
								styles.icon,
								glyphStyle,
								{
									fontFamily: TAB_BAR_FONT_FILL,
									color,
									opacity: DUOTONE_OPACITY,
								},
							]}
						>
							{glyph}
						</Text>
					) : null}
					<Text
						allowFontScaling={false}
						style={[
							styles.icon,
							glyphStyle,
							{ fontFamily: TAB_BAR_FONT, color },
						]}
					>
						{glyph}
					</Text>
				</Animated.View>
				{badge > 0 ? (
					<View style={styles.badge}>
						<Text allowFontScaling={false} style={styles.badgeTxt}>
							{badge > 9 ? "9+" : badge}
						</Text>
					</View>
				) : null}
			</View>
			<Text style={[styles.label, active ? styles.active : styles.inactive]}>
				{item.label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	bar: {
		flexDirection: "row",
		backgroundColor: colors.bg,
		borderTopWidth: StyleSheet.hairlineWidth,
		/**
		 * A hairline of ink rather than `colors.border`. The bar itself stays flat
		 * and container-less (owner, 2026-08-14); the rule above it only has to
		 * say "the surface ends here". 13% since phase492: the bar and the page
		 * are both white now, so the rule is all that parts them.
		 */
		borderTopColor: "rgba(0,0,0,0.13)",
	},
	tutorial: { ...StyleSheet.absoluteFill, top: -StyleSheet.hairlineWidth },
	tutorialRow: { flex: 1, flexDirection: "row" },
	tutorialDim: { flex: 1, backgroundColor: TUTORIAL_SCRIM },
	tutorialLit: { flex: 1, padding: 4 },
	/**
	 * The lit tab's edge: the green, as the bar is white (phase994 — a white
	 * ring on the white bar did not show).
	 */
	tutorialRing: {
		flex: 1,
		borderRadius: 16,
		borderWidth: 2,
		borderColor: colors.accent,
	},
	tab: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: ICON_LABEL_GAP,
	},
	/** Sized on every tab so the icon row never shifts when the pill appears. */
	pill: {
		width: PILL_WIDTH,
		height: PILL_HEIGHT,
		borderRadius: PILL_HEIGHT / 2,
		alignItems: "center",
		justifyContent: "center",
	},
	iconBox: { alignItems: "center", justifyContent: "center" },
	/** Over the icon's top right corner, ringed in the bar's white. */
	badge: {
		position: "absolute",
		top: -2,
		left: PILL_WIDTH / 2 + ICON_SIZE / 2 - 8,
		minWidth: 19,
		height: 19,
		borderRadius: 10,
		paddingHorizontal: 4,
		backgroundColor: colors.neg,
		borderWidth: 2,
		borderColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	badgeTxt: {
		color: colors.onCard,
		fontSize: 10.5,
		fontWeight: "700",
		lineHeight: 13,
	},
	/**
	 * Glyph text — the two duotone layers are absolutely positioned so they
	 * stack in the same box. `includeFontPadding` off stops Android's line box
	 * from adding invisible space above the art.
	 */
	icon: {
		position: "absolute",
		includeFontPadding: false,
		textAlign: "center",
	},
	/** Label — 12/500, no uppercase, no tracking; 700 when active. */
	label: {
		fontFamily: "System",
		fontSize: 12,
		fontWeight: "500",
	},
	active: { color: ACTIVE_GREEN, fontWeight: "700" },
	inactive: { color: INACTIVE_GRAY },
});
