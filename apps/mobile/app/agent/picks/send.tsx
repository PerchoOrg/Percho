/**
 * New homes in a Community Picks list, before they go to the client
 * (phase888). Owner: 「agent subscribe 有更新再给clients发」 — the agent is told
 * first and chooses: every new home ticked, untick what does not fit, write a
 * line, send. It goes by the share sheet with the list's link; on the
 * client's page the sent homes are marked NEW. Unticked homes are passed over
 * and not offered again. Backing out changes nothing.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	type PickDetail,
	getPick,
	sendPickHomes,
} from "../../../lib/agent/api";
import { ago, dollars, homeSpecs, sendText } from "../../../lib/agent/picks";
import { useAgentStore } from "../../../state/agent";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function SendHomesScreen() {
	const insets = useSafeAreaInsets();
	const { id } = useLocalSearchParams<{ id: string }>();
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (!id) return;
		void getPick(id).then((r) => {
			if (!r.ok) {
				Alert.alert("Couldn’t open this list", "Please try again.");
				router.back();
				return;
			}
			const p = r.data.pick;
			setPick(p);
			const n = p.fresh.length;
			setMessage(
				n === 1
					? "A new home just listed in your picks."
					: `${n} new homes just listed in your picks.`,
			);
		});
	}, [id]);

	if (!pick) {
		return (
			<View style={[styles.screen, styles.center]}>
				<ActivityIndicator color={colors.ink3} />
			</View>
		);
	}

	const sent = pick.fresh.filter((h) => !left.has(h.id)).map((h) => h.id);
	const skipped = pick.fresh.filter((h) => left.has(h.id)).map((h) => h.id);
	const nameOf = (communityId: string) =>
		pick.places.find((p) => p.id === communityId)?.name ?? "";

	const send = async () => {
		const shared = await Share.share({
			message: sendText(message, pick.url),
		}).catch(() => null);
		if (!shared || shared.action === Share.dismissedAction) return;
		setBusy(true);
		const r = await sendPickHomes(pick.id, sent, skipped);
		setBusy(false);
		if (!r.ok) {
			Alert.alert(
				"Sent, but not marked",
				"The homes may show as new here again.",
			);
		}
		void loadPicks();
		router.back();
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<View style={[styles.top, { paddingTop: insets.top + 4 }]}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={10}
					accessibilityRole="button"
				>
					<Text style={styles.topSide}>‹ Back</Text>
				</Pressable>
				<Text style={styles.topTitle} numberOfLines={1}>
					New for {pick.clientName}
				</Text>
				<Text style={[styles.topSide, styles.hidden]}>‹ Back</Text>
			</View>
			<ScrollView
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
			>
				{pick.fresh.length === 0 ? (
					<Text style={styles.sub}>Nothing new since you last sent.</Text>
				) : null}
				{pick.fresh.map((h) => {
					const on = !left.has(h.id);
					return (
						<Pressable
							key={h.id}
							style={styles.home}
							onPress={() =>
								setLeft((s) => {
									const next = new Set(s);
									if (next.has(h.id)) next.delete(h.id);
									else next.add(h.id);
									return next;
								})
							}
							accessibilityRole="checkbox"
							accessibilityState={{ checked: on }}
						>
							<View style={[styles.tick, !on && styles.tickOff]}>
								{on ? <Text style={styles.tickTxt}>✓</Text> : null}
							</View>
							{h.photo ? (
								<Image source={{ uri: h.photo }} style={styles.photo} />
							) : (
								<View style={styles.photo} />
							)}
							<View style={styles.homeText}>
								<Text style={styles.price}>{dollars(h.price)}</Text>
								<Text style={styles.line} numberOfLines={1}>
									{[nameOf(h.communityId), homeSpecs(h)]
										.filter(Boolean)
										.join(" · ")}
								</Text>
								{h.address ? (
									<Text style={styles.line} numberOfLines={1}>
										{h.address}
									</Text>
								) : null}
								<Text style={styles.small}>Listed {ago(h.listedAt)}</Text>
							</View>
						</Pressable>
					);
				})}
				<View style={styles.field}>
					<Text style={styles.fieldLabel}>Your message</Text>
					<TextInput
						style={styles.fieldInput}
						value={message}
						onChangeText={setMessage}
						multiline
						maxLength={1000}
					/>
				</View>
				<Text style={styles.small}>
					The link to the list goes under your message.
				</Text>
			</ScrollView>
			<View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
				<Pressable
					style={[styles.cta, (sent.length === 0 || busy) && styles.ctaOff]}
					onPress={send}
					disabled={sent.length === 0 || busy}
					accessibilityRole="button"
				>
					{busy ? (
						<ActivityIndicator color={colors.onCard} />
					) : (
						<Text style={styles.ctaTxt}>
							Send {sent.length} {sent.length === 1 ? "home" : "homes"}
						</Text>
					)}
				</Pressable>
				<Pressable
					onPress={() => router.back()}
					style={styles.later}
					accessibilityRole="button"
				>
					<Text style={styles.laterTxt}>Not now</Text>
				</Pressable>
			</View>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { alignItems: "center", justifyContent: "center" },
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	topSide: { ...textStyles.headline, color: colors.accent, minWidth: 56 },
	hidden: { opacity: 0 },
	topTitle: { ...textStyles.headline, color: colors.ink, flexShrink: 1 },
	body: { paddingHorizontal: 20, paddingBottom: 24 },
	sub: { ...textStyles.body, color: colors.ink2, marginVertical: 16 },
	home: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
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
	tickTxt: { color: colors.onCard, fontSize: 14, fontWeight: "700" },
	photo: {
		width: 84,
		height: 64,
		borderRadius: 9,
		backgroundColor: colors.surface2,
	},
	homeText: { flex: 1, minWidth: 0 },
	price: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2 },
	small: { ...textStyles.caption, color: colors.ink3, marginTop: 2 },
	field: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingTop: 9,
		paddingBottom: 10,
		marginTop: 16,
		marginBottom: 6,
	},
	fieldLabel: { ...textStyles.footnote, color: colors.ink2 },
	fieldInput: {
		...textStyles.body,
		color: colors.ink,
		paddingVertical: 3,
		minHeight: 72,
		textAlignVertical: "top",
	},
	foot: {
		paddingHorizontal: 20,
		paddingTop: 10,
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
	ctaOff: { opacity: 0.5 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	later: { alignItems: "center", paddingTop: 10 },
	laterTxt: { ...textStyles.body, color: colors.ink3 },
});
