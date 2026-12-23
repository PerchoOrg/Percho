/**
 * Homes to send a client, from the ＋ of their page (phase1172; owner,
 * 2026-12-22: 「这里应该允许能分享房子本身」).
 *
 * Searched as communities are in Send picks (phase1177; owner, on his phone:
 * 「选择homes 显示liked 并且支持地址 有没有别的办法搜比如加filtering 和 map等」,
 * then 「其他听你的建议」 on `/demos/client-chat-v3`): a box and Filters over a
 * list, or a map. The list puts the homes of the communities the client put a
 * heart on first, then the rest that pass. The box narrows by a part of an
 * address, a community's name or a city's; an address or a portal's link that
 * names no home here is looked up as Search looks one up. Up to five homes are
 * ticked, in the list or on the map, and each goes into the conversation as
 * its own card.
 *
 * How they go is as a list of Community Picks goes (phase1179; owner: 「homes
 * 分享 也是一样的逻辑 如果没有app就默认是share link」): to a client with no
 * account, by the share sheet as links to the homes' pages, which the agent
 * passes on — and into the conversation once they have gone, where the client
 * finds them when they have the app; to a client with the app, into the
 * conversation, unless the agent chooses to pass links on. Nothing is recorded
 * as sent that was not.
 *
 * The page also serves a conversation that is not with a client — an agent
 * writing to another agent (phase1179; owner: 「如果我是agent 身份 那就可以发
 * communities / homes. 不论对方是什么身份」): `agentId` in place of `id`, the
 * homes with no heart to mark them by, and always into the conversation.
 *
 * Every home is said as the listing has it, with its brokerage and FMLS number
 * beside it and FMLS's terms under the list.
 */
import { hasLink } from "@percho/shared/lookup";
import type { ClientHome } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Pressable,
	SectionList,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FmlsDisclosure } from "../../components/FmlsDisclosure";
import { HomeFiltersSheet } from "../../components/agent/HomeFiltersSheet";
import { HomesMap } from "../../components/agent/HomesMap";
import { Tick, ui } from "../../components/agent/picks/flow-ui";
import { SendWay } from "../../components/agent/picks/steps";
import { homeWords } from "../../components/messages/HomeCard";
import { PageBar } from "../../components/page-bar/PageBar";
import {
	VIEW_SWITCH_HEIGHT,
	ViewSwitch,
} from "../../components/search/ViewSwitch";
import {
	getAllHomes,
	getHomesToSearch,
	sendToClient,
} from "../../lib/agent/api";
import {
	type HomeFilters,
	NO_HOME_FILTERS,
	filterChips,
	homesText,
	looksLikeAddress,
	searchHomes,
	whereOptions,
	withoutChip,
} from "../../lib/agent/home-search";
import { shareOut } from "../../lib/agent/share-out";
import { fetchLookup } from "../../lib/lookup/api";
import { sendMessage } from "../../lib/messages/api";
import { SHARE_HOST } from "../../lib/share/share-link";
import { makeUuid } from "../../lib/uuid";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Homes sent at once, at most: each is a card of its own. */
const HOMES_MAX = 5;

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
	/** A client with the app is to be sent links all the same. */
	const [byLink, setByLink] = useState(false);
	const viaLink = !hasApp || byLink;
	/** The share sheet closed without saying the links went. */
	const [unsure, setUnsure] = useState(false);
	/** Every home there is to send; null until read. */
	const [homes, setHomes] = useState<ClientHome[] | null>(null);
	const [filters, setFilters] = useState<HomeFilters>(NO_HOME_FILTERS);
	const [query, setQuery] = useState("");
	const [sheet, setSheet] = useState(false);
	const [face, setFace] = useState<"list" | "map">("list");
	/** A house the box's words were looked up as: being looked up, none, or the home. */
	const [found, setFound] = useState<ClientHome | "looking" | "none" | null>(
		null,
	);
	const [ticked, setTicked] = useState<ClientHome[]>([]);
	const [busy, setBusy] = useState(false);
	/** A home's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	useEffect(() => {
		let live = true;
		void (id ? getHomesToSearch(id) : getAllHomes()).then((r) => {
			if (live) setHomes(r.ok ? r.data.homes : []);
		});
		return () => {
			live = false;
		};
	}, [id]);

	const now = useMemo(() => Date.now(), []);
	const passing = useMemo(
		() => searchHomes(homes ?? [], filters, query, now),
		[homes, filters, query, now],
	);
	const all = useMemo(
		() => [...passing.liked, ...passing.more],
		[passing.liked, passing.more],
	);
	const chips = filterChips(filters);
	const places = useMemo(() => whereOptions(homes ?? []), [homes]);

	/** The box's words as an address or a link, when they name no home here. */
	const look = async () => {
		const q = query.trim();
		if (!hasLink(q) && !looksLikeAddress(q, all.length)) return;
		setFound("looking");
		const r = await fetchLookup(q, "agent", false, true);
		const h = r?.home;
		setFound(
			h
				? ((homes ?? []).find((x) => x.id === h.id) ?? {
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
					})
				: "none",
		);
	};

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

	const lookedUp = typeof found === "object" && found !== null ? found : null;
	const sections = [
		...(lookedUp ? [{ title: "At that address", data: [lookedUp] }] : []),
		...(passing.liked.length > 0
			? [
					{
						title: `Where ${who} liked · ${passing.liked.length}`,
						data: passing.liked,
					},
				]
			: []),
		...(passing.more.length > 0
			? [
					{
						title:
							passing.liked.length > 0
								? `More for sale · ${passing.more.length}`
								: `For sale · ${passing.more.length}`,
						data: passing.more,
					},
				]
			: []),
	];
	const n = ticked.length;
	const tickedIds = ticked.map((h) => h.id);

	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} title="Homes" collapsed />
			<View style={styles.top}>
				<View style={styles.bar}>
					<TextInput
						style={styles.box}
						value={query}
						onChangeText={(text) => {
							setQuery(text);
							setFound(null);
						}}
						onSubmitEditing={() => void look()}
						placeholder="Address, community or city"
						placeholderTextColor={colors.ink3}
						autoCorrect={false}
						autoCapitalize="words"
						clearButtonMode="while-editing"
						returnKeyType="search"
					/>
					<Pressable
						style={({ pressed }) => [styles.filters, pressed && styles.down]}
						onPress={() => setSheet(true)}
						accessibilityRole="button"
					>
						<Text style={styles.filtersTxt}>Filters</Text>
						{chips.length > 0 ? (
							<View style={styles.count}>
								<Text style={styles.countTxt}>{chips.length}</Text>
							</View>
						) : null}
					</Pressable>
				</View>
				{chips.length > 0 ? (
					<View style={styles.chips}>
						{chips.map((c) => (
							<Pressable
								key={c.key}
								style={styles.chip}
								onPress={() => setFilters(withoutChip(filters, c.key))}
								accessibilityRole="button"
								accessibilityLabel={`Remove ${c.label}`}
							>
								<Text style={styles.chipTxt}>{`${c.label}  ✕`}</Text>
							</Pressable>
						))}
					</View>
				) : null}
			</View>

			{homes === null ? (
				<ActivityIndicator style={styles.wait} color={colors.ink3} />
			) : face === "map" ? (
				<HomesMap
					homes={all}
					fitKey={`${JSON.stringify(filters)}|${query.trim()}`}
					ticked={tickedIds}
					full={n >= HOMES_MAX}
					onToggle={toggle}
					onList={() => setFace("list")}
				/>
			) : (
				<View style={styles.fill}>
					<SectionList
						sections={sections}
						keyExtractor={(h) => h.id}
						stickySectionHeadersEnabled={false}
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
						contentContainerStyle={[
							styles.body,
							{ paddingBottom: VIEW_SWITCH_HEIGHT + 40 },
						]}
						initialNumToRender={10}
						renderSectionHeader={({ section }) => (
							<Text style={styles.head}>{section.title}</Text>
						)}
						renderItem={({ item }) => (
							<HomeRow
								home={item}
								on={tickedIds.includes(item.id)}
								onPress={() => toggle(item)}
							/>
						)}
						ListHeaderComponent={
							found === "looking" ? (
								<ActivityIndicator style={styles.wait} color={colors.ink3} />
							) : found === "none" ? (
								<Text style={styles.none}>
									Percho has no home for sale at that address.
								</Text>
							) : null
						}
						ListEmptyComponent={
							found === null ? (
								<Text style={styles.none}>
									No homes for sale match. Try fewer filters.
								</Text>
							) : null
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
				{/* A client with the app, once something is ticked: in the app, or links. */}
				{n > 0 && id && hasApp ? (
					<SendWay inApp byLink={byLink} onByLink={setByLink} />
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

			<HomeFiltersSheet
				visible={sheet}
				filters={filters}
				onChange={setFilters}
				places={places}
				who={who}
				count={all.length}
				onClose={() => setSheet(false)}
			/>
		</View>
	);
}

function HomeRow({
	home,
	on,
	onPress,
}: { home: ClientHome; on: boolean; onPress: () => void }) {
	const w = homeWords(home);
	return (
		<Pressable
			style={({ pressed }) => [styles.row, pressed && styles.down]}
			onPress={onPress}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: on }}
		>
			{home.photo ? (
				<Image source={{ uri: home.photo }} style={styles.photo} />
			) : (
				<View style={styles.photo} />
			)}
			<View style={styles.text}>
				{w.price ? <Text style={styles.price}>{w.price}</Text> : null}
				{w.figures ? <Text style={styles.line}>{w.figures}</Text> : null}
				{w.where ? (
					<Text style={styles.line} numberOfLines={1}>
						{w.where}
					</Text>
				) : null}
				{w.courtesy ? (
					<Text style={styles.courtesy} numberOfLines={1}>
						{w.courtesy}
					</Text>
				) : null}
			</View>
			<Tick on={on} />
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	fill: { flex: 1 },
	top: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
	bar: { flexDirection: "row", gap: 8 },
	box: {
		...textStyles.body,
		flex: 1,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 23,
		minHeight: 46,
		paddingHorizontal: 16,
	},
	filters: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		minHeight: 46,
		borderRadius: 23,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 16,
	},
	filtersTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	count: {
		minWidth: 19,
		height: 19,
		borderRadius: 10,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 5,
	},
	countTxt: {
		...textStyles.note,
		fontWeight: "700",
		color: colors.onCard,
	},
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 10 },
	chip: {
		minHeight: 32,
		justifyContent: "center",
		borderRadius: radii.pill,
		backgroundColor: colors.surface2,
		paddingHorizontal: 12,
	},
	chipTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	body: { paddingHorizontal: 20 },
	wait: { marginTop: 22 },
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 22,
	},
	head: {
		...textStyles.footnote,
		color: colors.ink3,
		marginTop: 14,
		marginBottom: 2,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	down: { opacity: 0.7 },
	photo: {
		width: 76,
		height: 60,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	text: { flex: 1, minWidth: 0 },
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
