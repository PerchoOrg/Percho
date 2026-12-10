/**
 * New homes in a client's picks, said on opening the app (phase894; owner:
 * N2 off `/demos/client-picks-v3`). A card slides down over the top of the
 * tabs: "2 new homes for Lily & Tom Chen · Review". Review opens the screen
 * that sends them; a swipe up or the ✕ puts it away; it leaves by itself
 * after a while. Each home is told once (`state/picks-told.ts`) — shown is
 * told, whether or not the agent tapped.
 *
 * It sits in the tabs layout, so a pushed screen covers it, and it reads the
 * lists the agent store already holds; the layout reads them again when the
 * app comes back to the front.
 */
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	Animated,
	PanResponder,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBarTabs } from "../../hooks/use-bar-tabs";
import { bannerFor, bannerTitle } from "../../lib/agent/picks-banner";
import { useAgentStore } from "../../state/agent";
import { usePicksTold } from "../../state/picks-told";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** How long it stays when left alone. */
const SHOWN_MS = 8000;
const HIDDEN_Y = -160;

export function NewHomesBanner() {
	const insets = useSafeAreaInsets();
	const { tabs } = useBarTabs();
	const isAgent = tabs.some((t) => t.key === "agent");
	const picks = useAgentStore((s) => s.picks);
	const told = usePicksTold((s) => s.told);
	const tell = usePicksTold((s) => s.tell);
	const [shown, setShown] = useState<{ id: string; title: string } | null>(
		null,
	);
	const y = useRef(new Animated.Value(HIDDEN_Y)).current;

	const next = useMemo(
		() => (isAgent && !shown ? bannerFor(picks, told) : null),
		[isAgent, shown, picks, told],
	);

	const hide = useCallback(() => {
		Animated.timing(y, {
			toValue: HIDDEN_Y,
			duration: 220,
			useNativeDriver: true,
		}).start(() => setShown(null));
	}, [y]);

	useEffect(() => {
		if (!next) return;
		tell(next.homes);
		setShown({
			id: next.pick.id,
			title: bannerTitle(next.pick, next.homes.length),
		});
		Animated.spring(y, {
			toValue: 0,
			useNativeDriver: true,
			bounciness: 4,
		}).start();
	}, [next, tell, y]);

	useEffect(() => {
		if (!shown) return;
		const timer = setTimeout(hide, SHOWN_MS);
		return () => clearTimeout(timer);
	}, [shown, hide]);

	const pan = useRef(
		PanResponder.create({
			onMoveShouldSetPanResponder: (_, g) => g.dy < -6,
			onPanResponderMove: (_, g) => y.setValue(Math.min(0, g.dy)),
			onPanResponderRelease: (_, g) => {
				if (g.dy < -30) hide();
				else Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
			},
		}),
	).current;

	if (!shown) return null;
	return (
		<Animated.View
			style={[
				styles.wrap,
				{ top: insets.top + 6, transform: [{ translateY: y }] },
			]}
			{...pan.panHandlers}
		>
			<Pressable
				style={styles.card}
				onPress={() => {
					router.push({
						pathname: "/agent/picks/send",
						params: { id: shown.id },
					});
					hide();
				}}
				accessibilityRole="button"
				accessibilityLabel={`${shown.title}. Review`}
			>
				<View style={styles.icon}>
					<Text style={styles.iconTxt}>⌂</Text>
				</View>
				<View style={styles.text}>
					<Text style={styles.title} numberOfLines={1}>
						{shown.title}
					</Text>
					<Text style={styles.line} numberOfLines={1}>
						Listed in their budget · tap to review and send
					</Text>
				</View>
				<Text style={styles.review}>Review</Text>
				<Pressable
					onPress={hide}
					hitSlop={10}
					accessibilityRole="button"
					accessibilityLabel="Close"
				>
					<Text style={styles.close}>✕</Text>
				</Pressable>
			</Pressable>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	wrap: { position: "absolute", left: 10, right: 10, zIndex: 20 },
	card: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		backgroundColor: colors.bg,
		borderRadius: radii.tile + 4,
		paddingVertical: 11,
		paddingHorizontal: 12,
		shadowColor: "#000",
		shadowOpacity: 0.18,
		shadowRadius: 16,
		shadowOffset: { width: 0, height: 4 },
		elevation: 6,
	},
	icon: {
		width: 36,
		height: 36,
		borderRadius: 10,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	iconTxt: {
		color: colors.onCard,
		fontSize: 20,
		lineHeight: 22,
		fontWeight: "700",
	},
	text: { flex: 1, minWidth: 0 },
	title: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2 },
	review: { ...textStyles.headline, color: colors.accent },
	close: { fontSize: 15, color: colors.ink3, paddingLeft: 2 },
});
