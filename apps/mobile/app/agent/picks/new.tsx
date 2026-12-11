/**
 * Send picks to a client (phase888; four steps since phase894; drawn again in
 * phase900 and phase902). The steps are drawn in
 * `components/agent/picks/steps.tsx`; the answers live in a draft that saves
 * itself (`state/picks-draft.ts`; owner: 「允许这四步骤可以返回到之前的页面 并且
 * 自动存draft」), so Back, the progress line's names, leaving and returning,
 * and a visit to saved picks all find the flow where it was.
 *
 *   1. Clients — one or more, from those sent to before or added by name.
 *   2. Communities — Find new (City and Community dropdowns with search,
 *      Price / Home / More) or Saved picks; at most ten, in a tray at the foot.
 *   3. Name — drawn from the clients and places until the agent types one —
 *      and a line per community, behind "Add a line".
 *   4. Message — a letter per client, drafted in the agent's voice. At its
 *      foot (phase911; owner: 「最后一页 不要in app preview, instead have a
 *      button to generate community picks, preview as client, and send (don't
 *      use email for now, an extra step) 并且应该有一个button可以完成这个流程」):
 *      Create picks makes that client's list; then Preview as client opens
 *      the real page (`?preview=1`, which records nothing), Send link opens
 *      the share sheet, and Done ends the flow.
 *
 * A client's list is made by Create picks, from the draft as it stands; the
 * first one also saves the picks. Preview and Send bring it up to date with
 * the letter first, so a change after Create is in what the client opens.
 */
import {
	type FinderFilters,
	NO_FILTERS,
	whereWords,
} from "@percho/shared/finder";
import {
	PICKS_MAX,
	greetingName,
	letterNote,
	letterTitle,
	picksName,
} from "@percho/shared/picks";
import { Stack, router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	KeyboardAvoidingView,
	PanResponder,
	Platform,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PickerSheet } from "../../../components/agent/picks/PickerSheet";
import { Foot, StepBar, ui } from "../../../components/agent/picks/flow-ui";
import {
	type KnownClient,
	StepClients,
	StepCommunities,
	StepMessage,
	StepName,
	Tray,
} from "../../../components/agent/picks/steps";
import {
	FinderSheet,
	type FinderSheetName,
} from "../../../components/search/FinderSheet";
import { useFeedPool } from "../../../hooks/use-feed-pool";
import {
	type PickDetail,
	type PickTile,
	type SavedPicks,
	listSavedPicks,
	previewPicks,
	sendPicks,
	updatePick,
} from "../../../lib/agent/api";
import { glanceLine, sendText } from "../../../lib/agent/picks";
import { communityFeatures } from "../../../lib/feed/place-score";
import { openLink } from "../../../lib/open-link";
import { useAgentStore } from "../../../state/agent";
import { useAuthStore } from "../../../state/auth";
import { useFunnelStore } from "../../../state/funnel";
import {
	type DraftStep,
	type PicksDraft,
	fromSaved,
	usePicksDraft,
} from "../../../state/picks-draft";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function SendPicksScreen() {
	const insets = useSafeAreaInsets();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agent = useAgentStore((s) => s.agent);
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const draft = usePicksDraft((s) => s.draft);
	const patchDraft = usePicksDraft((s) => s.patch);
	const resetDraft = usePicksDraft((s) => s.reset);
	const set = (p: Partial<PicksDraft>) => patchDraft(userId, p);
	/** The draft as it stands now, for the async steps of a send. */
	const now = () => usePicksDraft.getState().draft;

	// Another account's draft is not continued. One saved by an older build on
	// its preview (5) goes back to the message; one it had finished (6) is done.
	useEffect(() => {
		const d = usePicksDraft.getState().draft;
		const step: number = d.step;
		if (d.userId !== userId || step >= 6) resetDraft(userId);
		else if (step === 5) patchDraft(userId, { step: 4 });
	}, [userId, resetDraft, patchDraft]);
	const d = draft;

	const [active, setActive] = useState(0);
	const [busy, setBusy] = useState(false);
	const [sheet, setSheet] = useState<FinderSheetName | null>(null);
	const [picker, setPicker] = useState<"city" | null>(null);
	const [found, setFound] = useState<PickTile[] | null>(null);
	const [finding, setFinding] = useState(false);
	const [saved, setSaved] = useState<SavedPicks[] | null>(null);
	/** Every filmed community, for the Community dropdown, the cities and saved picks' covers. */
	const [catalogue, setCatalogue] = useState<PickTile[] | null>(null);

	useEffect(() => {
		void listSavedPicks().then((r) => setSaved(r.ok ? r.data.saved : []));
		void previewPicks(NO_FILTERS, "all").then((r) =>
			setCatalogue(r.ok ? r.data.places : []),
		);
	}, []);

	// ── 1 ──
	const known = useMemo((): KnownClient[] => {
		const last = new Map<string, string>();
		for (const p of picks) {
			const before = last.get(p.clientName);
			if (!before || before < p.createdAt) last.set(p.clientName, p.createdAt);
		}
		return [...last]
			.map(([name, at]) => ({ name, last: at }))
			.sort((a, b) => (a.last < b.last ? 1 : -1));
	}, [picks]);

	// ── 2 ──
	// The options greyed in the filter sheets, and each city's figures, are read
	// off the phone's own pool, as on Search; the results are the server's.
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
	const cityItems = useMemo(() => {
		const counts = new Map<string, number>();
		for (const t of catalogue ?? []) {
			const city = t.place.split(",")[0] ?? t.place;
			counts.set(city, (counts.get(city) ?? 0) + 1);
		}
		return [...counts]
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([city, n]) => {
				const unit = pool.geoUnits.find((u) => u.name === city);
				const figures = glanceLine(unit?.glance);
				const count = `${n} ${n === 1 ? "community" : "communities"}`;
				return {
					key: city,
					label: city,
					line: figures ? `${count} · ${figures}` : count,
				};
			});
	}, [catalogue, pool.geoUnits]);

	// Ask the server whenever the conditions change; the last answer wins.
	const asked = useRef(0);
	useEffect(() => {
		if (d.step !== 2 || d.mode !== "find") return;
		const n = ++asked.current;
		setFinding(true);
		const timer = setTimeout(() => {
			void previewPicks(d.filters, d.kind).then((r) => {
				if (n !== asked.current) return;
				setFinding(false);
				if (!r.ok) return;
				setFound(r.data.places);
				patchDraft(userId, { titleHint: r.data.title });
			});
		}, 250);
		return () => clearTimeout(timer);
	}, [d.filters, d.kind, d.step, d.mode, patchDraft, userId]);

	const tileOf = (id: string) =>
		d.tiles[id] ??
		found?.find((t) => t.id === id) ??
		catalogue?.find((t) => t.id === id);
	const chosenTiles = d.ticked.flatMap((id) => tileOf(id) ?? []);

	const toggleTick = (id: string) => {
		const cur = now();
		if (cur.ticked.includes(id)) {
			set({ ticked: cur.ticked.filter((x) => x !== id) });
			return;
		}
		if (cur.ticked.length >= PICKS_MAX) return;
		const tile = tileOf(id);
		set({
			ticked: [...cur.ticked, id],
			...(tile ? { tiles: { ...cur.tiles, [id]: tile } } : {}),
		});
	};
	const setFilters = (patch: Partial<FinderFilters>) =>
		set({ filters: { ...now().filters, ...patch } });

	// ── 3 ──
	const name = d.nameEdited ? d.name : picksName(d.clients, d.filters);

	// ── moving ──
	const go = (step: DraftStep) => {
		if (step === 4) {
			const letters = { ...now().letters };
			for (const c of now().clients) {
				letters[c] ??= {
					title: letterTitle(c, now().ticked.length),
					note: letterNote(c, agent?.name ?? ""),
				};
			}
			set({ letters, step });
			setActive((i) => Math.min(i, Math.max(0, d.clients.length - 1)));
			return;
		}
		set({ step });
	};
	const back = () => {
		if (d.step === 1) router.back();
		else go((d.step - 1) as DraftStep);
	};

	// ── sending ──
	/** That client's list, made at their first send or brought up to date. */
	const listFor = async (client: string): Promise<PickDetail | null> => {
		const cur = now();
		const letter = cur.letters[client] ?? {
			title: letterTitle(client, cur.ticked.length),
			note: letterNote(client, agent?.name ?? ""),
		};
		const title = letter.title.trim() || letterTitle(client, cur.ticked.length);
		const existing = cur.lists[client];
		if (existing) {
			const r = await updatePick(existing, {
				title,
				note: letter.note || null,
				watchNew: cur.watchNew,
				communityIds: cur.ticked,
				reasons: cur.reasons,
			});
			return r.ok ? r.data.pick : null;
		}
		const r = await sendPicks({
			saved: {
				...(cur.savedId ? { id: cur.savedId } : {}),
				name:
					(cur.nameEdited ? cur.name : picksName(cur.clients, cur.filters)) ||
					"Community picks",
				filters: cur.filters,
				kind: cur.kind,
				communityIds: cur.ticked,
				reasons: cur.reasons,
			},
			clients: [{ name: client, title, note: letter.note }],
			watchNew: cur.watchNew,
		});
		const pick = r.ok ? r.data.picks[0] : undefined;
		if (!r.ok || !pick) return null;
		set({
			savedId: r.data.saved.id,
			lists: { ...now().lists, [client]: pick.id },
		});
		return pick;
	};

	/** The active client's list, made or brought up to date — or an alert. */
	const listNow = async (): Promise<PickDetail | null> => {
		const client = d.clients[active];
		if (!client) return null;
		setBusy(true);
		const pick = await listFor(client);
		setBusy(false);
		if (!pick) {
			Alert.alert("Couldn’t save your picks", "Please try again.");
			return null;
		}
		void loadPicks();
		return pick;
	};

	const create = () => void listNow();

	/** The real page, as the client will open it; `?preview=1` records nothing. */
	const preview = async () => {
		const pick = await listNow();
		if (pick) void openLink(`${pick.url}?preview=1`);
	};

	/** The link through the share sheet; then on to the next client not yet sent. */
	const share = async () => {
		const client = d.clients[active];
		const pick = await listNow();
		if (!client || !pick) return;
		const shared = await Share.share({
			message: sendText(pick.title, pick.url),
		}).catch(() => null);
		if (!shared || shared.action === Share.dismissedAction) return;
		const sent = [...new Set([...now().sent, client])];
		set({ sent });
		const next = now().clients.findIndex((c) => !sent.includes(c));
		if (next >= 0) setActive(next);
	};

	/**
	 * A swipe in from the left edge goes back a step, as a pushed page would
	 * (owner: 「在这create 4步里 想返回上一层可以右滑」); the stack's own swipe is
	 * off here, so it does not close the whole flow from step 3.
	 */
	const backRef = useRef(back);
	backRef.current = back;
	const swipe = useRef(
		PanResponder.create({
			onMoveShouldSetPanResponderCapture: (e, g) =>
				e.nativeEvent.pageX - g.dx < 32 &&
				g.dx > 12 &&
				Math.abs(g.dy) < Math.abs(g.dx),
			onPanResponderRelease: (_, g) => {
				if (g.dx > 60) backRef.current();
			},
		}),
	).current;

	const finish = () => {
		resetDraft(userId);
		router.back();
	};

	const activeClient = d.clients[active] ?? d.clients[0] ?? "";
	const who = activeClient ? greetingName(activeClient) : "";
	const made = Boolean(d.lists[activeClient]);
	const anyMade = Object.keys(d.lists).length > 0;

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
			{...swipe.panHandlers}
		>
			<Stack.Screen options={{ gestureEnabled: false }} />
			<StepBar
				step={d.step}
				reached={Math.min(4, d.reached)}
				back={d.step === 1 ? "Close" : "‹ Back"}
				onBack={back}
				onJump={(n) => go(n as DraftStep)}
				top={insets.top}
			/>
			<ScrollView
				contentContainerStyle={ui.body}
				keyboardShouldPersistTaps="handled"
			>
				{d.step === 1 ? (
					<StepClients
						known={known}
						chosen={d.clients}
						onToggle={(c) => {
							const list = now().clients;
							set({
								clients: list.includes(c)
									? list.filter((x) => x !== c)
									: [...list, c],
							});
						}}
					/>
				) : d.step === 2 ? (
					<StepCommunities
						mode={d.mode}
						onMode={(mode) => set({ mode })}
						saved={saved}
						coverOf={(id) => catalogue?.find((t) => t.id === id)?.cover}
						onOpenSaved={(id) =>
							router.push({
								pathname: "/agent/picks/saved/[id]",
								params: { id, from: "draft" },
							})
						}
						onUseSaved={(p) => {
							const tiles = Object.fromEntries(
								p.communityIds.flatMap((id) => {
									const tile = tileOf(id);
									return tile ? [[id, tile] as const] : [];
								}),
							);
							set(fromSaved(p, tiles));
						}}
						cityWords={
							d.filters.where.length > 0 ? whereWords(d.filters.where) : "City"
						}
						onCities={() => setPicker("city")}
						filters={d.filters}
						onSheet={setSheet}
						found={found}
						finding={finding}
						ticked={d.ticked}
						onToggle={toggleTick}
					/>
				) : d.step === 3 ? (
					<StepName
						name={name}
						onName={(n) => set({ name: n, nameEdited: true })}
						chosen={chosenTiles}
						reasons={d.reasons}
						onReason={(id, text) =>
							set({ reasons: { ...now().reasons, [id]: text } })
						}
					/>
				) : d.step === 4 ? (
					<StepMessage
						agent={agent}
						clients={d.clients}
						active={active}
						onActive={setActive}
						letters={d.letters}
						onLetter={(c, patch) =>
							set({
								letters: {
									...now().letters,
									[c]: { title: "", note: "", ...now().letters[c], ...patch },
								},
							})
						}
						sent={d.sent}
						watchNew={d.watchNew}
						onWatchNew={(watchNew) => set({ watchNew })}
						greeting={greetingName}
					/>
				) : null}
			</ScrollView>

			{d.step === 1 ? (
				<Foot
					label="Continue"
					onPress={() => go(2)}
					disabled={d.clients.length === 0}
					bottom={insets.bottom}
				/>
			) : d.step === 2 ? (
				<Foot
					label="Continue"
					onPress={() => go(3)}
					disabled={d.ticked.length === 0}
					bottom={insets.bottom}
					tray={<Tray chosen={chosenTiles} />}
				/>
			) : d.step === 3 ? (
				<Foot
					label="Continue"
					onPress={() => go(4)}
					disabled={!name.trim()}
					bottom={insets.bottom}
				/>
			) : made ? (
				<View style={[ui.foot, { paddingBottom: insets.bottom + 4 }]}>
					<View style={styles.pair}>
						<Pressable
							style={[ui.ghost, styles.half]}
							onPress={() => void preview()}
							disabled={busy}
							accessibilityRole="button"
						>
							<Text style={ui.ghostTxt} numberOfLines={1}>
								Preview as client
							</Text>
						</Pressable>
						<Pressable
							style={[ui.cta, styles.half, busy && ui.ctaOff]}
							onPress={() => void share()}
							disabled={busy}
							accessibilityRole="button"
						>
							{busy ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={ui.ctaTxt} numberOfLines={1}>
									{d.sent.includes(activeClient) ? "Send again" : "Send link"}
								</Text>
							)}
						</Pressable>
					</View>
					<DoneButton onPress={finish} />
				</View>
			) : (
				<View
					style={[
						ui.foot,
						{ paddingBottom: insets.bottom + (anyMade ? 4 : 12) },
					]}
				>
					<Pressable
						style={[ui.cta, busy && ui.ctaOff]}
						onPress={create}
						disabled={busy}
						accessibilityRole="button"
					>
						{busy ? (
							<ActivityIndicator color={colors.onCard} />
						) : (
							<Text style={ui.ctaTxt} numberOfLines={1}>
								{d.clients.length > 1
									? `Create picks for ${who}`
									: "Create picks"}
							</Text>
						)}
					</Pressable>
					{/* Another client's list is made: the flow can end here too. */}
					{anyMade ? <DoneButton onPress={finish} /> : null}
				</View>
			)}

			<FinderSheet
				sheet={sheet}
				places={places}
				filters={d.filters}
				kind={d.kind}
				onChange={setFilters}
				onClose={() => setSheet(null)}
			/>
			<PickerSheet
				visible={picker === "city"}
				title="City"
				placeholder="Search cities"
				items={cityItems}
				selected={d.filters.where}
				onToggle={(city) => {
					const where = now().filters.where;
					setFilters({
						where: where.includes(city)
							? where.filter((w) => w !== city)
							: [...where, city],
					});
				}}
				onClose={() => setPicker(null)}
			/>
		</KeyboardAvoidingView>
	);
}

/** Ends the flow, whatever is left unsent (owner: 「应该有一个button可以完成这个流程」). */
function DoneButton({ onPress }: { onPress: () => void }) {
	return (
		<Pressable
			style={styles.done}
			onPress={onPress}
			hitSlop={6}
			accessibilityRole="button"
		>
			<Text style={styles.doneTxt}>Done</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	done: { alignItems: "center", justifyContent: "center", height: 48 },
	doneTxt: { ...textStyles.headline, color: colors.accent },
	pair: { flexDirection: "row", gap: 10 },
	half: { flex: 1 },
});
