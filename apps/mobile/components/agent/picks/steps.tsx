/**
 * The steps of Send picks (phase894; drawn again in phase900, phase902 and
 * phase904 — owner's notes on the phone: Continue without counts; Saved picks
 * as cards that open or are used at once; a line on each community written
 * only when wanted; Preview and Send). Each draws
 * one question; `app/agent/picks/new.tsx` holds the answers (a draft that
 * saves itself) and moves between them.
 *
 *   1. Clients — a search box over the clients sent to before, with a ＋ at
 *      its right end for one who is not among them (phase1128; owner: 「搜索框
 *      右侧加一个加号如何？少一个button」, 「1b」 off `/demos/picks-new-client-v1` —
 *      phase1117 had it as a row of its own under the box); the chosen ones
 *      ride under it as green chips.
 *   2. Communities — a search by name or city and one Filters button over the
 *      photographs of every community that passes, each ticked by a tap
 *      (phase1127), or over the same ones on a map (phase1132); or Saved picks, from the bar (each card opens its page, or
 *      "Use" takes it on to the name).
 *   3. Name — "Community picks for Lily & Tom (Suwanee, $500K – $750K)" until
 *      the agent types one — and each community's ready phrases, a tap away
 *      from a line on why it was picked.
 *   4. Message — a letter card per client.
 *   Then the preview of what the client sees, with Share at its foot; then
 *   "Sent".
 */
import {
	type FinderFilters,
	filtersCount,
	filtersLine,
} from "@percho/shared/finder";
import type { Lang } from "@percho/shared/lang";
import { PICKS_MAX, PICKS_REASON_MAX, placesWords } from "@percho/shared/picks";
import { type RefObject, useRef, useState } from "react";
import {
	ActivityIndicator,
	FlatList,
	Image,
	Pressable,
	StyleSheet,
	Switch,
	Text,
	TextInput,
	View,
} from "react-native";
import type { AgentCard, PickTile, SavedPicks } from "../../../lib/agent/api";
import { ago, initials, pickTags } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { coverCardUrl } from "../../../lib/api/base";
import { rangeShort } from "../../../lib/place/lines";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { PhotoTile, PlaceTag } from "../../PlaceTile";
import { TAB_BAR_FONT, TAB_BAR_GLYPH } from "../../TabBarIconFont";
import { VIEW_SWITCH_HEIGHT, ViewSwitch } from "../../search/ViewSwitch";
import { ClientLanguage } from "./ClientLanguage";
import { type KeptMap, PicksMap } from "./PicksMap";
import { Question, Tick, ui } from "./flow-ui";

// ─── 1. Clients ─────────────────────────────────────────────────────────────

export type KnownClient = { name: string; last: string };

export function StepClients({
	known,
	chosen,
	onToggle,
}: {
	known: readonly KnownClient[];
	chosen: readonly string[];
	/** Choose or drop a client; a new name is added by choosing it. */
	onToggle: (name: string) => void;
}) {
	const [query, setQuery] = useState("");
	/** The ＋ was tapped on an empty box: it asks for the name. */
	const [naming, setNaming] = useState(false);
	const input = useRef<TextInput>(null);
	const q = query.trim();
	const shown = q
		? known.filter((k) => k.name.toLowerCase().includes(q.toLowerCase()))
		: known;
	const isNew =
		q.length > 0 &&
		![...known.map((k) => k.name), ...chosen].some(
			(n) => n.toLowerCase() === q.toLowerCase(),
		);
	const noOne = isNew && shown.length === 0;
	const add = () => {
		if (!isNew) return;
		onToggle(q);
		setQuery("");
	};
	const startNew = () => {
		setNaming(true);
		input.current?.focus();
	};
	return (
		<>
			<Question
				title="Who are these picks for?"
				line="Pick one or more. Each gets their own link, so you see what each person likes."
			/>
			<View style={s.search}>
				<SearchIcon />
				<TextInput
					ref={input}
					style={s.searchInput}
					value={query}
					onChangeText={setQuery}
					onBlur={() => setNaming(false)}
					placeholder={naming ? "New client’s name" : "Client’s name"}
					placeholderTextColor={colors.ink3}
					autoCorrect={false}
					maxLength={80}
					returnKeyType="done"
					onSubmitEditing={add}
				/>
				{/* Pale while a client in the list may be the one meant; green
				    once nobody there has the name. */}
				{!q || isNew ? (
					<Pressable
						style={[s.plus, q.length > 0 && s.plusAdd, noOne && s.plusOn]}
						onPress={q ? add : startNew}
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
			{noOne ? (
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
			{shown.length > 0 ? (
				<>
					<Text style={ui.label}>{q ? "Clients" : "Recent clients"}</Text>
					{shown.map((k, i) => (
						<Pressable
							key={k.name}
							style={[ui.row, i === 0 && ui.rowFirst]}
							onPress={() => onToggle(k.name)}
							accessibilityRole="checkbox"
							accessibilityState={{ checked: chosen.includes(k.name) }}
						>
							<Tick on={chosen.includes(k.name)} />
							<View style={s.avatar}>
								<Text style={s.initials}>{initials(k.name)}</Text>
							</View>
							<View style={ui.rowText}>
								<Text style={ui.rowTitle} numberOfLines={1}>
									{k.name}
								</Text>
								<Text style={ui.rowSub}>Last picks {ago(k.last)}</Text>
							</View>
						</Pressable>
					))}
				</>
			) : null}
		</>
	);
}

// ─── 2. Communities ─────────────────────────────────────────────────────────

/** "3 homes for sale" — the ones a client would see: in the price range, as large as was asked. */
const homesWords = (n: number) =>
	n === 0 ? "None for sale now" : `${n} ${n === 1 ? "home" : "homes"} for sale`;

/** A place on its photograph, as Search draws it, with a tick; a city's own film says so. */
function PickPhoto({
	place,
	rush,
	close,
	on,
	blocked,
	onPress,
}: {
	place: PickTile;
	/** Rush-hour minutes to the place of work chosen, in the city's stead. */
	rush: number | undefined;
	/** Shown for coming close: its homes were not held to the filters, so they are not counted. */
	close: boolean;
	on: boolean;
	blocked: boolean;
	onPress: () => void;
}) {
	const isCity = place.kind === "city";
	const price = place.priceRange ? rangeShort(place.priceRange) : place.price;
	const where = isCity
		? "City tour"
		: rush !== undefined
			? `${rush} min`
			: cityOf(place);
	const homes = isCity || close ? null : homesWords(place.homes);
	return (
		<PhotoTile
			style={s.tile}
			imageUrl={coverCardUrl(place.cover)}
			name={place.name}
			{...(price ? { price } : {})}
			small={where}
			{...(homes ? { foot: homes } : {})}
			big={where}
			size="small"
			// Every tile here is a community: only a city says what it is.
			{...(isCity ? { corner: <PlaceTag word="City" /> } : {})}
			picked={on}
			dim={blocked}
			onPress={onPress}
			accessibilityLabel={[place.name, where, price, homes]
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
 * One row over the photographs (phase1127; owner, 2026-12-21, on Search's box
 * and four buttons here: 「感觉按钮太多 能不能搜索框和filter放在一行？」, then ①
 * off `/demos/picks-filter-v2`): a box that finds by community or city, and
 * one Filters button that opens Search's conditions as a single sheet. What is
 * set is a line of words under it. The row stays as the list scrolls, and over
 * the map that Search's Map button turns the photographs into (phase1132).
 */
export function StepCommunities({
	filters,
	onFilters,
	onClear,
	found,
	near,
	cities,
	allCities,
	finding,
	rushOf,
	ticked,
	chosen,
	face,
	onFace,
	keptMap,
	onToggle,
}: {
	filters: FinderFilters;
	onFilters: () => void;
	onClear: () => void;
	/** The communities that pass; null until the server first answers. */
	found: readonly PickTile[] | null;
	/** When none does: those that miss one thing. */
	near: readonly PickTile[];
	/** The filmed cities named in the filters (phase916): a city's own film is a pick. */
	cities: readonly PickTile[];
	/** Every filmed city, for one typed by name. */
	allCities: readonly PickTile[];
	finding: boolean;
	rushOf: (id: string) => number | undefined;
	ticked: readonly string[];
	/** The ticked ones as tiles: the map draws them whatever the filters say. */
	chosen: readonly PickTile[];
	face: "list" | "map";
	onFace: (face: "list" | "map") => void;
	/** Where the map was, for coming back to it. */
	keptMap: RefObject<KeptMap | null>;
	onToggle: (id: string) => void;
}) {
	const [query, setQuery] = useState("");
	/** The box has the keyboard, and the foot with it: the Map button stands aside. */
	const [typing, setTyping] = useState(false);
	const q = query.trim().toLowerCase();
	const set = filtersCount(filters);
	const full = ticked.length >= PICKS_MAX;
	const none = found?.length === 0;
	const inCities = q
		? allCities.filter(
				(c) => q.length > 2 && c.name.toLowerCase().startsWith(q),
			)
		: cities;
	const inPlaces = (none ? near : (found ?? [])).filter(
		(p) =>
			!q ||
			p.name.toLowerCase().includes(q) ||
			cityOf(p).toLowerCase().startsWith(q),
	);
	const waiting = found === null || (finding && found.length === 0);
	const note =
		!waiting && found.length === 0
			? near.length > 0
				? "Nothing matches all of it. Close:"
				: "Nothing matches."
			: !waiting && q && inCities.length + inPlaces.length === 0
				? set > 0
					? "Nothing by that name with these filters."
					: "No community or city by that name has a tour yet."
				: null;
	const rows: Row[] = [{ key: "bar", kind: "bar" }];
	if (waiting) rows.push({ key: "wait", kind: "wait" });
	const pairs = (list: readonly PickTile[]) => {
		for (let i = 0; i < list.length; i += 2) {
			const tiles = list.slice(i, i + 2);
			rows.push({ key: tiles[0]?.id ?? String(i), kind: "tiles", tiles });
		}
	};
	// "Close:" is said of the communities, so a named city's film stands over it.
	if (note) {
		pairs(inCities);
		rows.push({ key: "note", kind: "note", words: note });
		pairs(inPlaces);
	} else pairs([...inCities, ...inPlaces]);

	const bar = (
		<View style={s.bar}>
			<View style={s.barRow}>
				<View style={[s.search, s.barBox]}>
					<SearchIcon />
					<TextInput
						style={s.searchInput}
						value={query}
						onChangeText={setQuery}
						onFocus={() => setTyping(true)}
						onBlur={() => setTyping(false)}
						placeholder="City or community"
						placeholderTextColor={colors.ink3}
						autoCorrect={false}
						returnKeyType="done"
						clearButtonMode="while-editing"
					/>
				</View>
				<Pressable
					style={({ pressed }) => [
						s.filters,
						set > 0 && s.filtersOn,
						pressed && s.down,
					]}
					onPress={onFilters}
					accessibilityRole="button"
					accessibilityLabel={set > 0 ? `Filters, ${set} on` : "Filters"}
				>
					<Text
						allowFontScaling={false}
						style={[s.searchGlyph, s.filtersTxt, set > 0 && s.filtersTxtOn]}
					>
						{TAB_BAR_GLYPH.you}
					</Text>
					<Text style={[s.filtersWord, set > 0 && s.filtersTxtOn]}>
						{set > 0 ? `Filters · ${set}` : "Filters"}
					</Text>
				</Pressable>
			</View>
			{set > 0 ? (
				<View style={s.barLine}>
					<Text style={s.barSet} numberOfLines={1} onPress={onFilters}>
						{filtersLine(filters)}
					</Text>
					<Pressable onPress={onClear} hitSlop={10} accessibilityRole="button">
						<Text style={s.barClear}>Clear</Text>
					</Pressable>
				</View>
			) : null}
		</View>
	);

	return (
		<View style={s.list}>
			<FlatList
				style={s.list}
				accessibilityElementsHidden={face === "map"}
				contentContainerStyle={s.listBody}
				data={rows}
				// Every tile's tick, and the row over them, are drawn from here.
				extraData={{ query, filters, ticked }}
				keyExtractor={(r) => r.key}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
				ListHeaderComponent={
					<View style={s.listHead}>
						<Question
							title="Choose communities"
							line={`Pick up to ${PICKS_MAX}. Your client gets a video tour of each, with the homes for sale in your price range.`}
						/>
					</View>
				}
				// The header is 0; the row is the first of the data.
				stickyHeaderIndices={[1]}
				renderItem={({ item }) =>
					item.kind === "bar" ? (
						bar
					) : item.kind === "wait" ? (
						<ActivityIndicator style={s.wait} color={colors.ink3} />
					) : item.kind === "note" ? (
						<Text style={s.note}>{item.words}</Text>
					) : (
						<View style={s.pair}>
							{item.tiles.map((p) => {
								const on = ticked.includes(p.id);
								return (
									<PickPhoto
										key={p.id}
										place={p}
										rush={rushOf(p.id)}
										close={none}
										on={on}
										blocked={!on && full}
										onPress={() => onToggle(p.id)}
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
						places={inPlaces}
						chosen={chosen}
						full={full}
						homesWords={(p) => (none ? null : homesWords(p.homes))}
						note={
							note ??
							(inPlaces.length === 0
								? "No community with a tour here yet."
								: null)
						}
						waiting={waiting}
						kept={keptMap}
						onToggle={onToggle}
						onList={() => onFace("list")}
					/>
				</View>
			) : typing ? null : (
				<ViewSwitch
					to="map"
					bottom={SWITCH_FOOT}
					onPress={() => onFace("map")}
				/>
			)}
		</View>
	);
}

/** Lists sent before, from the bar's "Saved picks" (phase1127; a segment until then). */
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
											<Image key={id} source={{ uri }} style={s.stripCover} />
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

/** The covers chosen so far and how many of ten, over step 2's button once there is one. */
export function Tray({ chosen }: { chosen: readonly PickTile[] }) {
	return (
		<View style={s.tray}>
			<View style={s.trayCovers}>
				{chosen.slice(0, 7).map((p) => (
					<Image key={p.id} source={{ uri: p.cover }} style={s.trayCover} />
				))}
			</View>
			<Text style={s.trayCount}>
				{chosen.length} of {PICKS_MAX}
			</Text>
		</View>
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
}: {
	name: string;
	onName: (n: string) => void;
	chosen: readonly PickTile[];
	reasons: Readonly<Record<string, string>>;
	onReason: (id: string, text: string) => void;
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
							<Image source={{ uri: p.cover }} style={s.whyCover} />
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
							<TextInput
								style={s.reason}
								value={text}
								onChangeText={(t) => onReason(p.id, t)}
								placeholder="Your note on why you picked it"
								placeholderTextColor={colors.ink3}
								multiline
								autoFocus={text.length === 0}
								maxLength={PICKS_REASON_MAX}
							/>
						) : null}
					</View>
				);
			})}
		</>
	);
}

// ─── 4. Message ─────────────────────────────────────────────────────────────

export type Letter = { title: string; note: string };

/** The clients as chips to switch between, on the message. */
export function ClientSwitch({
	clients,
	active,
	onActive,
	sent,
	greeting,
}: {
	clients: readonly string[];
	active: number;
	onActive: (i: number) => void;
	sent: readonly string[];
	greeting: (client: string) => string;
}) {
	if (clients.length < 2) return null;
	return (
		<View style={s.who}>
			{clients.map((c, i) => (
				<Pressable
					key={c}
					style={[s.whoItem, i === active && s.whoOn]}
					onPress={() => onActive(i)}
					accessibilityRole="tab"
					accessibilityState={{ selected: i === active }}
				>
					<View style={s.whoAvatar}>
						<Text style={s.chosenInitials}>
							{sent.includes(c) ? "✓" : initials(c)}
						</Text>
					</View>
					<Text
						style={[s.whoTxt, i === active && s.whoTxtOn]}
						numberOfLines={1}
					>
						{greeting(c)}
					</Text>
				</Pressable>
			))}
		</View>
	);
}

function Face({ agent, size }: { agent: AgentCard | null; size: number }) {
	return agent?.photoUrl ? (
		<Image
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

export function StepMessage({
	agent,
	clients,
	active,
	onActive,
	letters,
	onLetter,
	langOf,
	onLang,
	sent,
	watchNew,
	onWatchNew,
	greeting,
	inApp,
	byLink,
	onByLink,
}: {
	agent: AgentCard | null;
	clients: readonly string[];
	active: number;
	onActive: (i: number) => void;
	letters: Readonly<Record<string, Letter>>;
	onLetter: (client: string, patch: Partial<Letter>) => void;
	langOf: (client: string) => Lang;
	onLang: (client: string, lang: Lang) => void;
	sent: readonly string[];
	watchNew: boolean;
	onWatchNew: (on: boolean) => void;
	/** "Lily & Tom" for "Lily & Tom Chen". */
	greeting: (client: string) => string;
	/** The client it is being written to has the app. */
	inApp: boolean;
	/** For one who has: sent as a link all the same. */
	byLink: boolean;
	onByLink: (byLink: boolean) => void;
}) {
	const client = clients[active] ?? clients[0] ?? "";
	const letter = letters[client] ?? { title: "", note: "" };
	return (
		<>
			<Question title={`Write to ${greeting(client)}`} />
			<ClientSwitch
				clients={clients}
				active={active}
				onActive={onActive}
				sent={sent}
				greeting={greeting}
			/>
			<ClientLanguage
				value={langOf(client)}
				onChange={(lang) => onLang(client, lang)}
			/>
			<SendWay
				who={greeting(client)}
				inApp={inApp}
				byLink={byLink}
				onByLink={onByLink}
			/>
			<View style={s.letter}>
				<Face agent={agent} size={44} />
				<TextInput
					style={s.letterTitle}
					value={letter.title}
					onChangeText={(t) => onLetter(client, { title: t })}
					multiline
					maxLength={120}
					accessibilityLabel="Title"
				/>
				<TextInput
					style={s.letterNote}
					value={letter.note}
					onChangeText={(t) => onLetter(client, { note: t })}
					multiline
					maxLength={1000}
					accessibilityLabel="Note"
				/>
			</View>
			<View style={s.switchRow}>
				<View style={ui.rowText}>
					<Text style={ui.rowTitle}>{PICKS.watch}</Text>
					<Text style={ui.rowSub}>{PICKS.watchLine}</Text>
				</View>
				<Switch
					value={watchNew}
					onValueChange={onWatchNew}
					trackColor={{ true: colors.accent, false: colors.border }}
				/>
			</View>
		</>
	);
}

/**
 * How the list gets to the client, said before it is sent (phase1177; owner,
 * 2026-12-23, of "Send link" and "Send" on this step: 「send的时候有点confuse到底
 * 是send 网页链接还是in app message」, then of `/demos/client-chat-v3`: 「没有app
 * 默认发链接 同时in app message 也会发一条记录 如果之后注册登陆可以看到」, 「有app
 * 默认发站内 同时给选项可以发送网页链接」).
 *
 * A client with no account can only be sent a link, which the agent passes on;
 * the list stands in their conversation all the same, and is the client's
 * there once they sign in and open it. A client with the app is sent it in the
 * conversation unless the agent would sooner pass a link on.
 */
function SendWay({
	who,
	inApp,
	byLink,
	onByLink,
}: {
	who: string;
	inApp: boolean;
	byLink: boolean;
	onByLink: (byLink: boolean) => void;
}) {
	if (!inApp)
		return (
			<View style={s.way}>
				<Text style={s.wayTitle}>A link you send yourself</Text>
				<Text style={s.waySub}>
					{`${who} will get this as a web link: share it by text, WeChat or email. It stays in your conversation too, for when they have the app.`}
				</Text>
			</View>
		);
	const row = (link: boolean, title: string, sub: string) => (
		<Pressable
			style={[s.wayRow, link && s.wayRule]}
			onPress={() => onByLink(link)}
			accessibilityRole="radio"
			accessibilityState={{ checked: byLink === link }}
		>
			<View style={[s.radio, byLink === link && s.radioOn]} />
			<View style={ui.rowText}>
				<Text style={s.wayRowTitle}>{title}</Text>
				<Text style={ui.rowSub}>{sub}</Text>
			</View>
		</Pressable>
	);
	return (
		<View style={s.ways}>
			{row(false, "In the app", "Into your conversation, with a notification")}
			{row(true, "A link I send myself", "By text, WeChat or email")}
		</View>
	);
}

const s = StyleSheet.create({
	way: {
		borderRadius: radii.tile,
		backgroundColor: explore.posBg,
		paddingHorizontal: 14,
		paddingVertical: 11,
		marginBottom: 12,
	},
	wayTitle: { ...textStyles.headline, fontSize: 16, color: explore.posInk },
	waySub: { ...textStyles.footnote, color: colors.ink, marginTop: 2 },
	ways: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radii.tile,
		marginBottom: 12,
	},
	wayRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: 14,
		paddingVertical: 11,
	},
	wayRule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	wayRowTitle: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	radio: {
		width: 22,
		height: 22,
		borderRadius: 11,
		borderWidth: 2,
		borderColor: colors.border,
	},
	radioOn: { borderWidth: 7, borderColor: colors.accent },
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
	searchInput: {
		...textStyles.body,
		color: colors.ink,
		flex: 1,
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
	bar: {
		backgroundColor: colors.bg,
		paddingHorizontal: 20,
		paddingTop: 6,
		paddingBottom: 12,
	},
	barRow: { flexDirection: "row", gap: 8 },
	barBox: { flex: 1, minWidth: 0 },
	filters: {
		flexDirection: "row",
		alignItems: "center",
		gap: 7,
		height: 46,
		paddingHorizontal: 13,
		borderRadius: radii.btn,
		borderWidth: 1,
		borderColor: colors.border,
	},
	filtersOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	filtersTxt: { color: colors.ink },
	filtersWord: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
	},
	filtersTxtOn: { color: colors.onCard },
	barLine: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingTop: 8,
		paddingHorizontal: 2,
	},
	barSet: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		flex: 1,
		minWidth: 0,
	},
	barClear: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "600",
		color: colors.accent,
	},
	note: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingHorizontal: 20,
		paddingBottom: 10,
	},
	pair: {
		flexDirection: "row",
		gap: 10,
		paddingHorizontal: 20,
		paddingBottom: 10,
	},
	tile: { flex: 1, maxWidth: "50%" },
	tray: { flexDirection: "row", alignItems: "center", gap: 10 },
	trayCovers: {
		flex: 1,
		flexDirection: "row",
		gap: 5,
		alignItems: "center",
		minHeight: 30,
	},
	trayCover: {
		width: 30,
		height: 30,
		borderRadius: 7,
		backgroundColor: colors.surface2,
	},
	trayCount: { ...textStyles.headline, fontSize: 15, color: colors.accent },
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
	who: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
	whoItem: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		borderWidth: 1.5,
		borderColor: colors.border,
		borderRadius: radii.pill,
		paddingLeft: 4,
		paddingRight: 12,
		height: 34,
	},
	whoOn: { borderColor: colors.accent, backgroundColor: explore.posBg },
	whoAvatar: {
		width: 26,
		height: 26,
		borderRadius: 13,
		backgroundColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	whoTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	whoTxtOn: { color: colors.accent },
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
