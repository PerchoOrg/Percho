/**
 * New Community Picks for a client (phase888) — and, with `?id=`, changing
 * one. Owner on `/demos/client-picks-v2`: 「可以」, name 「a」.
 *
 * Two steps on one screen:
 *   1. Who it is for, and the conditions — the Search finder's four slots and
 *      sheets, the same options (never a second set). Under them, the filmed
 *      communities that pass, found by the server with their homes in budget
 *      counted; all ticked, the agent unticks what does not fit.
 *   2. A title (the places and budget unless written), a note, and "Watch for
 *      new homes" — the agent's own subscription: new homes in budget are told
 *      to them first, and they choose what to send. Then the link goes out by
 *      the share sheet, and the list's page opens.
 *
 * Changing a list keeps its conditions (its homes were counted by them); the
 * agent ticks and unticks among what they find, and rewrites the words.
 */
import {
	type FinderFilters,
	type FinderKind,
	NO_FILTERS,
	kindsWords,
	moreCount,
	priceWords,
	whereWords,
} from "@percho/shared/finder";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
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
	Switch,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	FinderSheet,
	type FinderSheetName,
} from "../../../components/search/FinderSheet";
import { useFeedPool } from "../../../hooks/use-feed-pool";
import {
	type PickTile,
	createPick,
	getPick,
	previewPicks,
	updatePick,
} from "../../../lib/agent/api";
import { sendText } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { communityFeatures } from "../../../lib/feed/place-score";
import { useAgentStore } from "../../../state/agent";
import { useFunnelStore } from "../../../state/funnel";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function NewPicksScreen() {
	const insets = useSafeAreaInsets();
	const editing = useLocalSearchParams<{ id?: string }>().id ?? null;
	const loadPicks = useAgentStore((s) => s.loadPicks);

	const [step, setStep] = useState<"find" | "share">("find");
	const [clientName, setClientName] = useState("");
	const [filters, setFilters] = useState<FinderFilters>(NO_FILTERS);
	const [kind, setKind] = useState<FinderKind>("all");
	const [sheet, setSheet] = useState<FinderSheetName | null>(null);
	const [found, setFound] = useState<PickTile[] | null>(null);
	const [finding, setFinding] = useState(false);
	/** Unticked ids; everything else found is in the list. */
	const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
	const [title, setTitle] = useState("");
	const [titleHint, setTitleHint] = useState("");
	const [note, setNote] = useState("");
	const [watchNew, setWatchNew] = useState(true);
	const [busy, setBusy] = useState(false);
	const [loaded, setLoaded] = useState(editing === null);

	// The options greyed out in the sheets are read off the phone's own pool,
	// as on the Search tab; the result itself is the server's.
	const stage = useFunnelStore((s) => s.stage);
	const { pool } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});
	const places = useMemo(
		() =>
			pool.communities.map((card) => ({
				id: card.id,
				city: card.city,
				features: communityFeatures(card),
				...(card.priceRange ? { priceRange: card.priceRange } : {}),
			})),
		[pool.communities],
	);

	/** What a list being changed holds, ticked when found. */
	const held = useRef<ReadonlySet<string> | null>(null);
	// Changing a list: its words, conditions and what it holds.
	useEffect(() => {
		if (!editing) return;
		void getPick(editing).then((r) => {
			if (!r.ok) {
				Alert.alert("Couldn’t open this list", "Please try again.");
				router.back();
				return;
			}
			const p = r.data.pick;
			setClientName(p.clientName);
			setFilters({ ...NO_FILTERS, ...p.filters });
			setKind(p.kind);
			setTitle(p.title);
			setNote(p.note ?? "");
			setWatchNew(p.watchNew);
			held.current = new Set(p.places.map((x) => x.id));
			setLoaded(true);
		});
	}, [editing]);
	// Ask the server each time the conditions change; the last answer wins.
	const asked = useRef(0);
	useEffect(() => {
		if (!loaded) return;
		const n = ++asked.current;
		setFinding(true);
		const timer = setTimeout(() => {
			void previewPicks(filters, kind).then((r) => {
				if (n !== asked.current) return;
				setFinding(false);
				if (!r.ok) return;
				setFound(r.data.places);
				setTitleHint(r.data.title);
				const keep = held.current;
				setLeft(
					keep
						? new Set(
								r.data.places.filter((p) => !keep.has(p.id)).map((p) => p.id),
							)
						: new Set(),
				);
			});
		}, 250);
		return () => clearTimeout(timer);
	}, [filters, kind, loaded]);

	const chosen = (found ?? []).filter((p) => !left.has(p.id));
	const homes = chosen.reduce((n, p) => n + p.homes, 0);
	const more = moreCount(filters);
	const toggle = (id: string) =>
		setLeft((s) => {
			const next = new Set(s);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	const next = () => {
		if (!clientName.trim()) {
			Alert.alert("Who is it for?", "Add your client’s name.");
			return;
		}
		setStep("share");
	};

	const send = async () => {
		setBusy(true);
		const ids = chosen.map((p) => p.id);
		const r = editing
			? await updatePick(editing, {
					clientName: clientName.trim(),
					title: title.trim() || titleHint,
					note: note.trim() || null,
					communityIds: ids,
					watchNew,
				})
			: await createPick({
					clientName: clientName.trim(),
					...(title.trim() ? { title: title.trim() } : {}),
					...(note.trim() ? { note: note.trim() } : {}),
					filters,
					kind,
					communityIds: ids,
					watchNew,
				});
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Couldn’t save the list", "Please try again.");
			return;
		}
		void loadPicks();
		const pick = r.data.pick;
		if (editing) {
			router.back();
			return;
		}
		// The link first; the list's page is what is left behind the sheet.
		router.replace({ pathname: "/agent/picks/[id]", params: { id: pick.id } });
		void Share.share({
			message: sendText(
				note.trim() || `${pick.title} — community video tours`,
				pick.url,
			),
		});
	};

	const slot = (name: FinderSheetName, words: string, set: boolean) => (
		<Pressable
			key={name}
			style={[styles.slot, set && styles.slotOn]}
			onPress={() => setSheet(name)}
			disabled={editing !== null}
			accessibilityRole="button"
			accessibilityLabel={`${words}. Change`}
		>
			<Text style={[styles.slotTxt, set && styles.slotTxtOn]} numberOfLines={1}>
				{words}
			</Text>
			{editing ? null : (
				<Text style={[styles.caret, set && styles.slotTxtOn]}>▾</Text>
			)}
		</Pressable>
	);

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<View style={[styles.top, { paddingTop: insets.top + 4 }]}>
				<Pressable
					onPress={() => (step === "share" ? setStep("find") : router.back())}
					hitSlop={10}
					accessibilityRole="button"
				>
					<Text style={styles.topSide}>
						{step === "share" ? "‹ Back" : "Cancel"}
					</Text>
				</Pressable>
				<Text style={styles.topTitle}>
					{step === "share"
						? "Note & share"
						: editing
							? "Edit picks"
							: "New picks"}
				</Text>
				<Text style={[styles.topSide, styles.hidden]}>Cancel</Text>
			</View>

			{step === "find" ? (
				<>
					<ScrollView
						contentContainerStyle={styles.body}
						keyboardShouldPersistTaps="handled"
					>
						<View style={styles.field}>
							<Text style={styles.fieldLabel}>For</Text>
							<TextInput
								style={styles.fieldInput}
								value={clientName}
								onChangeText={setClientName}
								placeholder="Your client’s name"
								placeholderTextColor={colors.ink3}
								autoCorrect={false}
								maxLength={80}
							/>
						</View>

						<View style={styles.slots}>
							{slot(
								"where",
								whereWords(filters.where),
								filters.where.length > 0,
							)}
							{slot(
								"price",
								priceWords(filters.price),
								filters.price.length > 0,
							)}
							{slot(
								"kinds",
								kindsWords(filters.kinds),
								filters.kinds.length > 0,
							)}
							{slot("more", more > 0 ? `More · ${more}` : "More", more > 0)}
						</View>

						<View style={styles.countRow}>
							<Text style={styles.count}>
								{found === null
									? "Finding communities…"
									: found.length === 0
										? "No communities with a tour match yet"
										: `${chosen.length} ${chosen.length === 1 ? "community" : "communities"}`}
								{found && found.length > 0 ? (
									<Text style={styles.countSub}>
										{" "}
										· {homes} {homes === 1 ? "home" : "homes"} in budget
									</Text>
								) : null}
							</Text>
							{finding ? (
								<ActivityIndicator size="small" color={colors.ink3} />
							) : null}
						</View>

						{(found ?? []).map((p) => {
							const on = !left.has(p.id);
							return (
								<Pressable
									key={p.id}
									style={styles.place}
									onPress={() => toggle(p.id)}
									accessibilityRole="checkbox"
									accessibilityState={{ checked: on }}
								>
									<View style={[styles.tick, !on && styles.tickOff]}>
										{on ? <Text style={styles.tickTxt}>✓</Text> : null}
									</View>
									<Image source={{ uri: p.cover }} style={styles.thumb} />
									<View style={styles.placeText}>
										<Text style={styles.placeName} numberOfLines={1}>
											{p.name}
										</Text>
										<Text style={styles.placeSub} numberOfLines={1}>
											{[p.place.split(",")[0], p.price, ...p.facts]
												.filter(Boolean)
												.join(" · ")}
										</Text>
										<Text style={styles.placeSub}>
											{p.homes > 0
												? `${p.homes} for sale in budget`
												: "None for sale in budget now"}
										</Text>
									</View>
								</Pressable>
							);
						})}
					</ScrollView>
					<View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
						<Pressable
							style={[styles.cta, chosen.length === 0 && styles.ctaOff]}
							onPress={next}
							disabled={chosen.length === 0}
							accessibilityRole="button"
						>
							<Text style={styles.ctaTxt}>
								Next · {chosen.length}{" "}
								{chosen.length === 1 ? "community" : "communities"}
							</Text>
						</Pressable>
					</View>
				</>
			) : (
				<>
					<ScrollView
						contentContainerStyle={styles.body}
						keyboardShouldPersistTaps="handled"
					>
						<View style={styles.field}>
							<Text style={styles.fieldLabel}>Title</Text>
							<TextInput
								style={styles.fieldInput}
								value={title}
								onChangeText={setTitle}
								placeholder={titleHint}
								placeholderTextColor={colors.ink2}
								maxLength={120}
							/>
						</View>
						<View style={styles.field}>
							<Text style={styles.fieldLabel}>A note from you</Text>
							<TextInput
								style={[styles.fieldInput, styles.note]}
								value={note}
								onChangeText={setNote}
								placeholder={`Hi ${clientName.trim().split(/\s+/)[0] ?? ""}! A few communities that fit what we talked about.`}
								placeholderTextColor={colors.ink3}
								multiline
								maxLength={1000}
							/>
						</View>
						<View style={styles.switchRow}>
							<View style={styles.switchText}>
								<Text style={styles.switchTitle}>{PICKS.watch}</Text>
								<Text style={styles.switchLine}>{PICKS.watchLine}</Text>
							</View>
							<Switch
								value={watchNew}
								onValueChange={setWatchNew}
								trackColor={{ true: colors.accent, false: colors.border }}
							/>
						</View>
					</ScrollView>
					<View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
						<Pressable
							style={[styles.cta, busy && styles.ctaOff]}
							onPress={send}
							disabled={busy}
							accessibilityRole="button"
						>
							{busy ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={styles.ctaTxt}>
									{editing ? "Save" : "Share link"}
								</Text>
							)}
						</Pressable>
					</View>
				</>
			)}

			<FinderSheet
				sheet={sheet}
				places={places}
				filters={filters}
				kind={kind}
				onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
				onClose={() => setSheet(null)}
			/>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	topSide: { ...textStyles.headline, color: colors.accent, minWidth: 64 },
	topTitle: { ...textStyles.headline, color: colors.ink },
	hidden: { opacity: 0 },
	body: { paddingHorizontal: 20, paddingBottom: 24 },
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
	note: { minHeight: 96, textAlignVertical: "top" },
	slots: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
	slot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		height: 36,
		paddingHorizontal: 13,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: colors.border,
		maxWidth: "100%",
	},
	slotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	slotTxt: { ...textStyles.footnote, fontWeight: "500", color: colors.ink },
	slotTxtOn: { color: colors.surface, fontWeight: "600" },
	caret: { fontSize: 11, color: colors.ink2 },
	countRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 16,
		marginBottom: 2,
	},
	count: { ...textStyles.headline, color: colors.ink },
	countSub: { ...textStyles.body, color: colors.ink2, fontWeight: "400" },
	place: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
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
	thumb: {
		width: 52,
		height: 52,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	placeText: { flex: 1, minWidth: 0 },
	placeName: { ...textStyles.headline, color: colors.ink },
	placeSub: { ...textStyles.footnote, color: colors.ink2 },
	switchRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		marginTop: 6,
	},
	switchText: { flex: 1 },
	switchTitle: { ...textStyles.headline, color: colors.ink },
	switchLine: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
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
});
