/**
 * Homes to send a client, from the ＋ of their page (phase1172; owner,
 * 2026-12-22: 「这里应该允许能分享房子本身」).
 *
 * Searched as communities are in Send picks (phase1177; owner, on his phone:
 * 「选择homes 显示liked 并且支持地址 有没有别的办法搜比如加filtering 和 map等」,
 * then 「其他听你的建议」 on `/demos/client-chat-v3`), and since phase1668 by the
 * very same box, Filters and green tags (owner, 2027-01-01: 「怎么 Search Bar 里边
 * 还有 Community 和 City 的这个提示 … 这个 Filtering 感觉 … 和 Community 那边的
 * Filtering 应该大体上是一致的」, then 「做」 on `/demos/share-homes-v1`), over a list
 * or a map of homes. The box opens the page of places, the communities this
 * client put a heart on first; typed there, an address or an FMLS number brings
 * the home itself, ticked where it stands, and an address or a portal's link
 * that names no home here is looked up as Search looks one up. The list puts
 * the homes of the hearted communities first, then the rest that pass. Up to
 * five are ticked, in the list, on the map or as they are typed, and each goes
 * into the conversation as its own card. A tap opens the home's page, from the
 * covers over the button too, and the circle beside it ticks (phase1676,
 * `lib/agent/look.ts`; the whole row ticked until then, and nothing opened).
 *
 * How they go is as a list of Community Picks goes (phase1179; owner: 「homes
 * 分享 也是一样的逻辑 如果没有app就默认是share link」): to a client with no
 * account, by the share sheet as links to the homes' pages, which the agent
 * passes on — and into the conversation once they have gone, where the client
 * finds them when they have the app; to a client with the app, into the
 * conversation. Nothing is recorded as sent that was not. (A client with the
 * app could be sent links instead, by two rows over the button, until the
 * owner took them off: phase1180, 「都去掉」.)
 *
 * The page also serves a conversation that is not with a client — an agent
 * writing to another agent (phase1179; owner: 「如果我是agent 身份 那就可以发
 * communities / homes. 不论对方是什么身份」): `agentId` in place of `id`, the
 * homes with no heart to mark them by, and always into the conversation.
 *
 * Every home is said as the listing has it, with its brokerage and FMLS number
 * beside it and FMLS's terms under the list.
 */
import { type ClientHome, HOMES_MAX } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Modal,
	Pressable,
	SectionList,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { InLanguage } from "../../components/Text";
import { HomesMap } from "../../components/agent/HomesMap";
import { StatusTag } from "../../components/agent/StatusTag";
import {
	CoverTray,
	TickButton,
	ui,
} from "../../components/agent/picks/flow-ui";
import { homeWords } from "../../components/messages/HomeCard";
import { PageBar } from "../../components/page-bar/PageBar";
import { FilterBar, PlaceField } from "../../components/search/FilterBar";
import { PlacePage } from "../../components/search/PlacePage";
import {
	VIEW_SWITCH_HEIGHT,
	ViewSwitch,
} from "../../components/search/ViewSwitch";
import { useLookupPreview } from "../../hooks/use-lookup-preview";
import { useSendHomes } from "../../hooks/use-send-homes";
import { sendToClient } from "../../lib/agent/api";
import {
	type HomeFilters,
	NO_HOME_FILTERS,
	asksAnything,
	homesNamed,
	homesText,
	likedChips,
	namedHomes,
	nothingNamed,
	placesNamed,
	searchHomes,
} from "../../lib/agent/home-search";
import { lookAtHome } from "../../lib/agent/look";
import { shareOut } from "../../lib/agent/share-out";
import type { LookupResult } from "../../lib/lookup/api";
import { sendMessage } from "../../lib/messages/api";
import { SHARE_HOST } from "../../lib/share/share-link";
import { makeUuid } from "../../lib/uuid";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const PLACEHOLDER = "Address or FMLS #";
const NONE = { places: [], homes: null };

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

export default function ClientHomesScreen() {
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
	const hasApp = agentId !== undefined || inApp === "1";
	const viaLink = !hasApp;
	/** The share sheet closed without saying the links went. */
	const [unsure, setUnsure] = useState(false);
	const { homes, among, failed, retry } = useSendHomes(id);
	const [filters, setFilters] = useState<HomeFilters>(NO_HOME_FILTERS);
	const change = (patch: Partial<HomeFilters>) =>
		setFilters((was) => ({ ...was, ...patch }));
	const [face, setFace] = useState<"list" | "map">("list");
	/** The page of places, and what is typed on it. */
	const [placing, setPlacing] = useState(false);
	// A home opened from that page is under it: the page steps aside.
	const focused = useIsFocused();
	const [typed, setTyped] = useState("");
	const [ticked, setTicked] = useState<ClientHome[]>([]);
	const [busy, setBusy] = useState(false);
	/** A home's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	/** What passes; null while that is not known. */
	const passing = useMemo(
		() => homes && searchHomes(homes, among, filters),
		[homes, among, filters],
	);
	const all = useMemo(
		() => (passing ? [...passing.liked, ...passing.more] : []),
		[passing],
	);
	const first = useMemo(
		() => ({
			title: `${who} liked`,
			chips: homes && among ? likedChips(homes, among) : [],
		}),
		[who, homes, among],
	);

	const byName = useMemo(() => namedHomes(homes ?? []), [homes]);
	const namedPlaces = useMemo(
		() => (placing && among ? placesNamed(typed, among) : []),
		[placing, typed, among],
	);
	const typedHomes = useMemo(
		() => (placing ? homesNamed(typed, byName) : []),
		[placing, typed, byName],
	);
	// An address that names a home here is not asked about: an answer may be paid for.
	const named = namedPlaces.length > 0 || typedHomes.length > 0;
	const { lookup, looking } = useLookupPreview(
		placing && homes && !named ? typed : "",
	);
	const atAddress = lookedUp(lookup, homes ?? []);
	const homeRows = atAddress ? [atAddress] : typedHomes;

	const toggle = (home: ClientHome) =>
		setTicked((was) =>
			was.some((h) => h.id === home.id)
				? was.filter((h) => h.id !== home.id)
				: was.length >= HOMES_MAX
					? was
					: [...was, home],
		);

	/**
	 * Each ticked home into the conversation as its own message. `quiet`: the
	 * agent has passed the links on themselves, so no notice of ours follows.
	 */
	const record = async (quiet: boolean) => {
		setBusy(true);
		for (const home of ticked) {
			const messageId = messageIds.current.get(home.id) ?? makeUuid();
			messageIds.current.set(home.id, messageId);
			const sent = { id: messageId, body: "", listingId: home.id };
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
		// Recorded only once the links have gone: a sheet closed sends nothing.
		if (await shareOut(homesText(who, ticked))) return record(true);
		setUnsure(true);
	};

	const sections = passing
		? [
				{ title: `Where ${who} liked`, data: passing.liked },
				{
					title: passing.liked.length > 0 ? "More for sale" : "For sale",
					data: passing.more,
				},
			].filter((g) => g.data.length > 0)
		: [];
	const n = ticked.length;
	const tickedIds = ticked.map((h) => h.id);
	const full = n >= HOMES_MAX;
	const look = (home: ClientHome) => {
		const on = tickedIds.includes(home.id);
		lookAtHome(home.id, {
			on,
			...(full && !on ? { full: HOMES_MAX } : {}),
			toggle: () => toggle(home),
		});
	};
	const row = (home: ClientHome) => {
		const on = tickedIds.includes(home.id);
		return (
			<HomeRow
				key={home.id}
				home={home}
				on={on}
				off={full && !on}
				onOpen={() => look(home)}
				onTick={() => toggle(home)}
			/>
		);
	};
	const putAway = () => {
		setPlacing(false);
		setTyped("");
	};

	return (
		// The box, Filters and the page of places are the buyer's too: an agent's
		// screens are English.
		<InLanguage lang="en">
			<View style={styles.screen}>
				<PageBar
					onBack={() => router.back()}
					title="Homes for sale"
					collapsed
				/>
				<View style={styles.top}>
					<FilterBar
						among={among ?? NONE}
						filters={filters}
						onChange={change}
						onPlace={() => {
							if (failed) retry();
							setPlacing(true);
						}}
						placeholder={PLACEHOLDER}
					/>
				</View>

				{passing === null ? (
					failed ? (
						<View style={styles.missed}>
							<Text style={styles.none}>The homes for sale didn’t load.</Text>
							<Pressable
								onPress={retry}
								hitSlop={12}
								accessibilityRole="button"
							>
								<Text style={styles.retry}>Try again</Text>
							</Pressable>
						</View>
					) : (
						<View style={styles.fill}>
							<ActivityIndicator style={styles.wait} color={colors.ink3} />
						</View>
					)
				) : face === "map" ? (
					<HomesMap
						homes={all}
						fitKey={JSON.stringify(filters)}
						ticked={tickedIds}
						full={full}
						onOpen={look}
						onToggle={toggle}
						onList={() => setFace("list")}
					/>
				) : (
					<View style={styles.fill}>
						<SectionList
							sections={sections}
							keyExtractor={(h) => h.id}
							stickySectionHeadersEnabled={false}
							contentContainerStyle={[
								styles.body,
								{ paddingBottom: VIEW_SWITCH_HEIGHT + 40 },
							]}
							initialNumToRender={10}
							renderSectionHeader={({ section }) => (
								<Text style={styles.head}>
									{`${section.title} · ${section.data.length.toLocaleString("en-US")}`}
								</Text>
							)}
							renderItem={({ item }) => row(item)}
							ListEmptyComponent={
								<Text style={styles.none}>
									{asksAnything(filters)
										? "No home for sale fits all of it. Take one off above."
										: "No homes for sale now."}
								</Text>
							}
							ListFooterComponent={
								sections.length > 0 ? (
									<FmlsDisclosure variant="results" style={styles.fmls} />
								) : null
							}
						/>
						{all.length > 0 ? (
							<ViewSwitch to="map" bottom={16} onPress={() => setFace("map")} />
						) : null}
					</View>
				)}

				<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
					{n > 0 ? (
						<CoverTray
							covers={ticked.map((h) => ({
								id: h.id,
								name: h.address ?? "the home",
								uri: h.photo,
							}))}
							count={`${n} of ${HOMES_MAX}`}
							onOpen={(id) => {
								const home = ticked.find((h) => h.id === id);
								if (home) look(home);
							}}
						/>
					) : null}
					<Pressable
						style={[ui.cta, (n === 0 || busy) && ui.ctaOff]}
						onPress={() => void send()}
						disabled={n === 0 || busy}
						accessibilityRole="button"
					>
						{busy ? (
							<ActivityIndicator color={colors.onCard} />
						) : (
							<Text style={ui.ctaTxt}>
								{viaLink
									? n > 1
										? `Share ${n} links`
										: "Share the link"
									: n === 0
										? "Send in the app"
										: `Send ${n} ${n === 1 ? "home" : "homes"} in the app`}
							</Text>
						)}
					</Pressable>
					{viaLink && unsure && n > 0 && !busy ? (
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
					) : null}
				</View>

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
							rows={namedPlaces}
							among={among ?? NONE}
							filters={filters}
							onChange={(where) => {
								change({ where });
								setTyped("");
							}}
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
										{homeRows.map(row)}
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

function HomeRow({
	home,
	on,
	off,
	onOpen,
	onTick,
}: {
	home: ClientHome;
	on: boolean;
	/** As many are ticked as can be sent, and this is not one of them. */
	off: boolean;
	onOpen: () => void;
	onTick: () => void;
}) {
	const w = homeWords(home);
	return (
		<View style={styles.row}>
			<Pressable
				style={({ pressed }) => [styles.home, pressed && styles.down]}
				onPress={onOpen}
				accessibilityRole="button"
			>
				{home.photo ? (
					<Image
						resizeMethod="resize"
						source={{ uri: home.photo }}
						style={styles.photo}
					/>
				) : (
					<View style={styles.photo} />
				)}
				<View style={styles.text}>
					<View style={styles.priceLine}>
						{w.price ? <Text style={styles.price}>{w.price}</Text> : null}
						<StatusTag status={home.status} />
					</View>
					{w.figures ? <Text style={styles.line}>{w.figures}</Text> : null}
					{w.where ? (
						<Text style={styles.line} numberOfLines={1}>
							{w.where}
						</Text>
					) : null}
					{w.courtesy ? (
						<Text style={styles.courtesy}>
							{/* The number stays beside its "FMLS". */}
							{w.courtesy.replace("FMLS #", "FMLS\u00a0#")}
						</Text>
					) : null}
				</View>
			</Pressable>
			<TickButton
				on={on}
				blocked={off}
				label={home.address ?? "the home"}
				onPress={onTick}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	fill: { flex: 1 },
	top: { paddingTop: 4, paddingBottom: 8 },
	places: { flex: 1, backgroundColor: colors.surface },
	body: { paddingHorizontal: 20 },
	wait: { marginTop: 22 },
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 22,
	},
	missed: { flex: 1, alignItems: "center", gap: 10 },
	retry: { ...textStyles.headline, fontSize: 15, color: colors.accent },
	head: {
		...textStyles.footnote,
		color: colors.ink3,
		marginTop: 14,
		marginBottom: 2,
	},
	row: {
		flexDirection: "row",
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	home: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
	},
	down: { opacity: 0.7 },
	photo: {
		width: 76,
		height: 60,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
	priceLine: { flexDirection: "row", alignItems: "center", gap: 8 },
	price: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	courtesy: {
		...textStyles.note,
		fontSize: 11,
		color: colors.ink3,
		marginTop: 3,
	},
	fmls: { paddingTop: 16 },
	markSent: { alignSelf: "center", paddingTop: 2 },
	markSentTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
	},
});
