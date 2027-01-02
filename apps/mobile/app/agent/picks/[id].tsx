/**
 * One client's Community Picks (phase888; laid out again in phase904 — owner:
 * 「agent界面打开某一个pick 重新设计一下 title有点小？」): what the client did
 * with it.
 *
 *   · A large head: the client's initials and name, the state, the picks'
 *     name and when it went.
 *   · Three figures: liked, tours watched, last opened.
 *   · New homes in budget since the last send, with the way to send them —
 *     the agent decides (owner: 「agent subscribe 有更新再给clients发」).
 *   · Preview: the client's own page in the app, recording nothing
 *     (`app/picks/[code].tsx`, phase1122; owner: 「Preview能只做站内预览吗
 *     所有分享出去的都是正式可以吗」). From phase1083 it was the web page with
 *     `?preview=1`, a link anyone could pass on.
 *   · Each community as a card: its cover and three figures, the client's
 *     answer, their note, the homes they opened, and the agent's own line.
 *   · At the foot: Edit and Share link; Close and Delete behind "…".
 *
 * Where more than one person is on the link, its figures are everybody's, and
 * each card says who liked the place, who not, and what each wrote (phase1636,
 * `Everybody`; owner, 2026-12-31: 「看到谁谁谁点赞，谁谁谁点赞，以及谁谁谁说了什么话」).
 * A row of its people says who has opened it and who has sent a shortlist; a
 * name opens that person's page.
 *
 * Read again each time it is shown.
 */
import { placeSaid } from "@percho/shared/picks";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NewBadge } from "../../../components/agent/picks/NewBadge";
import { PageBar } from "../../../components/page-bar/PageBar";
import { Everybody } from "../../../components/picks/Everybody";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import {
	type PickDetail,
	deletePick,
	getPick,
	updatePick,
} from "../../../lib/agent/api";
import {
	type Person,
	linkName,
	peopleOf,
	peopleSummary,
	saidBy,
	totals,
} from "../../../lib/agent/people";
import { askToClose, askToDelete } from "../../../lib/agent/pick-ask";
import {
	type PickStatusTone,
	ago,
	figuresLine,
	initials,
	pickName,
	pickStatus,
	sendText,
} from "../../../lib/agent/picks";
import { shareOut } from "../../../lib/agent/share-out";
import { coverWideUrl } from "../../../lib/api/base";
import { useAgentStore } from "../../../state/agent";
import { useMenu } from "../../../state/menu";
import { colors, explore, radii, redline } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

const READ_AGAIN_MS = 20_000;

export default function PickScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const { id } = useLocalSearchParams<{ id: string }>();
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [pick, setPick] = useState<PickDetail | null>(null);
	const [failed, setFailed] = useState(false);

	// What the client does while the agent looks on comes in (phase1645).
	useFocusEffect(
		useCallback(() => {
			if (!id) return;
			const read = () =>
				void getPick(id).then((r) => {
					if (r.ok) setPick(r.data.pick);
					else setFailed(true);
				});
			read();
			const timer = setInterval(read, READ_AGAIN_MS);
			return () => clearInterval(timer);
		}, [id]),
	);

	/** Sharing a draft makes it Active (phase921) — once the sheet says it went (phase1179). */
	const share = async () => {
		if (!pick) return;
		const went = await shareOut(sendText(pick.title, pick.url));
		if (!pick.draft || !went) return;
		const r = await updatePick(pick.id, { shared: true });
		if (r.ok) setPick(r.data.pick);
		void loadPicks();
	};

	const setClosed = async (closing: boolean) => {
		if (!pick) return;
		const r = await updatePick(pick.id, { closed: closing });
		if (r.ok) setPick(r.data.pick);
		void loadPicks();
	};

	const remove = () => {
		if (!pick) return;
		askToDelete(async () => {
			const r = await deletePick(pick.id);
			if (!r.ok) {
				Alert.alert("Couldn’t delete it", "Please try again.");
				return;
			}
			void loadPicks();
			router.back();
		});
	};

	const more = () => {
		if (!pick) return;
		// Android sets an alert's three buttons out of order, across its two
		// sides; there the app's own menu holds them, as written.
		if (Platform.OS === "android") {
			useMenu.getState().open(
				[
					pick.closed
						? { label: "Open the link again", go: () => void setClosed(false) }
						: {
								label: "Close the link",
								destructive: true,
								go: () => askToClose(pick, () => void setClosed(true)),
							},
					{ label: "Delete this list", destructive: true, go: remove },
				],
				"Cancel",
			);
			return;
		}
		// No title: the page under it already has the name at its head (phase1674).
		Alert.alert("", undefined, [
			pick.closed
				? { text: "Open the link again", onPress: () => void setClosed(false) }
				: {
						text: "Close the link",
						style: "destructive",
						onPress: () => askToClose(pick, () => void setClosed(true)),
					},
			{ text: "Delete this list", style: "destructive", onPress: remove },
			{ text: "Cancel", style: "cancel" },
		]);
	};

	const top = (
		<PageBar
			onBack={() => router.back()}
			title={pick?.clientName ?? ""}
			collapsed={collapsed}
			right={
				<Pressable
					onPress={more}
					hitSlop={10}
					disabled={!pick}
					accessibilityRole="button"
					accessibilityLabel="More"
				>
					<Text style={styles.more}>•••</Text>
				</Pressable>
			}
		/>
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

	const status = pickStatus(pick);
	const people = peopleOf(pick);
	/** More than one person is on it, or may be: everything is everybody's. */
	const many = pick.shared || people.length > 1;
	const byPerson = saidBy(people);
	const all = totals(
		people,
		pick.places.map((p) => p.id),
	);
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
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				{/* The head: who, how it stands, which picks, when. */}
				{pick.shared ? (
					<>
						<View style={styles.linkHead}>
							<Text
								style={[styles.client, styles.linkTitle]}
								onLayout={onTitleLayout}
								accessibilityRole="header"
							>
								{linkName(pick)}
							</Text>
							<Text style={[styles.status, TONE[status.tone]]}>
								{status.label}
							</Text>
						</View>
						<Text style={styles.picksName}>{pick.clientName}</Text>
						<Text style={styles.sub}>{peopleSummary(pick)}</Text>
					</>
				) : (
					<>
						<View style={styles.head}>
							<View style={styles.avatar}>
								<Text style={styles.avatarTxt}>
									{initials(pick.clientName)}
								</Text>
							</View>
							<Text style={[styles.status, TONE[status.tone]]}>
								{status.label}
							</Text>
						</View>
						{/* The page's large title (the bar's small one once scrolled past). */}
						<Text
							style={styles.client}
							onLayout={onTitleLayout}
							accessibilityRole="header"
						>
							{pick.clientName}
						</Text>
						<Text style={styles.picksName}>{pickName(pick)}</Text>
						<Text style={styles.sub}>
							Sent {ago(pick.createdAt)}
							{pick.openedAt
								? ` · opened ${ago(pick.openedAt)}`
								: " · not opened yet"}
						</Text>
					</>
				)}
				<View style={styles.stats}>
					<Stat value={`${all.liked}`} label="liked" tone="like" />
					{many ? (
						<Stat value={`${all.maybe}`} label="maybe" />
					) : (
						<Stat
							value={`${pick.watched} of ${pick.communities + (pick.cities ?? 0)}`}
							label="tours watched"
						/>
					)}
					<Stat
						value={`${all.notes}`}
						label={all.notes === 1 ? "note" : "notes"}
					/>
				</View>
				{many ? <People people={people} /> : null}

				{pick.fresh.length > 0 ? (
					<Pressable
						style={({ pressed }) => [styles.fresh, pressed && styles.down]}
						onPress={() =>
							router.push({
								pathname: "/agent/picks/send",
								params: { id: pick.id },
							})
						}
						accessibilityRole="button"
					>
						<View style={styles.freshText}>
							<Text style={styles.freshTitle}>
								{pick.fresh.length} new{" "}
								{pick.fresh.length === 1 ? "home" : "homes"} to send
							</Text>
							<Text style={styles.freshLine} numberOfLines={1}>
								{freshNames.join(", ")}
							</Text>
						</View>
						<Text style={styles.freshGo}>Review ›</Text>
					</Pressable>
				) : null}

				{/* The button is phase904's — owner: 「换一个 preview button 在这个页面
				    里」. */}
				<Pressable
					style={({ pressed }) => [styles.preview, pressed && styles.down]}
					onPress={() =>
						router.push({
							pathname: "/picks/[code]",
							params: { code: pick.code, preview: "1" },
						})
					}
					accessibilityRole="button"
				>
					<Text style={styles.previewTxt}>
						{pick.shared
							? "Preview what they see"
							: `Preview what ${pick.clientName} sees`}
					</Text>
				</Pressable>
				{pick.followers > 0 ? (
					<Text style={styles.follows}>
						{pick.followers === 1
							? `${pick.clientName} also follows this list by email`
							: `${pick.followers} people follow this list by email`}
					</Text>
				) : null}

				<Text style={styles.section}>Communities</Text>
				{pick.places.map((p) => {
					const r = p.reaction;
					const everybody = many ? placeSaid(byPerson, p.id) : null;
					// A maybe and a pass's reason come from a buyer's own page (phase1063).
					const said = r?.answer ?? r?.verdict;
					const answer =
						said === "like"
							? { text: "♥ Liked", style: styles.liked }
							: said === "maybe"
								? { text: "Maybe", style: styles.maybe }
								: said === "pass"
									? {
											text: r?.passReason
												? `✕ Not for us · ${r.passReason}`
												: "✕ Not for us",
											style: styles.passed,
										}
									: r?.watchedAt
										? { text: "Watched", style: styles.watched }
										: { text: "Not looked at yet", style: styles.unseen };
					const own = pick.reasons?.[p.id];
					// New homes there not sent yet (phase952; owner: 「agent那边也要加」).
					const fresh = pick.fresh.some((h) => h.communityId === p.id);
					return (
						<View key={p.id} style={styles.card}>
							{fresh ? <NewBadge inset={10} /> : null}
							<View style={styles.cardRow}>
								<Image
									resizeMethod="resize"
									source={{ uri: coverWideUrl(p.cover) }}
									style={styles.cover}
								/>
								<View style={styles.cardText}>
									<Text
										style={[styles.cardName, fresh && styles.cardNameNew]}
										numberOfLines={1}
									>
										{p.name}
									</Text>
									<Text
										style={styles.cardFigures}
										numberOfLines={1}
										adjustsFontSizeToFit
										minimumFontScale={0.7}
									>
										{figuresLine(p.price, p.facts)}
									</Text>
									{many ? (
										everybody ? null : (
											<Text style={[styles.answer, styles.unseen]}>
												No answers yet
											</Text>
										)
									) : (
										<Text style={[styles.answer, answer.style]}>
											{answer.text}
										</Text>
									)}
								</View>
							</View>
							{everybody ? <Everybody said={everybody} /> : null}
							{r?.note && !many ? (
								<Text style={styles.quote}>“{r.note}”</Text>
							) : null}
							{(r?.openedHomes ?? []).map((h) =>
								h.address ? (
									<Text key={h.id} style={styles.opened}>
										Opened {h.address}
									</Text>
								) : null,
							)}
							{own ? <Text style={styles.own}>Your line: {own}</Text> : null}
						</View>
					);
				})}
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
					<Text style={[styles.ctaTxt, styles.ghostTxt]}>Edit</Text>
				</Pressable>
				<Pressable
					style={styles.cta}
					onPress={() => void share()}
					accessibilityRole="button"
				>
					<Text style={styles.ctaTxt}>Share link</Text>
				</Pressable>
			</View>
		</View>
	);
}

/** Everybody on the link, and how far each is; a name opens their page. */
function People({ people }: { people: readonly Person[] }) {
	if (people.length === 0)
		return (
			<Text style={styles.nobody}>
				Whoever opens the link and answers is here, by name.
			</Text>
		);
	return (
		<ScrollView
			horizontal
			showsHorizontalScrollIndicator={false}
			style={styles.people}
			contentContainerStyle={styles.peopleRow}
		>
			{people.map((who) => {
				const at = who.answeredAt
					? "Sent a shortlist"
					: who.openedAt
						? "Opened"
						: "Not opened yet";
				return (
					<Pressable
						key={who.id}
						style={({ pressed }) => [styles.person, pressed && styles.down]}
						onPress={() =>
							router.push({
								pathname: "/agent/clients/[id]",
								params: { id: who.id },
							})
						}
						disabled={!who.opens}
						accessibilityRole="button"
					>
						<View style={styles.small}>
							<Text style={styles.smallTxt}>{initials(who.label)}</Text>
						</View>
						<View>
							<Text style={styles.personName}>{who.label}</Text>
							<Text style={styles.personAt}>{at}</Text>
						</View>
					</Pressable>
				);
			})}
		</ScrollView>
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
				{tone === "like" ? `♥ ${value}` : value}
			</Text>
			<Text style={styles.statLabel}>{label}</Text>
		</View>
	);
}

const TONE: Record<PickStatusTone, { color: string; backgroundColor: string }> =
	{
		active: { color: explore.posInk, backgroundColor: explore.posBg },
		draft: { color: colors.ink2, backgroundColor: colors.surface2 },
		closed: { color: colors.ink3, backgroundColor: colors.surface2 },
	};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	more: {
		fontSize: 18,
		letterSpacing: 1,
		color: colors.accent,
		fontWeight: "700",
	},
	body: { paddingHorizontal: 20 },
	head: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 8,
	},
	avatar: {
		width: 56,
		height: 56,
		borderRadius: 28,
		backgroundColor: explore.posBg,
		alignItems: "center",
		justifyContent: "center",
	},
	avatarTxt: { ...textStyles.title2, fontSize: 20, color: colors.accent },
	status: {
		...textStyles.footnote,
		fontWeight: "700",
		borderRadius: radii.pill,
		paddingHorizontal: 11,
		paddingVertical: 4,
		overflow: "hidden",
	},
	client: { ...textStyles.title1, color: colors.ink, marginTop: 12 },
	linkHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		marginTop: 8,
	},
	linkTitle: { marginTop: 0, flexShrink: 1 },
	nobody: { ...textStyles.body, color: colors.ink2, marginTop: 16 },
	/** To the screen's edges, past the page's own margin. */
	people: { marginTop: 14, marginHorizontal: -20 },
	peopleRow: { paddingHorizontal: 20, gap: 8 },
	person: {
		flexDirection: "row",
		alignItems: "center",
		gap: 9,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile,
		paddingLeft: 9,
		paddingRight: 14,
		paddingVertical: 8,
	},
	small: {
		width: 32,
		height: 32,
		borderRadius: 16,
		backgroundColor: explore.posBg,
		alignItems: "center",
		justifyContent: "center",
	},
	smallTxt: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	personName: { ...textStyles.headline, fontSize: 15, color: colors.ink },
	personAt: { ...textStyles.footnote, fontSize: 12.5, color: colors.ink2 },
	picksName: {
		...textStyles.headline,
		fontWeight: "500",
		color: colors.ink2,
		marginTop: 4,
	},
	sub: { ...textStyles.footnote, color: colors.ink3, marginTop: 4 },
	stats: { flexDirection: "row", gap: 8, marginTop: 18 },
	stat: {
		flex: 1,
		backgroundColor: colors.surface2,
		borderRadius: radii.tile,
		paddingVertical: 12,
		paddingHorizontal: 8,
		alignItems: "center",
	},
	statValue: { ...textStyles.title2, fontSize: 20, color: colors.ink },
	statLabel: {
		...textStyles.footnote,
		fontSize: 12,
		color: colors.ink2,
		marginTop: 2,
	},
	down: { opacity: 0.85 },
	fresh: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		backgroundColor: colors.accent,
		borderRadius: radii.tile + 2,
		padding: 14,
		marginTop: 14,
	},
	freshText: { flex: 1, minWidth: 0 },
	freshTitle: { ...textStyles.headline, color: colors.onCard },
	freshLine: { ...textStyles.footnote, color: colors.onBandDim },
	freshGo: { ...textStyles.headline, fontSize: 15, color: colors.onCard },
	preview: {
		borderWidth: 1.5,
		borderColor: colors.accent,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 14,
	},
	previewTxt: { ...textStyles.headline, color: colors.accent },
	follows: { ...textStyles.footnote, color: colors.ink2, marginTop: 8 },
	section: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},
	card: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile + 2,
		padding: 10,
		marginBottom: 10,
		gap: 8,
	},
	cardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	cover: {
		width: 72,
		height: 72,
		borderRadius: 11,
		backgroundColor: colors.surface2,
	},
	cardText: { flex: 1, minWidth: 0, gap: 3 },

	cardName: { ...textStyles.headline, color: colors.ink },
	/** Room for the NEW in the corner, beside the name only. */
	cardNameNew: { paddingRight: 48 },
	cardFigures: { ...textStyles.footnote, color: colors.ink2 },
	answer: { ...textStyles.footnote, fontWeight: "700" },
	liked: { color: redline.saved },
	passed: { color: colors.ink },
	maybe: { color: colors.accent },
	watched: { color: colors.accent },
	unseen: { color: colors.ink3, fontWeight: "500" },
	quote: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 9,
		paddingHorizontal: 10,
		paddingVertical: 8,
		overflow: "hidden",
	},
	opened: { ...textStyles.footnote, color: colors.ink2 },
	own: { ...textStyles.footnote, color: colors.ink3 },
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
