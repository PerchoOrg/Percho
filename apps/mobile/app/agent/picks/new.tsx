/**
 * Send picks to a client (phase888; four steps since phase894; drawn again in
 * phase900 — owner: 「重新设计四个步骤create picks 重点主要是ui上和用的话 功能
 * 还是可以的」, then 「a 可以」 off the v4 design). The steps are drawn in
 * `components/agent/picks/steps.tsx`; this screen holds the answers.
 *
 *   1. Clients — one or more, from those sent to before or added by name.
 *   2. Communities — found by city, price, home and more, or My saved picks
 *      (then adjusted); at most ten, the chosen ones in a tray at the foot.
 *   3. Name — kept to send again — and a line per community on why.
 *   4. Message — a letter per client, title and note drafted in the agent's
 *      voice (`@percho/shared/picks`); Preview opens the page the client will
 *      see; Send shares that client's link, then the next client's.
 *   Then "Sent to n clients".
 *
 * The lists are made the first time the agent previews or sends — one per
 * client, so what each one likes is theirs — and from then on steps 1–3 are
 * done: a changed title or note is saved onto that client's list before it
 * goes. Changing a list sent before is `edit.tsx`.
 */
import {
	type FinderFilters,
	type FinderKind,
	NO_FILTERS,
} from "@percho/shared/finder";
import {
	PICKS_MAX,
	greetingName,
	letterNote,
	letterTitle,
} from "@percho/shared/picks";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	Alert,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Text,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Foot, StepBar, ui } from "../../../components/agent/picks/flow-ui";
import {
	type KnownClient,
	type Letter,
	StepClients,
	StepCommunities,
	StepMessage,
	StepName,
	StepSent,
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
import { sendText } from "../../../lib/agent/picks";
import { communityFeatures } from "../../../lib/feed/place-score";
import { openLink } from "../../../lib/open-link";
import { useAgentStore } from "../../../state/agent";
import { useFunnelStore } from "../../../state/funnel";
import { colors } from "../../../theme/tokens";

/** 5 is the "Sent" screen. */
type Step = 1 | 2 | 3 | 4 | 5;

export default function SendPicksScreen() {
	const insets = useSafeAreaInsets();
	const agent = useAgentStore((s) => s.agent);
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);

	const [step, setStep] = useState<Step>(1);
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
	const [clients, setClients] = useState<string[]>([]);
	// ── 2 ──
	const [saved, setSaved] = useState<SavedPicks[] | null>(null);
	const [mode, setMode] = useState<"find" | "saved">("find");
	const [savedId, setSavedId] = useState<string | null>(null);
	const [filters, setFilters] = useState<FinderFilters>(NO_FILTERS);
	const [kind, setKind] = useState<FinderKind>("all");
	const [sheet, setSheet] = useState<FinderSheetName | null>(null);
	const [found, setFound] = useState<PickTile[] | null>(null);
	const [finding, setFinding] = useState(false);
	const [ticked, setTicked] = useState<string[]>([]);
	/** Every tile seen, so the tray and step 3 can draw what was ticked under other conditions. */
	const tiles = useRef(new Map<string, PickTile>());
	const [titleHint, setTitleHint] = useState("");
	// ── 3 ──
	const [name, setName] = useState("");
	const [reasons, setReasons] = useState<Record<string, string>>({});
	// ── 4 ──
	const [letters, setLetters] = useState<Record<string, Letter>>({});
	const [active, setActive] = useState(0);
	const [watchNew, setWatchNew] = useState(true);
	const [created, setCreated] = useState<PickDetail[] | null>(null);
	const [sent, setSent] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		void listSavedPicks().then((r) => setSaved(r.ok ? r.data.saved : []));
	}, []);

	// The options greyed in the sheets and the cities offered are read off the
	// phone's own pool, as on Search; the result itself is the server's.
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
	const cities = useMemo(() => {
		const counts = new Map<string, number>();
		for (const p of places) counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
		return [...counts]
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([c]) => c);
	}, [places]);

	// Ask the server whenever the conditions change; the last answer wins.
	const asked = useRef(0);
	useEffect(() => {
		if (step !== 2 || mode !== "find") return;
		const n = ++asked.current;
		setFinding(true);
		const timer = setTimeout(() => {
			void previewPicks(filters, kind).then((r) => {
				if (n !== asked.current) return;
				setFinding(false);
				if (!r.ok) return;
				for (const t of r.data.places) tiles.current.set(t.id, t);
				setFound(r.data.places);
				setTitleHint(r.data.title);
			});
		}, 250);
		return () => clearTimeout(timer);
	}, [filters, kind, step, mode]);

	const chosenTiles = ticked.flatMap((id) => tiles.current.get(id) ?? []);

	const toggleClient = (c: string) =>
		setClients((list) =>
			list.includes(c) ? list.filter((x) => x !== c) : [...list, c],
		);
	const toggleTick = (id: string) =>
		setTicked((list) =>
			list.includes(id)
				? list.filter((x) => x !== id)
				: list.length >= PICKS_MAX
					? list
					: [...list, id],
		);
	const fromSaved = (p: SavedPicks) => {
		setSavedId(p.id);
		setFilters({ ...NO_FILTERS, ...p.filters });
		setKind(p.kind);
		setTicked(p.communityIds.slice(0, PICKS_MAX));
		setReasons(p.reasons);
		setName(p.name);
		setMode("find");
	};

	const toStep = (next: Step) => {
		if (next === 3 && !name.trim()) setName(titleHint);
		if (next === 4) {
			setLetters((before) => {
				const out = { ...before };
				for (const c of clients) {
					out[c] ??= {
						title: letterTitle(c, ticked.length),
						note: letterNote(c, agent?.name ?? ""),
					};
				}
				return out;
			});
			setActive(0);
		}
		setStep(next);
	};

	const back = () => {
		if (created || step === 1 || step === 5) {
			router.back();
			return;
		}
		setStep((step - 1) as Step);
	};

	/** The lists, made the first time one is previewed or sent. */
	const ensureCreated = async (): Promise<PickDetail[] | null> => {
		if (created) return created;
		const r = await sendPicks({
			saved: {
				...(savedId ? { id: savedId } : {}),
				name: name.trim() || titleHint || "My picks",
				filters,
				kind,
				communityIds: ticked,
				reasons,
			},
			clients: clients.map((c) => ({
				name: c,
				title: letters[c]?.title.trim() || letterTitle(c, ticked.length),
				note: letters[c]?.note ?? "",
			})),
			watchNew,
		});
		if (!r.ok) {
			Alert.alert("Couldn’t save your picks", "Please try again.");
			return null;
		}
		setCreated(r.data.picks);
		void loadPicks();
		return r.data.picks;
	};

	/** That client's list, with the title and note as they now read. */
	const readyFor = async (i: number): Promise<PickDetail | null> => {
		const lists = await ensureCreated();
		const pick = lists?.[i];
		const client = clients[i];
		if (!pick || !client) return null;
		const letter = letters[client];
		const changed =
			letter &&
			(letter.title.trim() !== pick.title ||
				(letter.note || null) !== pick.note ||
				watchNew !== pick.watchNew);
		if (!letter || !changed) return pick;
		const r = await updatePick(pick.id, {
			title: letter.title.trim() || pick.title,
			note: letter.note || null,
			watchNew,
		});
		if (!r.ok) return pick;
		setCreated(
			(list) => list?.map((p, k) => (k === i ? r.data.pick : p)) ?? null,
		);
		return r.data.pick;
	};

	const preview = async () => {
		setBusy(true);
		const pick = await readyFor(active);
		setBusy(false);
		if (pick) void openLink(pick.url);
	};

	const send = async () => {
		const client = clients[active];
		if (!client) return;
		setBusy(true);
		const pick = await readyFor(active);
		setBusy(false);
		if (!pick) return;
		const shared = await Share.share({
			message: sendText(pick.title, pick.url),
		}).catch(() => null);
		if (!shared || shared.action === Share.dismissedAction) return;
		const done = [...sent, client];
		setSent(done);
		const next = clients.findIndex((c) => !done.includes(c));
		if (next >= 0) {
			setActive(next);
			return;
		}
		void loadPicks();
		setStep(5);
	};

	const activeClient = clients[active] ?? "";
	const who = activeClient ? greetingName(activeClient) : "";
	const nextClient = clients.find((c, i) => i !== active && !sent.includes(c));

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<StepBar
				step={step === 5 ? 0 : step}
				back={
					step === 5 ? "" : created ? "Done" : step === 1 ? "Cancel" : "‹ Back"
				}
				onBack={back}
				top={insets.top}
			/>
			<ScrollView
				contentContainerStyle={ui.body}
				keyboardShouldPersistTaps="handled"
			>
				{step === 1 ? (
					<StepClients known={known} chosen={clients} onToggle={toggleClient} />
				) : step === 2 ? (
					<StepCommunities
						mode={mode}
						onMode={setMode}
						saved={saved}
						onSaved={fromSaved}
						cities={cities}
						filters={filters}
						onFilters={(patch) => setFilters((f) => ({ ...f, ...patch }))}
						onSheet={setSheet}
						found={found}
						finding={finding}
						ticked={ticked}
						onToggle={toggleTick}
					/>
				) : step === 3 ? (
					<StepName
						name={name}
						onName={setName}
						chosen={chosenTiles}
						reasons={reasons}
						onReason={(id, text) => setReasons((r) => ({ ...r, [id]: text }))}
					/>
				) : step === 4 ? (
					<StepMessage
						agent={agent}
						clients={clients}
						active={active}
						onActive={setActive}
						letters={letters}
						onLetter={(c, patch) =>
							setLetters((l) => ({
								...l,
								[c]: { title: "", note: "", ...l[c], ...patch },
							}))
						}
						sent={sent}
						watchNew={watchNew}
						onWatchNew={setWatchNew}
						greeting={greetingName}
					/>
				) : (
					<StepSent clients={clients} name={name.trim() || titleHint} />
				)}
			</ScrollView>

			{step === 1 ? (
				<Foot
					label={
						clients.length === 0
							? "Next"
							: `Next · ${clients.length} ${clients.length === 1 ? "client" : "clients"}`
					}
					onPress={() => toStep(2)}
					disabled={clients.length === 0}
					bottom={insets.bottom}
				/>
			) : step === 2 ? (
				<Foot
					label="Next"
					onPress={() => toStep(3)}
					disabled={ticked.length === 0}
					bottom={insets.bottom}
					tray={<Tray chosen={chosenTiles} />}
				/>
			) : step === 3 ? (
				<Foot
					label="Next"
					onPress={() => toStep(4)}
					disabled={!name.trim()}
					bottom={insets.bottom}
				/>
			) : step === 4 ? (
				<Foot
					label={
						sent.includes(activeClient)
							? `Send to ${who} again`
							: `Send to ${who}`
					}
					onPress={send}
					busy={busy}
					bottom={insets.bottom}
					{...(nextClient ? { hint: `Then ${greetingName(nextClient)}` } : {})}
					extra={
						<Pressable
							style={ui.ghost}
							onPress={preview}
							disabled={busy}
							accessibilityRole="button"
						>
							<Text style={ui.ghostTxt}>Preview as {who}</Text>
						</Pressable>
					}
				/>
			) : (
				<Foot
					label="Done"
					onPress={() => router.back()}
					bottom={insets.bottom}
				/>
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
});
