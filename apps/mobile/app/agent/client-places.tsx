/**
 * Communities and homes that go into a conversation as cards, from its ＋
 * (phase1678; owner, 2027-01-01, of a row for each: 「能把community和home合成一起
 * 吗？在同一个search里加filtering不就行了？」, then 「a」 on `/demos/one-page-v1`).
 *
 * One box, one set of Filters and one map for both, and a switch under the box
 * for which of the two are up: the place, the conditions and what is ticked stay
 * as it is turned. Up to five of either are ticked, and each goes as its own
 * card. Several communities with a name, a note and a page the client answers on
 * are Community Picks, a row of their own in the ＋ (owner, phase1176 and
 * phase1673): this page asks for none of that.
 *
 * It was two pages. Homes (phase1172; 「这里应该允许能分享房子本身」) were searched
 * by the very same box, Filters and green tags as communities since phase1668
 * (「这个 Filtering 感觉 … 和 Community 那边的 Filtering 应该大体上是一致的」): the
 * page of places has the communities this client put a heart on first, and an
 * address, an FMLS number or a portal's link typed there brings the home itself,
 * looked up as Search looks one up when it is not here. One community by itself
 * (phase1673; 「还是应该可以支持单独的 community 分享」) was the other.
 *
 * A tap opens the place, from the covers over the button too, and the circle
 * ticks it (phase1676, `lib/agent/look.ts`).
 *
 * How they go is as a list of Community Picks goes (phase1179; owner: 「homes
 * 分享 也是一样的逻辑 如果没有app就默认是share link」): to a client with no
 * account, by the share sheet as links to their pages, which the agent passes on
 * — and into the conversation once they have gone, where the client finds them
 * when they have the app; to a client with the app, into the conversation.
 * Nothing is recorded as sent that was not. (A client with the app could be sent
 * links instead, by two rows over the button, until the owner took them off:
 * phase1180, 「都去掉」.)
 *
 * The page also serves a conversation that is not with a client — an agent
 * writing to another agent (phase1179; owner: 「如果我是agent 身份 那就可以发
 * communities / homes. 不论对方是什么身份」): `agentId` in place of `id`, the
 * homes with no heart to mark them by, and always into the conversation.
 */
import { type ClientHome, HOMES_MAX } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { InLanguage } from "../../components/Text";
import { HomeRow, HomesFound } from "../../components/agent/HomesFound";
import type { KeptMap } from "../../components/agent/picks/PicksMap";
import { CoverTray, Foot } from "../../components/agent/picks/flow-ui";
import { CommunitiesFound } from "../../components/agent/picks/steps";
import { PageBar } from "../../components/page-bar/PageBar";
import { FilterBar, PlaceField } from "../../components/search/FilterBar";
import { PlacePage } from "../../components/search/PlacePage";
import { useLookupPreview } from "../../hooks/use-lookup-preview";
import { usePickPlaces } from "../../hooks/use-pick-places";
import { useSendHomes } from "../../hooks/use-send-homes";
import { type PickTile, sendToClient } from "../../lib/agent/api";
import {
	type HomeFilters,
	NO_HOME_FILTERS,
	asksAnything,
	eitherNamed,
	homesNamed,
	likedChips,
	linksText,
	namedHomes,
	nothingNamed,
	searchHomes,
} from "../../lib/agent/home-search";
import { lookAtHome, lookAtPlace } from "../../lib/agent/look";
import { shareOut } from "../../lib/agent/share-out";
import { CARDS } from "../../lib/agent/words";
import { coverWideUrl } from "../../lib/api/base";
import type { LookupResult } from "../../lib/lookup/api";
import { sendMessage } from "../../lib/messages/api";
import type { Among } from "../../lib/search/among";
import { SHARE_HOST, shareUrl } from "../../lib/share/share-link";
import { makeUuid } from "../../lib/uuid";
import { useAgentStore } from "../../state/agent";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const PLACEHOLDER = "City, community, address";
const NONE = { places: [], homes: null };

type Kind = "communities" | "homes";
const KINDS: readonly { kind: Kind; label: string }[] = [
	{ kind: "communities", label: "Communities" },
	{ kind: "homes", label: "Homes" },
];

/** What is ticked, of either kind. */
type Ticked =
	| { what: "community"; id: string; place: PickTile }
	| { what: "home"; id: string; home: ClientHome };

/** The home an address or a link was looked up as, as the others here are. */
function lookedUp(
	r: LookupResult | null,
	homes: readonly ClientHome[],
): ClientHome | null {
	const h = r?.home;
	if (!h) return null;
	return (
		homes.find((x) => x.id === h.id) ?? {
			id: h.id,
			photo: h.photo,
			price: h.price,
			beds: h.beds,
			baths: h.baths,
			sqft: h.sqft,
			address: h.address,
			community: r.community?.name ?? null,
			office: h.office,
			mls: h.mls,
			url: h.path ? `${SHARE_HOST}${h.path}` : null,
			city: r.community?.city ?? null,
			lat: null,
			lng: null,
			listedAt: h.listedAt,
			liked: false,
			picked: false,
		}
	);
}

/** Said where homes pass and no community does: those there have no tour. */
function homesOnly(
	passing: { liked: ClientHome[]; more: ClientHome[] } | null,
): string | undefined {
	const n = passing ? passing.liked.length + passing.more.length : 0;
	if (n === 0) return undefined;
	const homes =
		n === 1 ? "1 home does" : `${n.toLocaleString("en-US")} homes do`;
	return `No community with a tour fits, but ${homes}.`;
}

export default function ClientPlacesScreen() {
	const { id, agentId, name, inApp } = useLocalSearchParams<{
		/** The client's key; absent in a conversation with an agent. */
		id?: string;
		/** The agent written to, in a conversation that is not with a client. */
		agentId?: string;
		name: string;
		/** "1" when the client has the app; an agent written to always has. */
		inApp?: string;
	}>();
	const insets = useSafeAreaInsets();
	const who = greetingName(name ?? "");
	const viaLink = agentId === undefined && inApp !== "1";
	const mySlug = useAgentStore((s) => s.agent?.slug);
	/** The share sheet closed without saying the links went. */
	const [unsure, setUnsure] = useState(false);
	// A city's film is not a card a message carries.
	const from = usePickPlaces({ cities: false });
	const { homes, among, failed, retry } = useSendHomes(id, from.feed);
	const [filters, setFilters] = useState<HomeFilters>(NO_HOME_FILTERS);
	const change = (patch: Partial<HomeFilters>) =>
		setFilters((was) => ({ ...was, ...patch }));
	const [kind, setKind] = useState<Kind>("communities");
	/** The homes have been up: the list is kept where it was from then on. */
	const [homesSeen, setHomesSeen] = useState(false);
	const turnTo = (next: Kind) => {
		setKind(next);
		if (next === "homes") setHomesSeen(true);
	};
	const [face, setFace] = useState<"list" | "map">("list");
	/** One map: turned to the other kind, it stays where it is. */
	const keptMap = useRef<KeptMap | null>(null);
	/** The page of places, and what is typed on it. */
	const [placing, setPlacing] = useState(false);
	// A place opened from that page is under it: the page steps aside.
	const focused = useIsFocused();
	const [typed, setTyped] = useState("");
	const [ticked, setTicked] = useState<Ticked[]>([]);
	const [busy, setBusy] = useState(false);
	/** A card's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	const communitiesAmong = useMemo(
		(): Among => ({
			places: from.places,
			homes: from.homes,
			communities: true,
			...(among ? { listedWithin: among.listedWithin } : {}),
		}),
		[from.places, from.homes, among],
	);
	const chosenAmong: Among =
		kind === "communities" ? communitiesAmong : (among ?? NONE);
	/** The homes that pass; null while that is not known. */
	const passing = useMemo(
		() => homes && searchHomes(homes, among, filters),
		[homes, among, filters],
	);
	const first = useMemo(
		() => ({
			title: `${who} liked`,
			chips: homes && among ? likedChips(homes, among) : [],
		}),
		[who, homes, among],
	);

	const byName = useMemo(() => namedHomes(homes ?? []), [homes]);
	const named = useMemo(
		() => (placing ? eitherNamed(typed, kind, from, among) : []),
		[placing, typed, kind, from, among],
	);
	const typedHomes = useMemo(
		() => (placing ? homesNamed(typed, byName) : []),
		[placing, typed, byName],
	);
	// An address that names a home here is not asked about: an answer may be paid for.
	const { lookup, looking } = useLookupPreview(
		placing && homes && named.length === 0 && typedHomes.length === 0
			? typed
			: "",
	);
	const atAddress = lookedUp(lookup, homes ?? []);
	const homeRows = atAddress ? [atAddress] : typedHomes;

	const n = ticked.length;
	const full = n >= HOMES_MAX;
	const tickedIds = ticked.map((t) => t.id);
	const isOn = (key: string) => tickedIds.includes(key);
	const toggle = (one: Ticked) => {
		setUnsure(false);
		setTicked((was) =>
			was.some((t) => t.id === one.id)
				? was.filter((t) => t.id !== one.id)
				: was.length >= HOMES_MAX
					? was
					: [...was, one],
		);
	};
	const asPlace = (place: PickTile): Ticked => ({
		what: "community",
		id: place.id,
		place,
	});
	const asHome = (home: ClientHome): Ticked => ({
		what: "home",
		id: home.id,
		home,
	});
	const togglePlace = (placeId: string) => {
		const place = from.tiles?.get(placeId);
		if (place) toggle(asPlace(place));
	};
	const look = (one: Ticked) => {
		const choice = {
			on: isOn(one.id),
			...(full && !isOn(one.id) ? { full: HOMES_MAX } : {}),
			toggle: () => toggle(one),
		};
		if (one.what === "home") lookAtHome(one.id, choice);
		else lookAtPlace(one.place, choice);
	};

	/**
	 * Each one ticked into the conversation as its own message. `quiet`: the
	 * agent has passed the links on themselves, so no notice of ours follows.
	 */
	const record = async (quiet: boolean) => {
		setBusy(true);
		for (const one of ticked) {
			const messageId = messageIds.current.get(one.id) ?? makeUuid();
			messageIds.current.set(one.id, messageId);
			const sent = {
				id: messageId,
				body: "",
				...(one.what === "home"
					? { listingId: one.id }
					: { communityId: one.id }),
			};
			const r = agentId
				? await sendMessage({ ...sent, agentId })
				: await sendToClient(id ?? "", {
						...sent,
						...(quiet ? { quiet } : {}),
					});
			if (!r.ok) {
				setBusy(false);
				Alert.alert("Couldn’t send it", "Please try again.");
				return;
			}
		}
		router.back();
	};

	const send = async () => {
		if (!viaLink) return record(false);
		const links = ticked.map((one) =>
			one.what === "home"
				? { what: one.what, name: one.home.address, url: one.home.url }
				: {
						what: one.what,
						name: one.place.name,
						url: shareUrl({ kind: "community", ...one.place }, mySlug),
					},
		);
		// Recorded only once the links have gone: a sheet closed sends nothing.
		if (await shareOut(linksText(who, links))) return record(true);
		setUnsure(true);
	};

	const putAway = () => {
		setPlacing(false);
		setTyped("");
	};
	const pane = (of: Kind) => ({
		style: [styles.pane, kind === of && styles.paneUp],
		accessibilityElementsHidden: kind !== of,
		importantForAccessibility:
			kind === of ? ("auto" as const) : ("no-hide-descendants" as const),
	});

	return (
		// The box, Filters and the page of places are the buyer's too: an agent's
		// screens are English.
		<InLanguage lang="en">
			<View style={styles.screen}>
				<PageBar
					onBack={() => (face === "map" ? setFace("list") : router.back())}
					title={CARDS}
					collapsed
				/>
				<View style={styles.top}>
					<FilterBar
						among={chosenAmong}
						filters={filters}
						onChange={change}
						onPlace={() => {
							if (failed) retry();
							setPlacing(true);
						}}
						placeholder={PLACEHOLDER}
						under={
							<View style={styles.kinds}>
								{KINDS.map(({ kind: of, label }) => (
									<Pressable
										key={of}
										style={[styles.kind, kind === of && styles.kindOn]}
										onPress={() => turnTo(of)}
										accessibilityRole="button"
										accessibilityState={{ selected: kind === of }}
									>
										<Text
											style={[styles.kindTxt, kind === of && styles.kindTxtOn]}
										>
											{label}
										</Text>
									</Pressable>
								))}
							</View>
						}
					/>
				</View>

				{/* The one that is not up keeps its place under the other. */}
				<View style={styles.fill}>
					<View {...pane("communities")}>
						<CommunitiesFound
							// How lately a home was listed is asked of the homes to send.
							from={{
								tiles: from.tiles,
								failed: from.failed || failed,
								retry: () => {
									from.retry();
									retry();
								},
							}}
							among={communitiesAmong}
							filters={filters}
							ticked={tickedIds}
							chosen={ticked.flatMap((t) =>
								t.what === "community" ? t.place : [],
							)}
							full={full}
							none={homesOnly(passing)}
							face={kind === "communities" ? face : "list"}
							onFace={setFace}
							keptMap={keptMap}
							onOpen={(place) => look(asPlace(place))}
							onToggle={togglePlace}
						/>
					</View>
					{homesSeen ? (
						<View {...pane("homes")}>
							<HomesFound
								passing={passing}
								who={who}
								asked={JSON.stringify(filters)}
								narrowed={asksAnything(filters)}
								failed={failed}
								retry={retry}
								ticked={tickedIds}
								full={full}
								face={kind === "homes" ? face : "list"}
								onFace={setFace}
								keptMap={keptMap}
								onOpen={(home) => look(asHome(home))}
								onToggle={(home) => toggle(asHome(home))}
							/>
						</View>
					) : null}
				</View>

				<Foot
					label={
						viaLink
							? n > 1
								? `Share ${n} links`
								: "Share the link"
							: n > 1
								? `Send ${n} in the app`
								: "Send in the app"
					}
					onPress={() => void send()}
					disabled={n === 0}
					busy={busy}
					bottom={insets.bottom}
					{...(n > 0
						? {
								tray: (
									<CoverTray
										covers={ticked.map((t) =>
											t.what === "home"
												? {
														id: t.id,
														name: t.home.address ?? "the home",
														uri: t.home.photo,
													}
												: {
														id: t.id,
														name: t.place.name,
														uri: coverWideUrl(t.place.cover),
													},
										)}
										count={`${n} of ${HOMES_MAX}`}
										onOpen={(key) => {
											const one = ticked.find((t) => t.id === key);
											if (one) look(one);
										}}
									/>
								),
							}
						: {})}
					{...(viaLink && unsure && n > 0 && !busy
						? {
								extra: (
									<Pressable
										style={styles.markSent}
										onPress={() => void record(true)}
										hitSlop={8}
										accessibilityRole="button"
									>
										<Text style={styles.markSentTxt}>
											Sent it already? Mark as sent
										</Text>
									</Pressable>
								),
							}
						: {})}
				/>

				<Modal
					visible={placing && focused}
					animationType="fade"
					onRequestClose={putAway}
				>
					<View style={[styles.places, { paddingTop: insets.top + 8 }]}>
						<PlaceField
							typed={typed}
							onType={setTyped}
							onBack={putAway}
							placeholder={PLACEHOLDER}
							busy={looking}
							autoFocus={typed === ""}
						/>
						<PlacePage
							typed={typed}
							rows={named}
							among={chosenAmong}
							filters={filters}
							onChange={(where) => {
								const homesIn = named.some(
									(r) =>
										r.homes &&
										where.includes(r.id) &&
										!filters.where.includes(r.id),
								);
								if (homesIn) turnTo("homes");
								change({ where });
								setTyped("");
							}}
							onCommunity={(row) => {
								const place = from.tiles?.get(row.id);
								if (place) look(asPlace(place));
							}}
							pick={{ isOn, full, onPick: togglePlace }}
							onDone={putAway}
							first={first}
							nothing={
								homeRows.length > 0 || looking || !homes || !among
									? null
									: nothingNamed(typed)
							}
							after={
								homeRows.length > 0 ? (
									<>
										{homeRows.map((home) => (
											<HomeRow
												key={home.id}
												home={home}
												on={isOn(home.id)}
												off={full && !isOn(home.id)}
												onOpen={() => look(asHome(home))}
												onTick={() => toggle(asHome(home))}
											/>
										))}
										<FmlsDisclosure variant="results" style={styles.fmls} />
									</>
								) : null
							}
						/>
					</View>
				</Modal>
			</View>
		</InLanguage>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	fill: { flex: 1 },
	pane: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg },
	paneUp: { zIndex: 1 },
	top: { paddingTop: 4, paddingBottom: 8 },
	kinds: {
		flexDirection: "row",
		height: 40,
		marginTop: 10,
		marginHorizontal: 16,
		padding: 3,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	kind: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 10,
	},
	kindOn: {
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.14,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
		elevation: 1,
	},
	kindTxt: {
		...textStyles.footnote,
		fontSize: 15,
		fontWeight: "600",
		color: colors.ink2,
	},
	kindTxtOn: { color: colors.accent },
	places: { flex: 1, backgroundColor: colors.surface },
	fmls: { paddingTop: 16 },
	markSent: { alignSelf: "center" },
	markSentTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
});
