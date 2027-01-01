/**
 * Send picks to a client (phase888; four steps since phase894; drawn again in
 * phase900 and phase902). The steps are drawn in
 * `components/agent/picks/steps.tsx`; the answers live in a draft that saves
 * itself (`state/picks-draft.ts`; owner: 「允许这四步骤可以返回到之前的页面 并且
 * 自动存draft」), so Back, the progress line's names, leaving and returning,
 * and a visit to saved picks all find the flow where it was.
 *
 *   1. Clients — one or more, from the agent's own or added by name; several
 *      are typed with commas between (phase1636), or one link for anyone.
 *   2. Communities — found by name or city and by Search's filters, behind
 *      one button (phase1127), as photographs or on a map (phase1132), or
 *      Saved picks, by the small button beside the title (phase1187); at most
 *      ten, in a tray at the foot.
 *   3. Name — drawn from the clients and places until the agent types one —
 *      and a line per community, behind "Add a line".
 *   4. Message — a letter per client, drafted in the agent's voice and in the
 *      language chosen for that client, which their page is in (phase1135). At its
 *      foot (phase911; owner: 「最后一页 不要in app preview, instead have a
 *      button to generate community picks, preview as client, and send (don't
 *      use email for now, an extra step) 并且应该有一个button可以完成这个流程」):
 *      Create picks makes that client's list; then Preview as client opens
 *      the client's page in the app (phase1122; owner: 「Preview能只做站内预览吗
 *      所有分享出去的都是正式可以吗」 — the web page's `?preview=1` was a link
 *      anyone could pass on), with Share link at its foot, and Send link
 *      opens the share sheet. When the sheet closes the next client is up, and
 *      after the last the flow ends on the Agent tab (phase914; owner: 「不要
 *      那个done 很丑 send 结束后就自动返回到agent页面」). A client with a
 *      conversation in the app is sent the list there, with no share sheet,
 *      and the flow ends in that conversation (phase1137).
 *      The button says which of the two it will be (phase1177; owner: 「send的
 *      时候有点confuse到底是send 网页链接还是in app message」): "Share the link"
 *      for a client with no account, "Send in the app" for one with the app.
 *      Nothing else on the step says it: a green note for the one and two rows
 *      to choose by for the other stood here for an hour each, and he took
 *      both off on his phone (phase1179 「去掉这些绿框框 干扰」, phase1180 「都去
 *      掉」). A link for a client with the app is on the list's own page.
 *
 *      For several people (phase1636) the step says who gets theirs how
 *      (`StepSend`): one button for those in the app, one link for all the
 *      others, where each taps their own name; everybody sees what the rest
 *      said. A name opens that person's letter. Every list, and the link, is
 *      made in one go at the first thing sent or previewed. It ends on the page that
 *      shows who picked what, as a link for anyone does.
 *
 * Opened from a client's page (phase1172), it starts on step 2 with the client
 * set and goes on as any other: for a few hours step 2 could send from there
 * at once ("Send now"), which the owner took out on his phone (phase1176:
 * 「选择后 按照正常流程 不要send now」). It still ends on that client's page.
 *
 * A × at the bar's right leaves the flow from any step (phase1181; owner, on
 * the last step: 「这个页面应该有个x退出 并保存成草稿」): the draft is as it was
 * left, a card on Community Picks to go on from — and the app says so as it
 * leaves (phase1184: 「点击x之后 要说已经保存成草稿 可以之后再用」).
 *
 * A client's list is made by Create picks, from the draft as it stands; the
 * first one also saves the picks. Preview and Send bring it up to date with
 * the letter first, so a change after Create is in what the client opens.
 */
import {
	type FinderFilters,
	NO_FILTERS,
	nearPlaces,
} from "@percho/shared/finder";
import type { Lang } from "@percho/shared/lang";
import { PICKS_MAX, greetingName, picksName } from "@percho/shared/picks";
import { Stack, router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	KeyboardAvoidingView,
	PanResponder,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { KeptMap } from "../../../components/agent/picks/PicksMap";
import { StepSend, TO_APP } from "../../../components/agent/picks/StepSend";
import { Foot, StepBar, ui } from "../../../components/agent/picks/flow-ui";
import {
	CLIENTS_MAX,
	type KnownClient,
	StepClients,
	StepCommunities,
	StepMessage,
	StepName,
	StepSaved,
	Tray,
} from "../../../components/agent/picks/steps";
import { SearchSheet } from "../../../components/search/SearchSheet";
import { useKeyboardPage } from "../../../hooks/use-above-keyboard";
import { useFeedPool } from "../../../hooks/use-feed-pool";
import {
	type PickDetail,
	type PickTile,
	type SavedPicks,
	deletePick,
	listSavedPicks,
	placeCounts,
	previewPicks,
	sendPicks,
	splitPlaces,
	updatePick,
} from "../../../lib/agent/api";
import { clientAt, threadOf, threadOfRow } from "../../../lib/agent/clients";
import {
	draftLetter,
	langOfClient,
	relettered,
} from "../../../lib/agent/letter";
import { sendText } from "../../../lib/agent/picks";
import { sentTo } from "../../../lib/agent/sent-to";
import {
	LINK,
	clientsToGoOnWith,
	hasLink,
	listsToDrop,
	listsToLeave,
	peopleWords,
	typedClients,
} from "../../../lib/agent/several";
import { shareOut } from "../../../lib/agent/share-out";
import { useBackKey } from "../../../lib/back-key";
import { communityFeatures } from "../../../lib/feed/place-score";
import { askForPush } from "../../../lib/push/device";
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
	const clients = useAgentStore((s) => s.clients);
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

	/** The name being typed in step 1, and Continue tapped on one that may be known. */
	const [typed, setTyped] = useState("");
	const [unsureName, setUnsureName] = useState(false);
	/** Of several people, the one whose letter is open. */
	const [writing, setWriting] = useState<string | null>(null);
	/** What is being made or sent: a client, `LINK`, `TO_APP`. */
	const [busy, setBusy] = useState<string | null>(null);
	const [filtersOpen, setFiltersOpen] = useState(false);
	/** Step 2 as photographs or on a map, kept while the flow is open. */
	const [face, setFace] = useState<"list" | "map">("list");
	const keptMap = useRef<KeptMap | null>(null);
	const [found, setFound] = useState<PickTile[] | null>(null);
	const [finding, setFinding] = useState(false);
	const [saved, setSaved] = useState<SavedPicks[] | null>(null);
	/** Every filmed community, for saved picks' covers and what comes close to the filters. */
	const [catalogue, setCatalogue] = useState<PickTile[] | null>(null);
	/**
	 * The filmed cities the filters name, each a pick of its own film
	 * (phase916; owner: 「city 选1」, 「有可能只推动了几个城市」); and every one, for
	 * a city typed by name and saved picks' covers and tiles.
	 */
	const [foundCities, setFoundCities] = useState<PickTile[]>([]);
	const [allCities, setAllCities] = useState<PickTile[]>([]);

	useEffect(() => {
		void listSavedPicks().then((r) => setSaved(r.ok ? r.data.saved : []));
		void previewPicks(NO_FILTERS, "all").then((r) => {
			setCatalogue(r.ok ? r.data.places : []);
			setAllCities(r.ok ? (r.data.cities ?? []) : []);
		});
	}, []);

	// ── 1 ──
	// The agent's clients, the latest first; one of two of the same name.
	const known = useMemo((): KnownClient[] => {
		const at = (c: (typeof clients)[number]) => clientAt(c, picks) ?? "";
		const names = [...clients]
			.sort((a, b) => (at(a) < at(b) ? 1 : -1))
			.map((c) => c.name.trim())
			.filter(Boolean);
		return [...new Set(names)].map((name) => ({
			name,
			// One already chosen stands where their list will go.
			inApp: d.clients.includes(name)
				? (d.threads[name] ?? threadOf(clients, name)) !== null
				: threadOfRow(clients, name) !== null,
		}));
	}, [clients, picks, d.clients, d.threads]);
	const knownNames = known.map((k) => k.name);
	const choose = (names: string[]) =>
		set({ clients: names.slice(0, CLIENTS_MAX), anyone: false });
	/**
	 * A known client chosen by their row, in place of `instead`: theirs is the
	 * conversation that row is of. The same name typed is never somebody's who
	 * gave it to themselves (`threadOf`).
	 */
	const pick = (name: string, instead?: string) => {
		const chosen = now().clients;
		const thread = threadOfRow(clients, name);
		choose(
			instead === undefined
				? [...chosen, name]
				: chosen.map((c) => (c === instead ? name : c)),
		);
		if (thread) set({ threads: { ...now().threads, [name]: thread } });
	};
	const unpick = (name: string) => {
		const { [name]: _, ...threads } = now().threads;
		choose(now().clients.filter((c) => c !== name));
		set({ threads });
	};
	const type = (text: string) => {
		const cur = now().clients;
		const { clients: names, rest } = typedClients(text, cur, knownNames);
		setTyped(rest);
		setUnsureName(false);
		if (names.length > cur.length) choose(names);
	};
	const addTyped = () => {
		choose([...now().clients, typed.trim()]);
		setTyped("");
		setUnsureName(false);
	};
	/** On with the clients chosen and the one still in the box. */
	const clientsDone = () => {
		const names = clientsToGoOnWith(typed, now().clients, knownNames);
		if (!names) return setUnsureName(true);
		if (names.length > 0) choose(names);
		setTyped("");
		go(2);
	};

	// ── 2 ──
	// The options greyed in the filter sheet, and how many places it says are
	// left, are read off the phone's own pool, as on Search; the results are
	// the server's.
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
	/** A saved list is chosen from only where there is one (phase1127). */
	const mode = saved?.length === 0 ? "find" : d.mode;
	/** Nothing passes: what misses one thing, as Search offers it. */
	const near = useMemo(
		() =>
			found?.length === 0
				? nearPlaces(places, d.filters).flatMap(
						(p) => catalogue?.find((t) => t.id === p.id) ?? [],
					)
				: [],
		[found, places, d.filters, catalogue],
	);
	/** The rush-hour drive a tile says once a place of work is chosen. */
	const work = d.filters.commute?.to;
	const rushOf = (id: string) =>
		work && places.find((p) => p.id === id)?.features.rush?.[work];

	// Ask the server whenever the conditions change; the last answer wins.
	const asked = useRef(0);
	useEffect(() => {
		if (d.step !== 2 || mode !== "find") return;
		const n = ++asked.current;
		setFinding(true);
		const timer = setTimeout(() => {
			void previewPicks(d.filters, d.kind).then((r) => {
				if (n !== asked.current) return;
				setFinding(false);
				if (!r.ok) return;
				setFound(r.data.places);
				setFoundCities(r.data.cities ?? []);
				patchDraft(userId, { titleHint: r.data.title });
			});
		}, 250);
		return () => clearTimeout(timer);
	}, [d.filters, d.kind, d.step, mode, patchDraft, userId]);

	const tileOf = (id: string) =>
		d.tiles[id] ??
		found?.find((t) => t.id === id) ??
		catalogue?.find((t) => t.id === id) ??
		allCities.find((t) => t.id === id);
	/** The ticked places as the server keeps them, and how many of each for the title. */
	const placesNow = () => {
		const cur = now();
		return splitPlaces(cur.ticked, (id) => cur.tiles[id] ?? tileOf(id));
	};
	/** A link for several is in the language they all read, else English. */
	const linkLang = (): Lang => {
		const all = new Set(now().clients.map((c) => langFor(c)));
		const [one] = all;
		return all.size === 1 && one ? one : "en";
	};
	const langFor = (client: string): Lang =>
		now().langs[client] ??
		(client === LINK ? linkLang() : langOfClient(picks, client));
	/** The conversation a client's list goes to, when they have one. */
	const threadFor = (client: string) =>
		now().threads[client] ?? threadOf(clients, client);
	const draftFor = (client: string, lang = langFor(client)) => {
		const { communityIds, cityIds } = placesNow();
		return draftLetter(
			client === LINK ? null : client,
			agent?.name ?? "",
			{ communities: communityIds.length, cities: cityIds.length },
			lang,
		);
	};
	/** The letter follows, but for what the agent wrote in it. */
	const setLang = (client: string, lang: Lang) => {
		const cur = now();
		const letter = cur.letters[client] ?? draftFor(client);
		set({
			langs: { ...cur.langs, [client]: lang },
			letters: {
				...cur.letters,
				[client]: relettered(letter, langFor(client), lang, (l) =>
					draftFor(client, l),
				),
			},
		});
	};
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
	const name = d.nameEdited
		? d.name
		: picksName(d.clients, d.filters, placeCounts(d.ticked, tileOf));

	// ── moving ──
	/** More places than a list takes now: a list or a draft from when it took ten. */
	const over = chosenTiles.length > PICKS_MAX;
	const go = (to: DraftStep) => {
		const { clients: who, anyone } = now();
		// The only client was taken out and a later step tapped on the line: who
		// it is for is asked first (phase1645; it became a link for anyone).
		const step = who.length === 0 && !anyone ? 1 : over && to > 2 ? 2 : to;
		if (step === 4) {
			const letters = { ...now().letters };
			for (const c of now().anyone ? [LINK] : now().clients) {
				letters[c] ??= draftFor(c);
			}
			set({ letters, step });
			setWriting(null);
			return;
		}
		set({ step });
	};
	/** The ×: out of the flow, and told that nothing was lost. */
	const leaveAsDraft = () => {
		router.back();
		Alert.alert(
			"Saved as a draft",
			"You can go on with it any time from Community Picks.",
		);
	};
	const back = () => {
		if (d.step === 1) router.back();
		else if (d.step === 4 && writing !== null) void doneWriting();
		else if (d.step === 2 && mode === "saved") set({ mode: "find" });
		else if (d.step === 2 && face === "map") setFace("list");
		else go((d.step - 1) as DraftStep);
	};

	// ── sending ──
	/** What a list says to its client as the draft stands: the link's to anyone. */
	const wordsFor = (client: string) => {
		const letter = now().letters[client] ?? draftFor(client);
		return {
			title: letter.title.trim() || draftFor(client).title,
			note: letter.note,
			lang: langFor(client),
		};
	};
	/** The same for a list already made, with its places and the agent's lines. */
	const patchFor = (client: string) => {
		const words = wordsFor(client);
		const cur = now();
		return {
			...words,
			note: words.note || null,
			...placesNow(),
			reasons: cur.reasons,
			...(client === LINK ? {} : { watchNew: cur.watchNew }),
		};
	};
	/**
	 * Every list this draft does not have yet, made in one go, each client's
	 * and the link's (phase1636); lists it is no longer for are taken away
	 * first. Those made, by client; null when it did not go through.
	 */
	const makeLists = async (): Promise<Record<string, PickDetail> | null> => {
		const dropped = listsToDrop(now());
		if (dropped.length > 0) {
			const { lists } = now();
			// The link takes the lists under it along.
			const gone = dropped.includes(LINK) ? [LINK] : dropped;
			await Promise.all(
				gone.flatMap((n) => (lists[n] ? [deletePick(lists[n])] : [])),
			);
			set({
				lists: Object.fromEntries(
					Object.entries(lists).filter(([n]) => !dropped.includes(n)),
				),
			});
		}
		const left = listsToLeave(now());
		if (left.length > 0) {
			const { lists, unsure } = now();
			set({
				lists: Object.fromEntries(
					Object.entries(lists).filter(([n]) => !left.includes(n)),
				),
				unsure: unsure.filter((n) => !left.includes(n)),
			});
		}
		const cur = now();
		const linked = hasLink(cur);
		const linkId = cur.lists[LINK];
		const people = cur.clients.filter((c) => !cur.lists[c]);
		if (
			people.length === 0 &&
			(!linked || (linkId !== undefined && dropped.length === 0))
		)
			return {};
		const r = await sendPicks({
			saved: {
				...(cur.savedId ? { id: cur.savedId } : {}),
				name:
					(cur.nameEdited
						? cur.name
						: picksName(
								cur.clients,
								cur.filters,
								placeCounts(cur.ticked, (id) => cur.tiles[id] ?? tileOf(id)),
							)) || "Community picks",
				filters: cur.filters,
				kind: cur.kind,
				...placesNow(),
				reasons: cur.reasons,
			},
			clients: people.map((client) => {
				const threadId = threadFor(client);
				return {
					name: client,
					...wordsFor(client),
					...(threadId ? { threadId } : {}),
				};
			}),
			watchNew: cur.watchNew,
			// A draft until it is shared (phase921).
			draft: true,
			...(linked
				? { link: { ...(linkId ? { id: linkId } : {}), ...wordsFor(LINK) } }
				: {}),
		});
		if (!r.ok) return null;
		const { saved: kept, picks: got, link } = r.data;
		if (got.length !== people.length || (linked && !link)) return null;
		const made = Object.fromEntries([
			...people.flatMap((c, i) => (got[i] ? [[c, got[i]] as const] : [])),
			...(link ? [[LINK, link] as const] : []),
		]);
		set({
			savedId: kept.id,
			lists: {
				...now().lists,
				...Object.fromEntries(Object.entries(made).map(([c, p]) => [c, p.id])),
			},
		});
		return made;
	};

	/** That client's list, or the link, made or brought up to date — or an alert. */
	const listNow = async (client: string): Promise<PickDetail | null> => {
		setBusy(client);
		const made = await makeLists();
		const before = now().lists[client];
		const pick =
			made?.[client] ??
			(made && before
				? await updatePick(before, patchFor(client)).then((r) =>
						r.ok ? r.data.pick : null,
					)
				: null);
		setBusy(null);
		if (!pick) {
			Alert.alert("Couldn’t save your picks", "Please try again.");
			return null;
		}
		void loadPicks();
		return pick;
	};

	/** The client's page in the app, recording nothing. */
	const preview = async (client: string) => {
		const pick = await listNow(client);
		if (!pick) return;
		router.push({
			pathname: "/picks/[code]",
			params: { code: pick.code, preview: "1", client },
		});
	};

	/** The letter of one among several is closed: what was changed goes on a list already made. */
	const doneWriting = async () => {
		const client = writing;
		setWriting(null);
		const made = client !== null ? now().lists[client] : undefined;
		if (client === null || !made) return;
		const r = await updatePick(made, patchFor(client));
		if (!r.ok) Alert.alert("Couldn’t save your note", "Please try again.");
	};

	/** The list into the client's conversation, which opens after it. */
	const sendInApp = async (client: string, id: string, threadId: string) => {
		setBusy(client);
		const r = await updatePick(id, { shared: true, notify: true });
		setBusy(null);
		if (!r.ok) {
			Alert.alert("Couldn’t send your picks", "Please try again.");
			return;
		}
		void loadPicks();
		if (await sentTo(userId, client)) {
			router.push({
				pathname: "/agent/clients/[id]",
				params: { id: threadId },
			});
		}
	};

	/** To everybody who has the app, each their own list (phase1636). */
	const sendAllInApp = async (names: string[]) => {
		setBusy(TO_APP);
		const made = await makeLists();
		const { lists } = now();
		const went = await Promise.all(
			names.map(async (client) => {
				const id = lists[client];
				if (!made || !id) return false;
				const r = await updatePick(id, {
					...patchFor(client),
					shared: true,
					notify: true,
				});
				// Without a conversation it reached nobody: theirs is a link.
				return r.ok && Boolean(r.data.pick.threadId);
			}),
		);
		setBusy(null);
		void loadPicks();
		const missed = names.filter((_, i) => !went[i]);
		if (missed.length > 0) {
			Alert.alert(
				`Couldn’t send to ${peopleWords(missed.map(greetingName))}`,
				"Please try again.",
			);
		}
		if (missed.length < names.length)
			await sentTo(userId, ...names.filter((_, i) => went[i]));
	};

	/**
	 * A client's link, or the one for several or anyone, through the share
	 * sheet. Any close of the sheet counted as sent until phase1179. A client in
	 * the app is told there instead (`sendInApp`).
	 */
	const share = async (client: string) => {
		const { chat } = now();
		const pick = await listNow(client);
		if (!pick) return;
		if (client !== LINK && pick.threadId)
			return sendInApp(client, pick.id, pick.threadId);
		// Sent only when it was (phase1179): a sheet closed leaves the list a
		// draft, and the foot offers to say it went after all.
		if (!(await shareOut(sendText(pick.title, pick.url)))) {
			set({ unsure: [...new Set([...now().unsure, client])] });
			return;
		}
		await sentOut(client, pick.id, chat ?? pick.threadId ?? null);
	};

	/**
	 * The link is out: the list is no longer a draft — the agent's lists say
	 * Active from here (phase921), and a client with the app has it in their
	 * conversation, with no notice of ours. Begun on a client's page, or for a
	 * client who has one, the flow ends there. The one link for several has
	 * reached each of them who is not in the app.
	 */
	const sentOut = async (client: string, id: string, page: string | null) => {
		await updatePick(id, { shared: true });
		void loadPicks();
		const reached = client === LINK ? [LINK, ...byLink] : [client];
		if ((await sentTo(userId, ...reached)) && page && client !== LINK) {
			router.push({ pathname: "/agent/clients/[id]", params: { id: page } });
		}
	};

	/**
	 * A swipe in from the left edge goes back a step, as a pushed page would
	 * (owner: 「在这create 4步里 想返回上一层可以右滑」); the stack's own swipe is
	 * off here, so it does not close the whole flow from step 3.
	 */
	const backRef = useRef(back);
	backRef.current = back;
	// Android's back key goes back a step too; from step 1 it leaves, as it would.
	useBackKey(d.step > 1, back);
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

	const { scroller, onScroll, bringUp } = useKeyboardPage();

	const several = d.clients.length > 1;
	/** Whose letter step 4 shows; null on the list of several people. */
	const person = d.anyone ? LINK : several ? writing : (d.clients[0] ?? "");
	/** Whether picks reach them in the app: as their list says once it is made. */
	const isInApp = (client: string) => {
		const made = picks.find((p) => p.id === d.lists[client]);
		return made ? Boolean(made.threadId) : threadFor(client) !== null;
	};
	const byLink = d.clients.filter((c) => !isInApp(c));
	const letterOf = (client: string) =>
		d.letters[client] ?? { title: "", note: "" };
	const made = person !== null && Boolean(d.lists[person]);
	const sent = person !== null && d.sent.includes(person);
	const viaLink = person === LINK || (person !== null && !isInApp(person));
	// The button says which of the two it does (phase1177).
	const sendLabel = viaLink
		? sent
			? "Share again"
			: "Share the link"
		: sent
			? "Update"
			: "Send in the app";
	const watchChanged = (watchNew: boolean) => {
		set({ watchNew });
		if (watchNew) void askForPush();
	};
	/** How many the picks are for, with the name still in the box. */
	const count = (clientsToGoOnWith(typed, d.clients, knownNames) ?? d.clients)
		.length;

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior="padding"
			{...swipe.panHandlers}
		>
			<Stack.Screen options={{ gestureEnabled: false }} />
			<StepBar
				step={d.step}
				reached={Math.min(4, d.reached)}
				closes={d.step === 1}
				onBack={back}
				onClose={leaveAsDraft}
				onJump={(n) => go(n as DraftStep)}
				top={insets.top}
			/>
			{d.step === 2 && mode === "find" ? (
				<StepCommunities
					filters={d.filters}
					onFilters={() => setFiltersOpen(true)}
					onClear={() => set({ filters: NO_FILTERS })}
					found={found}
					near={near}
					cities={d.filters.where.length > 0 ? foundCities : []}
					allCities={allCities}
					finding={finding}
					rushOf={rushOf}
					ticked={d.ticked}
					chosen={chosenTiles}
					face={face}
					onFace={setFace}
					keptMap={keptMap}
					onToggle={toggleTick}
					button={
						saved?.length
							? {
									label: "Saved picks",
									short: `Saved · ${saved.length}`,
									onPress: () => set({ mode: "saved" }),
								}
							: undefined
					}
				/>
			) : (
				<ScrollView
					ref={scroller}
					onScroll={onScroll}
					scrollEventThrottle={16}
					contentContainerStyle={[
						ui.body,
						// Where the send step has no foot of its own (several people).
						d.step === 4 &&
							person === null && { paddingBottom: insets.bottom + 24 },
					]}
					keyboardShouldPersistTaps="handled"
				>
					{d.step === 1 ? (
						<StepClients
							known={known}
							chosen={d.clients}
							typed={typed}
							onType={type}
							unsure={unsureName}
							onAdd={addTyped}
							onToggle={(c) => {
								if (now().clients.includes(c)) unpick(c);
								else pick(c);
								setTyped("");
								setUnsureName(false);
							}}
							onSwap={(from, to) => pick(to, from)}
							anyone={d.anyone}
							onAnyone={() => {
								set({ anyone: true, clients: [] });
								go(2);
							}}
						/>
					) : d.step === 2 ? (
						<StepSaved
							saved={saved}
							coverOf={(id) => tileOf(id)?.cover}
							onOpen={(id) =>
								router.push({
									pathname: "/agent/picks/saved/[id]",
									params: { id, from: "draft" },
								})
							}
							onUse={(p) => {
								const tiles = Object.fromEntries(
									[...(p.cityIds ?? []), ...p.communityIds].flatMap((id) => {
										const tile = tileOf(id);
										return tile ? [[id, tile] as const] : [];
									}),
								);
								set(fromSaved(p, tiles));
							}}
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
							bringUp={bringUp}
						/>
					) : person === null ? (
						<StepSend
							inApp={d.clients.filter(isInApp)}
							byLink={byLink}
							titleOf={(c) => letterOf(c).title}
							greeting={greetingName}
							sent={d.sent}
							unsure={d.unsure}
							busy={busy}
							onOpen={setWriting}
							onSendInApp={(names) => void sendAllInApp(names)}
							onShare={(c) => void share(c)}
							onMarkSent={(c) => {
								const id = d.lists[c];
								if (id) void sentOut(c, id, null);
							}}
							watchNew={d.watchNew}
							onWatchNew={watchChanged}
						/>
					) : (
						<StepMessage
							agent={agent}
							title={
								person === LINK
									? "Write a note to go with it"
									: `Write to ${greetingName(person)}`
							}
							letter={letterOf(person)}
							onLetter={(patch) =>
								set({
									letters: {
										...now().letters,
										[person]: {
											title: "",
											note: "",
											...now().letters[person],
											...patch,
										},
									},
								})
							}
							lang={langFor(person)}
							onLang={(lang) => setLang(person, lang)}
							watchNew={d.watchNew}
							// Nobody in particular is watched for; for several it is asked once.
							onWatchNew={several || person === LINK ? undefined : watchChanged}
						/>
					)}
				</ScrollView>
			)}

			{d.step === 1 ? (
				<Foot
					label={count > 1 ? `Continue · ${count} people` : "Continue"}
					onPress={clientsDone}
					disabled={d.clients.length === 0 && !d.anyone && !typed.trim()}
					bottom={insets.bottom}
				/>
			) : d.step === 2 ? (
				// A saved list is taken by its own Use.
				mode === "saved" ? null : (
					<Foot
						label="Continue"
						onPress={() => go(3)}
						disabled={d.ticked.length === 0 || over}
						bottom={insets.bottom}
						{...(d.ticked.length > 0
							? { tray: <Tray chosen={chosenTiles} /> }
							: {})}
					/>
				)
			) : d.step === 3 ? (
				<Foot
					label="Continue"
					onPress={() => go(4)}
					disabled={!name.trim()}
					bottom={insets.bottom}
				/>
			) : person === null ? null : several ? (
				<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
					<View style={styles.pair}>
						<Pressable
							style={[ui.ghost, styles.half]}
							onPress={() => void preview(person)}
							disabled={busy !== null}
							accessibilityRole="button"
						>
							{busy !== null ? (
								<ActivityIndicator color={colors.accent} />
							) : (
								<Text style={ui.ghostTxt} numberOfLines={1}>
									Preview as client
								</Text>
							)}
						</Pressable>
						<Pressable
							style={[ui.cta, styles.half]}
							onPress={() => void doneWriting()}
							disabled={busy !== null}
							accessibilityRole="button"
						>
							<Text style={ui.ctaTxt}>Done</Text>
						</Pressable>
					</View>
				</View>
			) : made ? (
				<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
					<View style={styles.pair}>
						<Pressable
							style={[ui.ghost, styles.half]}
							onPress={() => void preview(person)}
							disabled={busy !== null}
							accessibilityRole="button"
						>
							<Text style={ui.ghostTxt} numberOfLines={1}>
								{person === LINK ? "Preview" : "Preview as client"}
							</Text>
						</Pressable>
						<Pressable
							style={[ui.cta, styles.half, busy !== null && ui.ctaOff]}
							onPress={() => void share(person)}
							disabled={busy !== null}
							accessibilityRole="button"
						>
							{busy !== null ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={ui.ctaTxt} numberOfLines={1}>
									{sendLabel}
								</Text>
							)}
						</Pressable>
					</View>
					{/* The share sheet closed without saying the link went: iOS says
					  so of some real shares, so the agent may say it did. */}
					{viaLink && !sent && d.unsure.includes(person) ? (
						<Pressable
							style={styles.markSent}
							onPress={() => {
								const id = d.lists[person];
								if (id) void sentOut(person, id, d.chat);
							}}
							hitSlop={8}
							accessibilityRole="button"
						>
							<Text style={styles.markSentTxt}>
								Sent it already? Mark as sent
							</Text>
						</Pressable>
					) : null}
				</View>
			) : (
				<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
					<Pressable
						style={[ui.cta, busy !== null && ui.ctaOff]}
						onPress={() => void listNow(person)}
						disabled={busy !== null}
						accessibilityRole="button"
					>
						{busy !== null ? (
							<ActivityIndicator color={colors.onCard} />
						) : (
							<Text style={ui.ctaTxt} numberOfLines={1}>
								Create picks
							</Text>
						)}
					</Pressable>
				</View>
			)}

			<SearchSheet
				sheet={filtersOpen ? "all" : null}
				places={places}
				filters={d.filters}
				onChange={setFilters}
				onClose={() => setFiltersOpen(false)}
			/>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	pair: { flexDirection: "row", gap: 10 },
	half: { flex: 1 },
	markSent: { alignSelf: "center", paddingTop: 2 },
	markSentTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
});
