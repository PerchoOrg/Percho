/**
 * The steps of Send picks (phase894; drawn again in phase900, phase902 and
 * phase904 — owner's notes on the phone: Continue without counts; Saved picks
 * as cards that open or are used at once; a line on each community written
 * only when wanted; Preview and Send). Each draws
 * one question; `app/agent/picks/new.tsx` holds the answers (a draft that
 * saves itself) and moves between them.
 *
 *   1. Clients — a search box over the agent's clients, with a ＋ at
 *      its right end for one who is not among them (phase1128; owner: 「搜索框
 *      右侧加一个加号如何？少一个button」, 「1b」 off `/demos/picks-new-client-v1` —
 *      phase1117 had it as a row of its own under the box); the chosen ones
 *      ride under it as green chips.
 *   2. Communities — Search's own box, Filters and tags (phase1653) over the
 *      photographs of every community with a home that fits, each opened by a
 *      tap and ticked by its circle (phase1676; phase1127 had the tap tick it),
 *      or over the same ones on a map (phase1132); or Saved
 *      picks, from the button beside the title (each card opens its page, or
 *      "Use" takes it on to the name).
 *   3. Name — "Community picks for Lily & Tom (Suwanee, $500K – $750K)" until
 *      the agent types one — and each community's ready phrases, a tap away
 *      from a line on why it was picked.
 *   4. Message — a letter card; for several people, who gets theirs how
 *      (`StepSend.tsx`), each letter behind its client's name.
 *   Then the preview of what the client sees, with Share at its foot; then
 *   "Sent".
 */
import { type FinderFilters, groupsOn } from "@percho/shared/finder";
import { askingRange, findByHomes } from "@percho/shared/finder-homes";
import type { Lang } from "@percho/shared/lang";
import { PICKS_MAX, PICKS_REASON_MAX, placesWords } from "@percho/shared/picks";
import { useIsFocused } from "expo-router";
import {
	type ReactElement,
	type ReactNode,
	type RefObject,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	ActivityIndicator,
	FlatList,
	Image,
	Modal,
	Pressable,
	StyleSheet,
	Switch,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	type BringUp,
	useAboveKeyboard,
} from "../../../hooks/use-above-keyboard";
import type { PickPlaces } from "../../../hooks/use-pick-places";
import type { AgentCard, PickTile, SavedPicks } from "../../../lib/agent/api";
import { lookAtPlace } from "../../../lib/agent/look";
import { initials, pickTags } from "../../../lib/agent/picks";
import { meantClients } from "../../../lib/agent/several";
import { PICKS } from "../../../lib/agent/words";
import { coverCardUrl, coverWideUrl } from "../../../lib/api/base";
import { rangeShort } from "../../../lib/place/lines";
import {
	type Among,
	type Asked,
	homesSaid,
	placesLeft,
} from "../../../lib/search/among";
import { whereNamed } from "../../../lib/search/where-places";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { PhotoTile, PlaceTag } from "../../PlaceTile";
import { TAB_BAR_FONT, TAB_BAR_GLYPH } from "../../TabBarIconFont";
import { FilterBar, PlaceField } from "../../search/FilterBar";
import { PlacePage } from "../../search/PlacePage";
import { VIEW_SWITCH_HEIGHT, ViewSwitch } from "../../search/ViewSwitch";
import { ClientLanguage } from "./ClientLanguage";
import { type KeptMap, PicksMap } from "./PicksMap";
import { CoverTray, Question, type QuestionButton, Tick, ui } from "./flow-ui";

// ─── 1. Clients ─────────────────────────────────────────────────────────────

export type KnownClient = {
	name: string;
	/** They have the app and a conversation: picks reach them there. */
	inApp: boolean;
};

/** As many as one send takes. */
export const CLIENTS_MAX = 10;

/**
 * Several people are typed with commas between (phase1636; owner, 2026-12-31:
 * 「在发送的时候应该要提示，用逗号分开每个人，然后我们自动识别每个人的名字」): each
 * name is a chip as soon as its comma is there. The clients stand in two
 * groups, for how picks reach them: in the app, or by a link the agent sends
 * once. "Anyone with the link", a list for nobody in particular, stood over
 * them for a day (phase1647; owner, 2027-01-01: 「拿掉」): any link opens for
 * whoever has it, and that one only left out the names.
 */
export function StepClients({
	known,
	chosen,
	typed,
	onType,
	unsure,
	onAdd,
	onToggle,
	onSwap,
}: {
	known: readonly KnownClient[];
	chosen: readonly string[];
	/** What stands in the box. */
	typed: string;
	onType: (text: string) => void;
	/** Continue was tapped on a name that may be a client already known. */
	unsure: boolean;
	/** The name in the box, as a new client. */
	onAdd: () => void;
	/** Choose or drop a client. */
	onToggle: (name: string) => void;
	/** The name typed was this known client. */
	onSwap: (typed: string, known: string) => void;
}) {
	/** The ＋ was tapped on an empty box: it asks for the name. */
	const [naming, setNaming] = useState(false);
	const input = useRef<TextInput>(null);
	const q = typed.trim();
	const shown = q
		? known.filter((k) => k.name.toLowerCase().includes(q.toLowerCase()))
		: known;
	const isNew =
		q.length > 0 &&
		![...known.map((k) => k.name), ...chosen].some(
			(n) => n.toLowerCase() === q.toLowerCase(),
		);
	const noOne = isNew && shown.length === 0;
	const startNew = () => {
		setNaming(true);
		input.current?.focus();
	};
	const groups = [
		{
			title: "In the app",
			line: "Gets it in the app",
			of: shown.filter((k) => k.inApp),
		},
		{
			title: "By link",
			line: "You send the link once",
			of: shown.filter((k) => !k.inApp),
		},
	].filter((g) => g.of.length > 0);
	const full = chosen.length >= CLIENTS_MAX;
	return (
		<>
			<Question
				title="Who are these picks for?"
				line="Several people? Put a comma between their names. They share one list."
			/>
			<View style={s.search}>
				<SearchIcon />
				<TextInput
					ref={input}
					style={s.searchInput}
					value={typed}
					onChangeText={onType}
					onBlur={() => setNaming(false)}
					placeholder={naming ? "New client’s name" : "Client’s name"}
					placeholderTextColor={colors.ink3}
					autoCorrect={false}
					autoCapitalize="words"
					maxLength={400}
					returnKeyType="done"
					onSubmitEditing={isNew ? onAdd : undefined}
				/>
				{/* Pale while a client in the list may be the one meant; green
				    once nobody there has the name. */}
				{!q || isNew ? (
					<Pressable
						style={[s.plus, q.length > 0 && s.plusAdd, noOne && s.plusOn]}
						onPress={q ? onAdd : startNew}
						hitSlop={8}
						accessibilityRole="button"
						accessibilityLabel={
							q ? `Add ${q} as a new client` : "Add a new client"
						}
					>
						<Text style={[s.plusTxt, noOne && s.plusTxtOn]}>
							{q ? "Add" : "＋"}
						</Text>
					</Pressable>
				) : null}
			</View>
			{full ? (
				<Text style={s.noOne}>{CLIENTS_MAX} people at most in one send.</Text>
			) : unsure && isNew ? (
				<Text style={s.noOne}>
					“{q}” isn’t added yet. Tap Add for a new client, or the one below.
				</Text>
			) : noOne ? (
				<Text style={s.noOne}>No “{q}” yet. Tap Add for a new client.</Text>
			) : null}
			{chosen.length > 0 ? (
				<View style={s.chips}>
					{chosen.map((c) => (
						<Pressable
							key={c}
							style={s.chosen}
							onPress={() => onToggle(c)}
							accessibilityRole="button"
							accessibilityLabel={`${c}. Remove`}
						>
							<View style={s.chosenAvatar}>
								<Text style={s.chosenInitials}>{initials(c)}</Text>
							</View>
							<Text style={s.chosenTxt} numberOfLines={1}>
								{c}
							</Text>
							<Text style={s.chosenX}>✕</Text>
						</Pressable>
					))}
				</View>
			) : null}
			{meantClients(
				chosen,
				known.map((k) => k.name),
			).map((m) => (
				<View key={m.typed} style={s.meant}>
					<Text style={s.meantTxt}>
						Is {m.typed} your client {m.known}?
					</Text>
					<Pressable
						onPress={() => onSwap(m.typed, m.known)}
						hitSlop={10}
						accessibilityRole="button"
					>
						<Text style={s.meantGo}>Yes</Text>
					</Pressable>
				</View>
			))}
			{groups.map((g) => (
				<View key={g.title}>
					<Text style={ui.label}>{g.title}</Text>
					{g.of.map((k, i) => {
						const on = chosen.includes(k.name);
						return (
							<Pressable
								key={k.name}
								style={[ui.row, i === 0 && ui.rowFirst]}
								onPress={() => onToggle(k.name)}
								disabled={full && !on}
								accessibilityRole="checkbox"
								accessibilityState={{ checked: on, disabled: full && !on }}
							>
								<Tick on={on} blocked={full} />
								<View style={s.avatar}>
									<Text style={s.initials}>{initials(k.name)}</Text>
								</View>
								<View style={ui.rowText}>
									<Text style={ui.rowTitle} numberOfLines={1}>
										{k.name}
									</Text>
									<Text style={ui.rowSub}>{g.line}</Text>
								</View>
							</Pressable>
						);
					})}
				</View>
			))}
		</>
	);
}

// ─── 2. Communities ─────────────────────────────────────────────────────────

/** What is said of a community now: the prices asked there, how many of its homes fit, the drive. */
export interface PickSays {
	price?: string;
	foot?: string;
	minutes?: string;
}

/** A place on its photograph, as Search draws it, with a tick; a city's own film says so. */
function PickPhoto({
	place,
	says: { price, foot, minutes },
	on,
	blocked,
	onOpen,
	onPick,
}: {
	place: PickTile;
	says: PickSays;
	on: boolean;
	blocked: boolean;
	onOpen: () => void;
	onPick: () => void;
}) {
	const isCity = place.kind === "city";
	const where = isCity ? "City tour" : (minutes ?? cityOf(place));
	return (
		<PhotoTile
			style={s.tile}
			imageUrl={coverCardUrl(place.cover)}
			name={place.name}
			{...(price ? { price } : {})}
			small={where}
			{...(foot ? { foot } : {})}
			big={where}
			size="small"
			// Every tile here is a community: only a city says what it is.
			{...(isCity ? { corner: <PlaceTag word="City" /> } : {})}
			picked={on}
			pick={{ blocked, onPress: onPick }}
			onPress={onOpen}
			accessibilityLabel={[place.name, where, price, foot]
				.filter(Boolean)
				.join(", ")}
		/>
	);
}

const cityOf = (place: PickTile) => place.place.split(",")[0] ?? place.place;

/** The Map button floats this far above the foot of the list. */
const SWITCH_FOOT = 16;

type Row =
	| { key: string; kind: "bar" }
	| { key: string; kind: "wait" }
	| { key: string; kind: "note"; words: string }
	| { key: string; kind: "tiles"; tiles: PickTile[] };

/**
 * The communities that pass, on their photographs or on the map, each opened by
 * a tap and ticked by the circle on it (phase1676). What is over them is the
 * screen's: in Send picks the title and the box (`StepCommunities`), on the
 * page of communities and homes nothing (`app/agent/client-places.tsx`).
 */
export function CommunitiesFound({
	from: { tiles, failed, retry },
	among,
	filters,
	only,
	ticked,
	chosen,
	full,
	none = "No home for sale fits all of it. Take one off above.",
	head,
	bar,
	face,
	onFace,
	keptMap,
	onOpen,
	onToggle,
}: {
	from: Pick<PickPlaces, "tiles" | "failed" | "retry">;
	among: Among;
	filters: Asked;
	/** These alone, whatever passes. */
	only?: readonly PickTile[] | undefined;
	ticked: readonly string[];
	/** The ticked ones as tiles: the map draws them whatever the filters say. */
	chosen: readonly PickTile[];
	/** As many are ticked as can be. */
	full: boolean;
	/** What is said when none passes. */
	none?: string | undefined;
	/** Over the photographs, and gone with them as they scroll. */
	head?: ReactElement;
	/** Under that, and it stays; over the map too. */
	bar?: ReactNode;
	face: "list" | "map";
	onFace: (face: "list" | "map") => void;
	/** Where the map was, for coming back to it. */
	keptMap: RefObject<KeptMap | null>;
	onOpen: (place: PickTile) => void;
	onToggle: (id: string) => void;
}) {
	const { places, homes } = among;
	const narrowed = groupsOn(filters).length > 0 || Boolean(filters.listedDays);
	/** What passes, as tiles; null while that is not known. */
	const found = useMemo((): PickTile[] | null => {
		if (!tiles || places.length === 0) return null;
		const left = narrowed
			? placesLeft(among, filters)
			: findByHomes(places, homes ?? new Map(), filters);
		return left?.flatMap((f) => tiles.get(f.place.id) ?? []) ?? null;
	}, [tiles, among, places, homes, filters, narrowed]);
	const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

	const saysOf = (tile: PickTile): PickSays => {
		const place = byId.get(tile.id);
		if (tile.kind === "city" || !place)
			return tile.price ? { price: tile.price } : {};
		const asking = askingRange(homes?.get(tile.id)?.homes ?? []);
		const foot = homesSaid(among, place, filters);
		const work = filters.commute?.to;
		const drive = work && place.features.rush?.[work];
		return {
			...(asking ? { price: rangeShort(asking) } : {}),
			...(foot ? { foot } : {}),
			...(drive !== undefined ? { minutes: `${drive} min` } : {}),
		};
	};

	const note =
		found === null && failed
			? "The homes for sale didn’t load."
			: found?.length === 0
				? none
				: null;
	const waiting = found === null && !failed;
	const rows: Row[] = bar ? [{ key: "bar", kind: "bar" }] : [];
	const shown = only ?? found ?? [];
	if (!only && waiting) rows.push({ key: "wait", kind: "wait" });
	if (!only && note) rows.push({ key: "note", kind: "note", words: note });
	for (let i = 0; i < shown.length; i += 2) {
		const pair = shown.slice(i, i + 2);
		rows.push({ key: pair[0]?.id ?? String(i), kind: "tiles", tiles: pair });
	}

	return (
		<View style={s.list}>
			<FlatList
				style={s.list}
				accessibilityElementsHidden={face === "map"}
				contentContainerStyle={s.listBody}
				data={rows}
				// Every tile's tick, and the row over them, are drawn from here.
				extraData={{ filters, ticked, homes }}
				keyExtractor={(r) => r.key}
				ListHeaderComponent={head ?? null}
				// The header is 0; the row is the first of the data.
				stickyHeaderIndices={bar ? [head ? 1 : 0] : []}
				renderItem={({ item }) =>
					item.kind === "bar" ? (
						<>{bar}</>
					) : item.kind === "wait" ? (
						<ActivityIndicator style={s.wait} color={colors.ink3} />
					) : item.kind === "note" ? (
						<View style={s.noteBox}>
							<Text style={s.note}>{item.words}</Text>
							{found === null ? (
								<Pressable
									onPress={retry}
									hitSlop={12}
									accessibilityRole="button"
								>
									<Text style={s.retry}>Try again</Text>
								</Pressable>
							) : null}
						</View>
					) : (
						<View style={s.pair}>
							{item.tiles.map((p) => {
								const on = ticked.includes(p.id);
								return (
									<PickPhoto
										key={p.id}
										place={p}
										says={saysOf(p)}
										on={on}
										blocked={!on && full}
										onOpen={() => onOpen(p)}
										onPick={() => onToggle(p.id)}
									/>
								);
							})}
						</View>
					)
				}
			/>
			{face === "map" ? (
				// Over the photographs, which keep their place under it.
				<View style={s.mapFace}>
					{bar}
					<PicksMap
						places={found ?? []}
						asked={JSON.stringify(filters)}
						count={narrowed ? found?.length : undefined}
						chosen={chosen}
						full={full}
						saysOf={saysOf}
						note={note}
						waiting={waiting}
						kept={keptMap}
						onOpen={onOpen}
						onToggle={onToggle}
						onList={() => onFace("list")}
					/>
				</View>
			) : (
				<ViewSwitch
					to="map"
					bottom={SWITCH_FOOT}
					onPress={() => onFace("map")}
				/>
			)}
		</View>
	);
}

/**
 * Search's own box, Filters and tags over the photographs, by the same rule
 * (phase1653; owner, 2027-01-01: 「同样的这个逻辑还有这个流程会在 agent 的
 * community picks 那个地方也会用到」): what is set here means what it means on a
 * buyer's Search. The phone finds, and no tap waits on the server. A place, or
 * a community by its name, is chosen on the page the box opens. A community is
 * opened by a tap — a photograph, a card of the map, a name — and ticked by the
 * circle beside it (phase1676). The bar stays as the list scrolls, and over the
 * map that Search's Map button turns the photographs into (phase1132).
 */
export function StepCommunities({
	from,
	filters,
	onFilters,
	ticked,
	chosen,
	face,
	onFace,
	keptMap,
	onToggle,
	button,
}: {
	/** What is chosen from (`usePickPlaces`). */
	from: PickPlaces;
	filters: FinderFilters;
	onFilters: (patch: Partial<FinderFilters>) => void;
	ticked: readonly string[];
	/** The ticked ones as tiles. */
	chosen: readonly PickTile[];
	face: "list" | "map";
	onFace: (face: "list" | "map") => void;
	keptMap: RefObject<KeptMap | null>;
	onToggle: (id: string) => void;
	/** Beside the title: Send picks' way to the saved lists (phase1187). */
	button?: QuestionButton | undefined;
}) {
	const { tiles, places, offers, homes } = from;
	const insets = useSafeAreaInsets();
	/** The page of places, and what is typed on it. */
	const [placing, setPlacing] = useState(false);
	const [typed, setTyped] = useState("");
	const full = ticked.length >= PICKS_MAX;

	const among = useMemo(() => ({ places, homes }), [places, homes]);
	const named = useMemo(
		() =>
			placing
				? whereNamed(
						typed,
						offers,
						places.filter((p) => !p.level),
						homes,
					)
				: [],
		[placing, typed, offers, places, homes],
	);
	const putAway = () => {
		setPlacing(false);
		setTyped("");
	};
	// A page opened from the page of places is under it: that one steps aside.
	const focused = useIsFocused();
	const look = (place: PickTile) => {
		const on = ticked.includes(place.id);
		lookAtPlace(place, {
			on,
			...(full && !on ? { full: PICKS_MAX } : {}),
			toggle: () => onToggle(place.id),
		});
	};

	return (
		<View style={s.list}>
			<CommunitiesFound
				from={from}
				among={among}
				filters={filters}
				// A list from when the limit was ten: its own places alone, until
				// enough are taken out.
				only={chosen.length > PICKS_MAX ? chosen : undefined}
				ticked={ticked}
				chosen={chosen}
				full={full}
				head={
					<View style={s.listHead}>
						<Question
							title="Choose communities"
							line={`Pick up to ${PICKS_MAX}. Your client gets a video tour of each, with the homes for sale in your price range.`}
							button={button}
						/>
					</View>
				}
				bar={
					<View style={s.bar}>
						<FilterBar
							among={among}
							filters={filters}
							onChange={onFilters}
							onPlace={() => setPlacing(true)}
						/>
					</View>
				}
				face={face}
				onFace={onFace}
				keptMap={keptMap}
				onOpen={look}
				onToggle={onToggle}
			/>
			<Modal
				visible={placing && focused}
				animationType="fade"
				onRequestClose={putAway}
			>
				<View style={[s.places, { paddingTop: insets.top + 8 }]}>
					<PlaceField
						typed={typed}
						onType={setTyped}
						onBack={putAway}
						autoFocus={typed === ""}
					/>
					<PlacePage
						typed={typed}
						rows={named}
						among={among}
						filters={filters}
						onChange={(where) => {
							onFilters({ where });
							setTyped("");
						}}
						onCommunity={(row) => {
							const place = tiles?.get(row.id);
							if (place) look(place);
						}}
						pick={{ isOn: (id) => ticked.includes(id), full, onPick: onToggle }}
						onDone={putAway}
					/>
				</View>
			</Modal>
		</View>
	);
}

/** Lists sent before, from the "Saved picks" beside step 2's title (phase1187; in the bar since phase1127, a segment until then). */
export function StepSaved({
	saved,
	coverOf,
	onOpen,
	onUse,
}: {
	saved: readonly SavedPicks[] | null;
	/** A community's cover, for the strips. */
	coverOf: (id: string) => string | undefined;
	/** Its page: the communities, who it went to, edit. */
	onOpen: (id: string) => void;
	/** Straight into the draft, on to the name (owner: 「选择之后进入选名字阶段」). */
	onUse: (p: SavedPicks) => void;
}) {
	return (
		<>
			<Question
				title="Saved picks"
				line="Lists you sent before. Use one again for another client."
			/>
			{saved === null ? (
				<ActivityIndicator style={s.wait} color={colors.ink3} />
			) : (
				saved.map((p) => (
					<View key={p.id} style={s.savedCard}>
						<Pressable
							style={({ pressed }) => [s.savedBody, pressed && s.down]}
							onPress={() => onOpen(p.id)}
							accessibilityRole="button"
							accessibilityLabel={`${p.name}. See details`}
						>
							<Text style={ui.rowTitle} numberOfLines={2}>
								{p.name}
							</Text>
							<View style={s.strip}>
								{[...(p.cityIds ?? []), ...p.communityIds]
									.slice(0, 5)
									.map((id) => {
										const uri = coverOf(id);
										return uri ? (
											<Image
												resizeMethod="resize"
												key={id}
												source={{ uri }}
												style={s.stripCover}
											/>
										) : (
											<View key={id} style={s.stripCover} />
										);
									})}
								{p.communityIds.length + (p.cityIds?.length ?? 0) > 5 ? (
									<Text style={s.more}>
										+{p.communityIds.length + (p.cityIds?.length ?? 0) - 5}
									</Text>
								) : null}
							</View>
							<Text style={ui.rowSub}>
								{placesWords(p.communityIds.length, p.cityIds?.length ?? 0)}
								{p.sentTo > 0
									? ` · sent to ${p.sentTo} ${p.sentTo === 1 ? "client" : "clients"}`
									: ""}
								{" · Details ›"}
							</Text>
						</Pressable>
						<Pressable
							style={s.use}
							onPress={() => onUse(p)}
							accessibilityRole="button"
							accessibilityLabel={`Use ${p.name}`}
						>
							<Text style={s.useTxt}>Use</Text>
						</Pressable>
					</View>
				))
			)}
		</>
	);
}

/** The magnifier of the Search tab, at the size of the box's words. */
function SearchIcon() {
	return (
		<Text allowFontScaling={false} style={s.searchGlyph}>
			{TAB_BAR_GLYPH.search}
		</Text>
	);
}

/** The covers chosen so far and how many of five, over step 2's button once there is one. */
export function Tray({
	chosen,
	onToggle,
}: {
	chosen: readonly PickTile[];
	onToggle: (id: string) => void;
}) {
	const over = chosen.length - PICKS_MAX;
	return (
		<CoverTray
			covers={chosen.slice(0, 6).map((p) => ({
				id: p.id,
				name: p.name,
				uri: coverWideUrl(p.cover),
			}))}
			count={over > 0 ? `Take out ${over}` : `${chosen.length} of ${PICKS_MAX}`}
			onOpen={(id) => {
				const place = chosen.find((p) => p.id === id);
				if (place) lookAtPlace(place, { on: true, toggle: () => onToggle(id) });
			}}
		/>
	);
}

// ─── 3. Name ────────────────────────────────────────────────────────────────

/** Phrase a ready word the way a sentence starts. */
const asStart = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export function StepName({
	name,
	onName,
	chosen,
	reasons,
	onReason,
	bringUp,
}: {
	name: string;
	onName: (n: string) => void;
	chosen: readonly PickTile[];
	reasons: Readonly<Record<string, string>>;
	onReason: (id: string, text: string) => void;
	/** Brings the note being written up over the keyboard and the button on it. */
	bringUp: BringUp;
}) {
	/** Communities whose line is open for writing (owner: 「需要写再出现」). */
	const [open, setOpen] = useState<readonly string[]>([]);
	return (
		<>
			{/* The name alone, drawn from the clients and conditions and open to
			    typing (owner: 「remove "name these picks", just use the default
			    one but make it editable」). */}
			<View style={[ui.field, s.nameField]}>
				<TextInput
					style={[ui.fieldInput, s.bigInput]}
					value={name}
					onChangeText={onName}
					placeholder="For Lily & Tom · Suwanee under $750K"
					placeholderTextColor={colors.ink3}
					multiline
					maxLength={120}
				/>
			</View>
			<Text style={s.help}>
				Only you see this name. Use it to send the same picks to another client.
			</Text>
			{chosen.map((p) => {
				const text = reasons[p.id] ?? "";
				const writing = open.includes(p.id) || text.length > 0;
				// Ready phrases from the card's own figures, always in view (owner:
				// 「add a line不要隐藏三个数字」); a tap starts the line.
				const ready = pickTags(p);
				return (
					<View key={p.id} style={s.why}>
						<View style={s.whyHead}>
							<Image
								resizeMethod="resize"
								source={{ uri: coverWideUrl(p.cover) }}
								style={s.whyCover}
							/>
							<Text style={[ui.rowTitle, s.whyName]} numberOfLines={1}>
								{p.name}
							</Text>
						</View>
						<View style={s.ready}>
							{ready.map((w) => {
								const used = text.toLowerCase().includes(w.toLowerCase());
								return (
									<Pressable
										key={w}
										style={[s.readyChip, used && s.readyOn]}
										onPress={() =>
											onReason(
												p.id,
												used
													? text
													: text.trim()
														? `${text.trim()}, ${w}`
														: asStart(w),
											)
										}
										accessibilityRole="button"
									>
										<Text style={[s.readyTxt, used && s.readyTxtOn]}>{w}</Text>
									</Pressable>
								);
							})}
							{!writing ? (
								<Pressable
									style={[s.readyChip, s.addChip]}
									onPress={() => setOpen((o) => [...o, p.id])}
									accessibilityRole="button"
									accessibilityLabel={`Add your note on ${p.name}`}
								>
									<Text style={s.addLine}>＋ Agent note</Text>
								</Pressable>
							) : null}
						</View>
						{writing ? (
							<NoteField
								text={text}
								onText={(t) => onReason(p.id, t)}
								bringUp={bringUp}
							/>
						) : null}
					</View>
				);
			})}
		</>
	);
}

/** The agent's own line on a place. */
function NoteField({
	text,
	onText,
	bringUp,
}: {
	text: string;
	onText: (text: string) => void;
	bringUp: BringUp;
}) {
	const [writing, setWriting] = useState(false);
	const box = useAboveKeyboard(writing, bringUp);
	return (
		<View {...box}>
			<TextInput
				style={s.reason}
				value={text}
				onChangeText={onText}
				onFocus={() => setWriting(true)}
				onBlur={() => setWriting(false)}
				placeholder="Your note on why you picked it"
				placeholderTextColor={colors.ink3}
				multiline
				autoFocus={text.length === 0}
				maxLength={PICKS_REASON_MAX}
			/>
		</View>
	);
}

// ─── 4. Message ─────────────────────────────────────────────────────────────

export type Letter = { title: string; note: string };

function Face({ agent, size }: { agent: AgentCard | null; size: number }) {
	return agent?.photoUrl ? (
		<Image
			resizeMethod="resize"
			source={{ uri: agent.photoUrl }}
			style={{
				width: size,
				height: size,
				borderRadius: size / 2,
				backgroundColor: colors.surface2,
			}}
		/>
	) : (
		<View
			style={[
				s.faceEmpty,
				{ width: size, height: size, borderRadius: size / 2 },
			]}
		>
			<Text style={s.chosenInitials}>{agent ? initials(agent.name) : ""}</Text>
		</View>
	);
}

/** The letter of one client. */
export function StepMessage({
	agent,
	title,
	letter,
	onLetter,
	lang,
	onLang,
	watchNew,
	onWatchNew,
}: {
	agent: AgentCard | null;
	title: string;
	letter: Letter;
	onLetter: (patch: Partial<Letter>) => void;
	lang: Lang;
	onLang: (lang: Lang) => void;
	watchNew: boolean;
	/** None where it is asked once for several people (phase1636). */
	onWatchNew?: ((on: boolean) => void) | undefined;
}) {
	return (
		<>
			<Question title={title} />
			<ClientLanguage value={lang} onChange={onLang} />
			<View style={s.letter}>
				<Face agent={agent} size={44} />
				<TextInput
					style={s.letterTitle}
					value={letter.title}
					onChangeText={(t) => onLetter({ title: t })}
					multiline
					maxLength={120}
					accessibilityLabel="Title"
				/>
				<TextInput
					style={s.letterNote}
					value={letter.note}
					onChangeText={(t) => onLetter({ note: t })}
					multiline
					maxLength={1000}
					accessibilityLabel="Note"
				/>
			</View>
			{onWatchNew ? <WatchNew value={watchNew} onChange={onWatchNew} /> : null}
		</>
	);
}

/** Whether new homes there are watched for. */
export function WatchNew({
	value,
	onChange,
}: { value: boolean; onChange: (on: boolean) => void }) {
	return (
		<View style={s.switchRow}>
			<View style={ui.rowText}>
				<Text style={ui.rowTitle}>{PICKS.watch}</Text>
				<Text style={ui.rowSub}>{PICKS.watchLine}</Text>
			</View>
			<Switch
				value={value}
				onValueChange={onChange}
				trackColor={{ true: colors.accent, false: colors.border }}
			/>
		</View>
	);
}

const s = StyleSheet.create({
	search: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		height: 46,
	},
	searchGlyph: {
		fontFamily: TAB_BAR_FONT,
		fontSize: 19,
		lineHeight: 22,
		color: colors.ink2,
	},
	/**
	 * As tall as its box (phase1185): left to its own height with no padding, the
	 * field was one line of type exactly, and iOS cut the tails of "y" and "g"
	 * off at its foot (owner: 「搜索框里的字下半部分被截断了」). A field with room
	 * sets its line in the middle.
	 */
	searchInput: {
		...textStyles.body,
		color: colors.ink,
		flex: 1,
		alignSelf: "stretch",
		paddingVertical: 0,
	},
	/** In the box's right end, as far from its edges all round. */
	plus: {
		width: 34,
		height: 34,
		borderRadius: 10,
		marginRight: -8,
		backgroundColor: explore.posBg,
		alignItems: "center",
		justifyContent: "center",
	},
	plusAdd: { width: "auto", paddingHorizontal: 14 },
	plusOn: { backgroundColor: colors.accent },
	plusTxt: { ...textStyles.headline, fontSize: 16, color: colors.accent },
	plusTxtOn: { color: colors.onCard },
	noOne: { ...textStyles.footnote, color: colors.ink2, marginTop: 8 },
	meant: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		marginTop: 10,
	},
	meantTxt: { ...textStyles.footnote, color: colors.ink2, flexShrink: 1 },
	meantGo: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.accent,
	},
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
	chosen: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		backgroundColor: colors.accent,
		borderRadius: radii.pill,
		paddingLeft: 4,
		paddingRight: 10,
		height: 32,
		maxWidth: "100%",
	},
	chosenAvatar: {
		width: 24,
		height: 24,
		borderRadius: 12,
		backgroundColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	chosenInitials: {
		...textStyles.caption,
		fontSize: 10,
		color: colors.accent,
		fontWeight: "700",
	},
	chosenTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
		flexShrink: 1,
	},
	chosenX: { color: colors.onCard, fontSize: 12, opacity: 0.85 },
	avatar: {
		width: 36,
		height: 36,
		borderRadius: 18,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: { ...textStyles.footnote, fontWeight: "700", color: colors.accent },
	down: { opacity: 0.85 },
	savedCard: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile + 2,
		padding: 12,
		marginBottom: 10,
	},
	savedBody: { flex: 1, minWidth: 0, gap: 8 },
	use: {
		backgroundColor: colors.accent,
		borderRadius: radii.pill,
		paddingHorizontal: 16,
		height: 34,
		justifyContent: "center",
	},
	useTxt: { ...textStyles.footnote, fontWeight: "700", color: colors.onCard },
	strip: { flexDirection: "row", alignItems: "center", gap: 6 },
	stripCover: {
		width: 36,
		height: 36,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
	more: { ...textStyles.footnote, color: colors.ink3, marginLeft: 2 },
	wait: { marginTop: 24 },
	list: { flex: 1 },
	// The last row clears the Map button floating over it.
	listBody: { paddingBottom: SWITCH_FOOT * 2 + VIEW_SWITCH_HEIGHT },
	mapFace: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg },
	listHead: { paddingHorizontal: 20 },
	// The bar keeps Search's own margins.
	bar: { backgroundColor: colors.bg, paddingTop: 6, paddingBottom: 12 },
	places: { flex: 1, backgroundColor: colors.surface },
	noteBox: { alignItems: "center", gap: 10, paddingVertical: 20 },
	note: {
		...textStyles.footnote,
		fontSize: 15,
		color: colors.ink2,
		textAlign: "center",
		paddingHorizontal: 20,
	},
	retry: {
		...textStyles.footnote,
		fontSize: 15,
		fontWeight: "600",
		color: colors.accent,
	},
	pair: {
		flexDirection: "row",
		gap: 10,
		paddingHorizontal: 20,
		paddingBottom: 10,
	},
	tile: { flex: 1, maxWidth: "50%" },
	bigInput: {
		...textStyles.title2,
		fontSize: 20,
		lineHeight: 26,
		color: colors.ink,
	},
	help: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: -2,
		marginHorizontal: 2,
		marginBottom: 16,
	},
	nameField: { marginTop: 14 },
	why: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile + 2,
		padding: 12,
		marginBottom: 10,
	},
	whyHead: { flexDirection: "row", alignItems: "center", gap: 10 },
	whyCover: {
		width: 34,
		height: 34,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
	whyName: { flex: 1, minWidth: 0 },
	addLine: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "700",
		color: colors.accent,
	},
	addChip: { borderStyle: "dashed", borderColor: colors.accent },
	ready: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
	readyChip: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radii.pill,
		paddingHorizontal: 10,
		height: 28,
		justifyContent: "center",
	},
	readyOn: { borderColor: colors.accent, backgroundColor: explore.posBg },
	readyTxt: { ...textStyles.footnote, fontSize: 12.5, color: colors.ink2 },
	readyTxtOn: { color: colors.accent, fontWeight: "600" },
	reason: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		paddingHorizontal: 11,
		paddingTop: 9,
		paddingBottom: 9,
		marginTop: 8,
		minHeight: 40,
	},
	faceEmpty: {
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	letter: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile + 4,
		padding: 16,
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.06,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 2 },
	},
	letterTitle: {
		...textStyles.headline,
		fontSize: 18,
		lineHeight: 24,
		color: colors.ink,
		marginTop: 10,
		paddingBottom: 8,
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
		borderStyle: "dashed",
	},
	letterNote: {
		...textStyles.body,
		fontSize: 15,
		lineHeight: 22,
		color: colors.ink,
		marginTop: 10,
		minHeight: 150,
		textAlignVertical: "top",
	},
	switchRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 14,
		marginTop: 4,
	},
});
