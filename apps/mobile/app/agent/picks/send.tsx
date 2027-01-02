/**
 * New homes in a Community Picks list, before they go to the client
 * (phase888). Owner: 「agent subscribe 有更新再给clients发」 — the agent is told
 * first and chooses: every new home ticked, untick what does not fit, write a
 * line, send. It goes by the share sheet with the list's link — or, to a
 * client with a conversation, into it (phase1137); on the client's page the
 * sent homes are marked NEW. Opened, all of them are passed over and not
 * offered again, in this list or another of the same client's, sent or not
 * (phase1671; owner, 2027-01-01: 「点了review之后不管发不发都取消这个提示」 —
 * until then backing out changed nothing, and only "Don't send these",
 * phase1168, passed them over). The client's page has them all the same,
 * among the homes for sale, and so has ＋ › Homes for sale.
 *
 * The homes stand under their community (phase947; owner: 「和community要关联
 * 一下」): its cover, name, figures and what the client said of it (liked /
 * passed), the header opening the community's page. The message names the
 * communities of the ticked homes until the agent edits it.
 *
 * phase1047 (owner: 「4 community哪来的只看到一个 界面和给buyer消息再优化一下」):
 * the line under the title had been the list's own title ("t5, 4 communities
 * I'd love to show you"), read as four new communities; it now says how many
 * homes are new, where, and that the rest of the list has none. The message
 * greets the client and says what the home is; the box shows the link that
 * goes under it — to the community itself when all the homes are in one.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	KeyboardAvoidingView,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NewBadge } from "../../../components/agent/picks/NewBadge";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import {
	type PickDetail,
	getPick,
	problem,
	sendPickHomes,
	sendToClient,
} from "../../../lib/agent/api";
import {
	ago,
	dollars,
	figuresLine,
	homeSpecs,
	newHomesMessage,
	newHomesSummary,
	sendText,
} from "../../../lib/agent/picks";
import { coverWideUrl } from "../../../lib/api/base";
import { sendMessage } from "../../../lib/messages/api";
import { openPlace } from "../../../lib/place/open-card";
import { makeUuid } from "../../../lib/uuid";
import { useAgentStore } from "../../../state/agent";
import { colors, radii, redline } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function SendHomesScreen() {
	const insets = useSafeAreaInsets();
	const { id } = useLocalSearchParams<{ id: string }>();
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
	const [message, setMessage] = useState("");
	/** The message follows the ticks until the agent writes their own. */
	const [edited, setEdited] = useState(false);
	const [busy, setBusy] = useState(false);
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();

	useEffect(() => {
		if (!id) return;
		void getPick(id).then((r) => {
			if (!r.ok) {
				Alert.alert("Couldn’t open this list", "Please try again.");
				router.back();
				return;
			}
			const { pick } = r.data;
			setPick(pick);
			// Looked at. What is ticked is still sent from here; not saved, they
			// are offered again.
			if (pick.fresh.length > 0)
				void sendPickHomes(
					id,
					[],
					pick.fresh.map((h) => h.id),
				).then((saved) => {
					if (saved.ok) void loadPicks();
				});
		});
	}, [id, loadPicks]);

	if (!pick) {
		return (
			<View style={styles.screen}>
				<PageBar onBack={() => router.back()} />
				<View style={styles.center}>
					<ActivityIndicator color={colors.ink3} />
				</View>
			</View>
		);
	}

	const title = `New homes for ${pick.clientName}`;

	const sent = pick.fresh.filter((h) => !left.has(h.id)).map((h) => h.id);
	const skipped = pick.fresh.filter((h) => left.has(h.id)).map((h) => h.id);
	// Each community with new homes, in the list's order; a home whose
	// community is not on the list (should not happen) goes in a group of its own.
	const groups = [
		...pick.places.map((place) => ({
			place,
			homes: pick.fresh.filter((h) => h.communityId === place.id),
		})),
		{
			place: null,
			homes: pick.fresh.filter(
				(h) => !pick.places.some((p) => p.id === h.communityId),
			),
		},
	].filter((g) => g.homes.length > 0);
	const ticked = groups.filter((g) => g.homes.some((h) => !left.has(h.id)));
	const said = edited
		? message
		: newHomesMessage(
				pick.clientName,
				pick.fresh.filter((h) => !left.has(h.id)),
				ticked.map((g) => g.place?.name ?? ""),
			);
	// All the homes in one community: the link opens the list at it.
	const only = ticked.length === 1 ? ticked[0]?.place : null;
	const url = only ? `${pick.url}#${only.slug}` : pick.url;
	const firstName = pick.clientName.split(" ")[0] ?? pick.clientName;
	const toggle = (homeId: string) =>
		setLeft((s) => {
			const next = new Set(s);
			if (next.has(homeId)) next.delete(homeId);
			else next.add(homeId);
			return next;
		});

	/** Into their conversation: the line, then the homes (phase1137). */
	const sendInApp = async (threadId: string, withAgent?: string | null) => {
		setBusy(true);
		const r = await sendPickHomes(pick.id, sent, skipped, true);
		// The homes are sent and marked; a line that did not go is written again
		// in the conversation.
		const line = said.trim();
		const message = { id: makeUuid(), body: line };
		const wrote =
			r.ok && line
				? await (withAgent
						? sendMessage({ ...message, agentId: withAgent })
						: sendToClient(threadId, message))
				: r;
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t send the homes", problem(r));
			return;
		}
		if (!wrote.ok) {
			Alert.alert("The homes are sent, your message is not", problem(wrote));
		}
		void loadPicks();
		router.back();
	};

	const send = async () => {
		if (pick.threadId) return sendInApp(pick.threadId, pick.withAgent);
		const shared = await Share.share({
			message: sendText(said, url),
		}).catch(() => null);
		if (!shared || shared.action === Share.dismissedAction) return;
		setBusy(true);
		const r = await sendPickHomes(pick.id, sent, skipped);
		setBusy(false);
		if (!r.ok) {
			Alert.alert(
				"Sent, but not marked",
				`They may not show as NEW on ${firstName}’s page.`,
			);
		}
		void loadPicks();
		router.back();
	};

	/** None of them goes: they are not offered again. */
	const passOver = async () => {
		setBusy(true);
		const r = await sendPickHomes(
			pick.id,
			[],
			pick.fresh.map((h) => h.id),
		);
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t save that", problem(r));
			return;
		}
		void loadPicks();
		router.back();
	};

	return (
		<KeyboardAvoidingView style={styles.screen} behavior="padding">
			<PageBar
				onBack={() => router.back()}
				title={title}
				collapsed={collapsed}
			/>
			<ScrollView
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{title}
				</PageTitle>
				<Text style={styles.sub}>
					{newHomesSummary(
						pick.fresh.length,
						groups.map((g) => g.place?.name ?? ""),
						pick.places.length,
					)}
				</Text>
				{groups.map(({ place, homes }) => (
					<View key={place?.id ?? "other"} style={styles.group}>
						{place ? (
							<Pressable
								style={styles.place}
								onPress={() =>
									void openPlace(
										groups.flatMap((g) =>
											g.place ? `/community/${g.place.slug}` : [],
										),
										`/community/${place.slug}`,
										"messages",
									)
								}
								accessibilityRole="button"
								accessibilityLabel={place.name}
							>
								<Image
									resizeMethod="resize"
									source={{ uri: coverWideUrl(place.cover) }}
									style={styles.cover}
								/>
								<View style={styles.placeText}>
									<Text style={styles.placeName} numberOfLines={1}>
										{place.name}
									</Text>
									<Text style={styles.line} numberOfLines={1}>
										{place.place}
									</Text>
									<Text style={styles.figures} numberOfLines={2}>
										{figuresLine(place.price, place.facts)}
									</Text>
									{/* What the client said of it, a line of its own (phase952). */}
									<Verdict
										verdict={place.reaction?.verdict ?? null}
										who={firstName}
									/>
								</View>
								<NewBadge />
							</Pressable>
						) : null}
						{/* Worded as the buyer's button (phase952): how many, how many new. */}
						<Text style={styles.count}>
							{place
								? `${Math.max(place.homes, homes.length)} for sale in budget · ${homes.length} new`
								: `${homes.length} new`}
						</Text>
						{homes.map((h) => {
							const on = !left.has(h.id);
							return (
								<Pressable
									key={h.id}
									style={styles.home}
									onPress={() => toggle(h.id)}
									accessibilityRole="checkbox"
									accessibilityState={{ checked: on }}
								>
									{h.photo ? (
										<Image
											resizeMethod="resize"
											source={{ uri: h.photo }}
											style={styles.photo}
										/>
									) : (
										<View style={styles.photo} />
									)}
									<View style={styles.homeText}>
										<Text style={styles.price}>{dollars(h.price)}</Text>
										<Text style={styles.line} numberOfLines={1}>
											{homeSpecs(h)}
										</Text>
										{h.address ? (
											<Text style={styles.line} numberOfLines={1}>
												{h.address}
											</Text>
										) : null}
										<Text style={styles.when}>Listed {ago(h.listedAt)}</Text>
									</View>
									<View style={[styles.tick, !on && styles.tickOff]}>
										{on ? <Text style={styles.tickTxt}>✓</Text> : null}
									</View>
								</Pressable>
							);
						})}
					</View>
				))}
				{pick.fresh.length > 0 ? (
					<View style={styles.field}>
						<Text style={styles.fieldLabel}>Your message to {firstName}</Text>
						<TextInput
							style={styles.fieldInput}
							value={said}
							onChangeText={(t) => {
								setEdited(true);
								setMessage(t);
							}}
							multiline
							maxLength={1000}
						/>
						{/* What goes under it, as the client will see it. */}
						{pick.threadId ? null : (
							<Text style={styles.link} numberOfLines={1}>
								{url.replace(/^https?:\/\/(www\.)?/, "")}
							</Text>
						)}
					</View>
				) : null}
			</ScrollView>
			{/* Opened again from an old notice: nothing to write or send. */}
			{pick.fresh.length > 0 ? (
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
						onPress={() => void passOver()}
						disabled={busy}
						style={styles.later}
						accessibilityRole="button"
					>
						<Text style={styles.laterTxt}>
							{pick.fresh.length === 1
								? "Don’t send this home"
								: "Don’t send these"}
						</Text>
					</Pressable>
				</View>
			) : null}
		</KeyboardAvoidingView>
	);
}

/** What the client said of the community on the list, if anything. */
function Verdict({
	verdict,
	who,
}: {
	verdict: "like" | "pass" | null;
	who: string;
}) {
	if (!verdict) return null;
	const like = verdict === "like";
	return (
		<Text style={[styles.verdict, like ? styles.heart : null]}>
			{like ? `♥ ${who} liked it` : `✕ ${who} passed on it`}
		</Text>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	body: { paddingHorizontal: 20, paddingBottom: 24 },
	sub: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	group: {
		marginTop: 16,
		borderRadius: radii.tile + 4,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		backgroundColor: colors.surface,
		overflow: "hidden",
	},
	place: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		padding: 12,
		backgroundColor: colors.surface2,
	},
	cover: {
		width: 64,
		height: 64,
		borderRadius: 10,
		backgroundColor: colors.border,
	},
	placeText: { flex: 1, minWidth: 0 },
	/** Room on the right for the NEW in the corner. */
	placeName: { ...textStyles.sectionHead, color: colors.ink, paddingRight: 44 },
	figures: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 2,
	},
	verdict: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.ink,
		marginTop: 2,
	},
	heart: { color: redline.saved },
	count: {
		...textStyles.caption,
		color: colors.accent,
		paddingHorizontal: 12,
		paddingTop: 12,
	},
	home: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		marginHorizontal: 12,
		paddingVertical: 12,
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
		width: 112,
		height: 84,
		borderRadius: 9,
		backgroundColor: colors.surface2,
	},
	homeText: { flex: 1, minWidth: 0 },
	price: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2 },
	when: { ...textStyles.footnote, color: colors.ink3, marginTop: 2 },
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
	link: { ...textStyles.footnote, color: colors.accent, marginTop: 6 },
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
