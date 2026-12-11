/**
 * One of an agent's Community Picks (phase888): what the client did with it.
 *
 * Owner on `/demos/client-picks-v2`: 「可以」. When it was last opened, how
 * many tours were watched, and per community the client's heart or pass,
 * their note and the homes they opened. New homes in budget since the last
 * send sit at the top with the way to send them; the agent decides (owner:
 * 「agent subscribe 有更新再给clients发」). Read again each time it is shown.
 */
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	type PickDetail,
	deletePick,
	getPick,
	updatePick,
} from "../../../lib/agent/api";
import { ago, sendText } from "../../../lib/agent/picks";
import { useAgentStore } from "../../../state/agent";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function PickScreen() {
	const insets = useSafeAreaInsets();
	const { id } = useLocalSearchParams<{ id: string }>();
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [failed, setFailed] = useState(false);

	useFocusEffect(
		useCallback(() => {
			if (!id) return;
			void getPick(id).then((r) => {
				if (r.ok) setPick(r.data.pick);
				else setFailed(true);
			});
		}, [id]),
	);

	const share = () => {
		if (!pick) return;
		void Share.share({ message: sendText(pick.title, pick.url) });
	};

	const close = () => {
		if (!pick) return;
		const closing = !pick.closed;
		Alert.alert(
			closing ? "Close this link?" : "Open this link again?",
			closing
				? `${pick.clientName} will see that the list was closed.`
				: `${pick.clientName} can see the list again.`,
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: closing ? "Close link" : "Open again",
					style: closing ? "destructive" : "default",
					onPress: async () => {
						const r = await updatePick(pick.id, { closed: closing });
						if (r.ok) setPick(r.data.pick);
						void loadPicks();
					},
				},
			],
		);
	};

	const remove = () => {
		if (!pick) return;
		Alert.alert(
			"Delete this list?",
			"The link stops working, and what your client said is gone.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Delete",
					style: "destructive",
					onPress: async () => {
						const r = await deletePick(pick.id);
						if (!r.ok) {
							Alert.alert("Couldn’t delete it", "Please try again.");
							return;
						}
						void loadPicks();
						router.back();
					},
				},
			],
		);
	};

	const top = (
		<View style={[styles.top, { paddingTop: insets.top + 4 }]}>
			<Pressable
				onPress={() => router.back()}
				hitSlop={10}
				accessibilityRole="button"
			>
				<Text style={styles.topSide}>‹ Back</Text>
			</Pressable>
			<Text style={styles.topTitle} numberOfLines={1}>
				{pick?.clientName ?? ""}
			</Text>
			<Pressable
				onPress={share}
				hitSlop={10}
				accessibilityRole="button"
				disabled={!pick}
			>
				<Text style={[styles.topSide, styles.right]}>Share</Text>
			</Pressable>
		</View>
	);

	if (!pick) {
		return (
			<View style={styles.screen}>
				{top}
				<View style={styles.center}>
					{failed ? (
						<Text style={styles.sub}>Couldn’t open this list.</Text>
					) : (
						<ActivityIndicator color={colors.ink3} />
					)}
				</View>
			</View>
		);
	}

	const freshNames = [
		...new Set(
			pick.fresh.map(
				(h) => pick.places.find((p) => p.id === h.communityId)?.name ?? "",
			),
		),
	].filter(Boolean);

	return (
		<View style={styles.screen}>
			{top}
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 110 },
				]}
			>
				<Text style={styles.title}>{pick.title}</Text>
				<Text style={styles.sub}>
					{pick.savedName ? `${pick.savedName} · ` : ""}
					{pick.closed ? "Closed · " : ""}Sent {ago(pick.createdAt)}
				</Text>

				<View style={styles.stats}>
					<Stat
						value={pick.openedAt ? ago(pick.openedAt) : "Not yet"}
						label="last opened"
					/>
					<Stat
						value={`${pick.watched} of ${pick.communities}`}
						label="tours watched"
					/>
					<Stat value={`♥ ${pick.liked}`} label="liked" tone="like" />
				</View>

				{pick.fresh.length > 0 ? (
					<View style={styles.alert}>
						<Text style={styles.alertTxt}>
							<Text style={styles.alertBold}>
								{pick.fresh.length} new{" "}
								{pick.fresh.length === 1 ? "home" : "homes"} since you sent
							</Text>
							{freshNames.length > 0 ? ` · ${freshNames.join(", ")}` : ""}
						</Text>
						<Pressable
							style={styles.alertBtn}
							onPress={() =>
								router.push({
									pathname: "/agent/picks/send",
									params: { id: pick.id },
								})
							}
							accessibilityRole="button"
						>
							<Text
								style={styles.ctaTxt}
							>{`Review & send to ${pick.clientName}`}</Text>
						</Pressable>
					</View>
				) : null}
				{pick.followers > 0 ? (
					<Text style={styles.follows}>
						{pick.followers === 1
							? `${pick.clientName} follows this list by email too`
							: `${pick.followers} people follow this list by email`}
					</Text>
				) : null}

				{pick.places.map((p) => {
					const r = p.reaction;
					return (
						<View key={p.id} style={styles.place}>
							<Image source={{ uri: p.cover }} style={styles.thumb} />
							<View style={styles.placeText}>
								<Text style={styles.placeName}>{p.name}</Text>
								<Text style={styles.react}>
									{r?.verdict === "like" ? (
										<Text style={styles.liked}>♥ Liked</Text>
									) : r?.verdict === "pass" ? (
										<Text style={styles.passed}>✕ Not for us</Text>
									) : null}
									{r?.verdict && r.watchedAt ? " · " : ""}
									{r?.watchedAt
										? "watched the tour"
										: !r?.verdict
											? "Not opened yet"
											: ""}
								</Text>
								{r?.note ? <Text style={styles.quote}>“{r.note}”</Text> : null}
								{(r?.openedHomes ?? []).map((h) =>
									h.address ? (
										<Text key={h.id} style={styles.opened}>
											Opened {h.address}
										</Text>
									) : null,
								)}
								<Text style={styles.homes}>
									{p.homes} for sale in budget · {p.homesAll} in all
								</Text>
							</View>
						</View>
					);
				})}

				<Pressable
					onPress={close}
					style={styles.textBtn}
					accessibilityRole="button"
				>
					<Text style={styles.textBtnTxt}>
						{pick.closed ? "Open the link again" : "Close the link"}
					</Text>
				</Pressable>
				<Pressable
					onPress={remove}
					style={styles.textBtn}
					accessibilityRole="button"
				>
					<Text style={[styles.textBtnTxt, styles.danger]}>
						Delete this list
					</Text>
				</Pressable>
			</ScrollView>

			<View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
				<Pressable
					style={[styles.cta, styles.ghost]}
					onPress={() =>
						router.push({
							pathname: "/agent/picks/edit",
							params: { id: pick.id },
						})
					}
					accessibilityRole="button"
				>
					<Text style={[styles.ctaTxt, styles.ghostTxt]}>Edit picks</Text>
				</Pressable>
				<Pressable
					style={styles.cta}
					onPress={share}
					accessibilityRole="button"
				>
					<Text style={styles.ctaTxt}>Share link</Text>
				</Pressable>
			</View>
		</View>
	);
}

function Stat({
	value,
	label,
	tone,
}: { value: string; label: string; tone?: "like" }) {
	return (
		<View style={styles.stat}>
			<Text
				style={[styles.statValue, tone === "like" && styles.liked]}
				numberOfLines={1}
			>
				{value}
			</Text>
			<Text style={styles.statLabel}>{label}</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	topSide: { ...textStyles.headline, color: colors.accent, minWidth: 56 },
	right: { textAlign: "right" },
	topTitle: { ...textStyles.headline, color: colors.ink, flexShrink: 1 },
	body: { paddingHorizontal: 20 },
	title: { ...textStyles.title2, color: colors.ink, marginTop: 4 },
	sub: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	stats: { flexDirection: "row", gap: 8, marginTop: 14 },
	stat: {
		flex: 1,
		backgroundColor: colors.surface2,
		borderRadius: radii.tile,
		paddingVertical: 10,
		paddingHorizontal: 8,
		alignItems: "center",
	},
	statValue: { ...textStyles.headline, color: colors.ink },
	statLabel: { ...textStyles.caption, color: colors.ink2, marginTop: 2 },
	alert: {
		borderWidth: 1,
		borderColor: colors.accent,
		borderRadius: radii.tile,
		padding: 12,
		marginTop: 14,
		gap: 10,
	},
	alertTxt: { ...textStyles.footnote, color: colors.accent },
	alertBold: { fontWeight: "700" },
	alertBtn: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 42,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 12,
	},
	follows: { ...textStyles.footnote, color: colors.ink2, marginTop: 8 },
	place: {
		flexDirection: "row",
		gap: 12,
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	thumb: {
		width: 52,
		height: 52,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	placeText: { flex: 1, minWidth: 0, gap: 2 },
	placeName: { ...textStyles.headline, color: colors.ink },
	react: { ...textStyles.footnote, color: colors.ink2 },
	liked: { color: colors.neg, fontWeight: "700" },
	passed: { color: colors.ink, fontWeight: "700" },
	quote: {
		...textStyles.footnote,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 8,
		paddingHorizontal: 8,
		paddingVertical: 5,
		marginTop: 3,
		overflow: "hidden",
	},
	opened: { ...textStyles.footnote, color: colors.ink2 },
	homes: { ...textStyles.caption, color: colors.ink3, marginTop: 2 },
	textBtn: { paddingVertical: 12, marginTop: 6 },
	textBtnTxt: { ...textStyles.body, color: colors.accent },
	danger: { color: colors.neg },
	foot: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		flexDirection: "row",
		gap: 10,
		paddingHorizontal: 20,
		paddingTop: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		backgroundColor: colors.bg,
	},
	cta: {
		flex: 1,
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
	},
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	ghost: {
		backgroundColor: colors.bg,
		borderWidth: 1.5,
		borderColor: colors.accent,
	},
	ghostTxt: { color: colors.accent },
});
