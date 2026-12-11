/**
 * The steps of Send picks (phase894; drawn again in phase900, phase902 and
 * phase904 — owner's notes on the phone: Continue without counts; Saved picks
 * as cards that open or are used at once; City · Price · Home · More in one
 * row over a search by community name; three figures on one line; a line on
 * each community written only when wanted; Preview and Send). Each draws
 * one question; `app/agent/picks/new.tsx` holds the answers (a draft that
 * saves itself) and moves between them.
 *
 *   1. Clients — a search box over the clients sent to before; a name not
 *      among them is added; the chosen ones ride above as green chips.
 *   2. Communities — Find new (City · Price · Home · More, then a search by
 *      name over every community that passes, each ticked by a tap) or Saved
 *      picks (each card opens its page, or "Use" takes it on to the name).
 *   3. Name — "Community picks for Lily & Tom (Suwanee, $500K – $750K)" until
 *      the agent types one — and each community's ready phrases, a tap away
 *      from a line on why it was picked.
 *   4. Message — a letter card per client.
 *   Then the preview of what the client sees, with Share at its foot; then
 *   "Sent".
 */
import {
	type FinderFilters,
	kindsWords,
	moreCount,
	priceWords,
} from "@percho/shared/finder";
import { PICKS_MAX, PICKS_REASON_MAX } from "@percho/shared/picks";
import { useState } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	StyleSheet,
	Switch,
	Text,
	TextInput,
	View,
} from "react-native";
import type { AgentCard, PickTile, SavedPicks } from "../../../lib/agent/api";
import { ago, figuresLine, initials } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { TAB_BAR_FONT, TAB_BAR_GLYPH } from "../../TabBarIconFont";
import type { FinderSheetName } from "../../search/FinderSheet";
import { SpotlightPlayer } from "../SpotlightPlayer";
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
	const q = query.trim();
	const shown = q
		? known.filter((k) => k.name.toLowerCase().includes(q.toLowerCase()))
		: known;
	const isNew =
		q.length > 0 &&
		![...known.map((k) => k.name), ...chosen].some(
			(n) => n.toLowerCase() === q.toLowerCase(),
		);
	const add = () => {
		if (!isNew) return;
		onToggle(q);
		setQuery("");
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
					style={s.searchInput}
					value={query}
					onChangeText={setQuery}
					placeholder="Client name(s)"
					placeholderTextColor={colors.ink3}
					autoCorrect={false}
					maxLength={80}
					returnKeyType="done"
					onSubmitEditing={add}
				/>
			</View>
			{isNew ? (
				<Pressable
					style={[s.addNew, ui.soft]}
					onPress={add}
					accessibilityRole="button"
				>
					<Text style={s.addNewTxt}>＋ Add “{q}” as a new client</Text>
				</Pressable>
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
					<Text style={ui.label}>{q ? "CLIENTS" : "RECENT CLIENTS"}</Text>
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

/** A community as a card that ticks: cover, name, where, three figures on one line, homes. */
export function CommunityCard({
	place,
	on,
	blocked,
	onPress,
}: {
	place: PickTile;
	on: boolean;
	blocked: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			style={[s.card, on && s.cardOn, blocked && s.cardBlocked]}
			onPress={onPress}
			disabled={blocked}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: on, disabled: blocked }}
			accessibilityLabel={place.name}
		>
			<View style={s.cover}>
				<Image source={{ uri: place.cover }} style={StyleSheet.absoluteFill} />
				<View style={s.coverTick}>
					<Tick on={on} />
				</View>
			</View>
			<View style={ui.rowText}>
				<Text style={ui.rowTitle} numberOfLines={1}>
					{place.name}
				</Text>
				<Text style={s.cardLine} numberOfLines={1}>
					{place.place.split(",")[0]}
				</Text>
				{/* All three on one line, the words a little smaller when they must be
				    (owner: 「3个数字被隐藏了一些 有办法在一行显示吗」). */}
				<Text
					style={s.figures}
					numberOfLines={1}
					adjustsFontSizeToFit
					minimumFontScale={0.7}
				>
					{figuresLine(place.price, place.facts)}
				</Text>
				<Text
					style={[s.cardLine, place.homes > 0 && s.homes]}
					numberOfLines={1}
				>
					{place.homes > 0
						? `${place.homes} ${place.homes === 1 ? "home" : "homes"} for sale in budget`
						: "None for sale in budget now"}
				</Text>
			</View>
		</Pressable>
	);
}

export function StepCommunities({
	mode,
	onMode,
	saved,
	coverOf,
	onOpenSaved,
	onUseSaved,
	cityWords,
	onCities,
	filters,
	onSheet,
	found,
	finding,
	ticked,
	onToggle,
}: {
	mode: "find" | "saved";
	onMode: (m: "find" | "saved") => void;
	saved: readonly SavedPicks[] | null;
	/** A community's cover, for the saved picks' strips. */
	coverOf: (id: string) => string | undefined;
	/** Its page: the communities, who it went to, edit. */
	onOpenSaved: (id: string) => void;
	/** Straight into the draft, on to the name (owner: 「选择之后进入选名字阶段」). */
	onUseSaved: (p: SavedPicks) => void;
	/** What the City filter says: "City", "Suwanee", "Suwanee +1". */
	cityWords: string;
	onCities: () => void;
	filters: FinderFilters;
	onSheet: (sheet: FinderSheetName) => void;
	found: readonly PickTile[] | null;
	finding: boolean;
	ticked: readonly string[];
	onToggle: (id: string) => void;
}) {
	const [query, setQuery] = useState("");
	const more = moreCount(filters);
	const full = ticked.length >= PICKS_MAX;
	const q = query.trim().toLowerCase();
	const list = q
		? (found ?? []).filter((p) => p.name.toLowerCase().includes(q))
		: (found ?? []);
	return (
		<>
			<Question title="Choose communities" />
			<View style={s.seg}>
				{(["find", "saved"] as const).map((m) => (
					<Pressable
						key={m}
						style={[s.segItem, mode === m && s.segOn]}
						onPress={() => onMode(m)}
						accessibilityRole="tab"
						accessibilityState={{ selected: mode === m }}
					>
						<Text style={[s.segTxt, mode === m && s.segTxtOn]}>
							{m === "find" ? "Find new" : "Saved picks"}
						</Text>
					</Pressable>
				))}
			</View>

			{mode === "saved" ? (
				saved === null ? (
					<ActivityIndicator style={s.wait} color={colors.ink3} />
				) : saved.length === 0 ? (
					<Text style={s.none}>
						Picks you send are saved here, so you can send them to another
						client.
					</Text>
				) : (
					saved.map((p) => (
						<View key={p.id} style={s.savedCard}>
							<Pressable
								style={({ pressed }) => [s.savedBody, pressed && s.down]}
								onPress={() => onOpenSaved(p.id)}
								accessibilityRole="button"
								accessibilityLabel={`${p.name}. See details`}
							>
								<Text style={ui.rowTitle} numberOfLines={2}>
									{p.name}
								</Text>
								<View style={s.strip}>
									{p.communityIds.slice(0, 5).map((id) => {
										const uri = coverOf(id);
										return uri ? (
											<Image key={id} source={{ uri }} style={s.stripCover} />
										) : (
											<View key={id} style={s.stripCover} />
										);
									})}
									{p.communityIds.length > 5 ? (
										<Text style={s.more}>+{p.communityIds.length - 5}</Text>
									) : null}
								</View>
								<Text style={ui.rowSub}>
									{p.communityIds.length}{" "}
									{p.communityIds.length === 1 ? "community" : "communities"}
									{p.sentTo > 0
										? ` · sent to ${p.sentTo} ${p.sentTo === 1 ? "client" : "clients"}`
										: ""}
									{" · Details ›"}
								</Text>
							</Pressable>
							<Pressable
								style={s.use}
								onPress={() => onUseSaved(p)}
								accessibilityRole="button"
								accessibilityLabel={`Use ${p.name}`}
							>
								<Text style={s.useTxt}>Use</Text>
							</Pressable>
						</View>
					))
				)
			) : (
				<>
					{/* One row of filters, then a search by name, then every community that passes. */}
					<View style={s.filters}>
						<FilterButton
							words={cityWords}
							on={filters.where.length > 0}
							onPress={onCities}
							caret
						/>
						<FilterButton
							words={priceWords(filters.price)}
							on={filters.price.length > 0}
							onPress={() => onSheet("price")}
						/>
						<FilterButton
							words={kindsWords(filters.kinds)}
							on={filters.kinds.length > 0}
							onPress={() => onSheet("kinds")}
						/>
						<FilterButton
							words={more > 0 ? `More · ${more}` : "More"}
							on={more > 0}
							onPress={() => onSheet("more")}
						/>
					</View>
					<View style={[s.search, s.nameSearch]}>
						<SearchIcon />
						<TextInput
							style={s.searchInput}
							value={query}
							onChangeText={setQuery}
							placeholder="Community name"
							placeholderTextColor={colors.ink3}
							autoCorrect={false}
							clearButtonMode="while-editing"
						/>
					</View>
					{found === null || (finding && found.length === 0) ? (
						<ActivityIndicator style={s.wait} color={colors.ink3} />
					) : list.length === 0 ? (
						<Text style={s.none}>
							{q
								? "No community with a tour by that name here."
								: "No communities with a tour match yet. Try another city or price."}
						</Text>
					) : (
						list.map((p) => {
							const on = ticked.includes(p.id);
							return (
								<CommunityCard
									key={p.id}
									place={p}
									on={on}
									blocked={!on && full}
									onPress={() => onToggle(p.id)}
								/>
							);
						})
					)}
				</>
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

function FilterButton({
	words,
	on,
	onPress,
	caret,
}: {
	words: string;
	on: boolean;
	onPress: () => void;
	/** Opens a list to choose from (City). */
	caret?: boolean;
}) {
	return (
		<Pressable
			style={[s.filter, on && s.filterOn]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${words}. Change`}
		>
			<Text style={[s.filterTxt, on && s.filterTxtOn]} numberOfLines={1}>
				{words}
			</Text>
			{caret ? <Text style={[s.caret, on && s.filterTxtOn]}>▾</Text> : null}
		</Pressable>
	);
}

/** The covers chosen so far and how many of ten, over step 2's button. */
export function Tray({ chosen }: { chosen: readonly PickTile[] }) {
	return (
		<View style={s.tray}>
			<View style={s.trayCovers}>
				{chosen.slice(0, 7).map((p) => (
					<Image key={p.id} source={{ uri: p.cover }} style={s.trayCover} />
				))}
				{chosen.length === 0 ? (
					<Text style={ui.rowSub}>Tap a community to add it</Text>
				) : null}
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
				// Ready phrases from the card's own figures: schools, the drive, the price —
				// always in view (owner: 「add a line不要隐藏三个数字」); a tap starts the line.
				const ready = [
					...p.facts,
					...(p.price ? [`${p.price} asking`] : []),
				].slice(0, 3);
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

/** The clients as chips to switch between — the message and the preview share it. */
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
	sent,
	watchNew,
	onWatchNew,
	greeting,
}: {
	agent: AgentCard | null;
	clients: readonly string[];
	active: number;
	onActive: (i: number) => void;
	letters: Readonly<Record<string, Letter>>;
	onLetter: (client: string, patch: Partial<Letter>) => void;
	sent: readonly string[];
	watchNew: boolean;
	onWatchNew: (on: boolean) => void;
	/** "Lily & Tom" for "Lily & Tom Chen". */
	greeting: (client: string) => string;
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

// ─── Preview ────────────────────────────────────────────────────────────────

/**
 * The client's page as they will see it, drawn in the app (phase904): the
 * agent's picture, the letter's title and note, then each community — cover,
 * name, three figures on one line, the agent's note. Send picks' preview and
 * a sent list's Preview both draw it.
 */
export function ClientPage({
	agent,
	letter,
	places,
	reasons,
}: {
	agent: AgentCard | null;
	letter: Letter;
	places: readonly PickTile[];
	reasons: Readonly<Record<string, string>>;
}) {
	return (
		<View style={s.page}>
			<Face agent={agent} size={56} />
			<Text style={s.pageTitle}>{letter.title}</Text>
			{letter.note ? <Text style={s.pageNote}>{letter.note}</Text> : null}
			{places.map((p) => (
				<View key={p.id} style={s.pageCard}>
					{/* The tour plays in place (owner: 「Preview里的视频没法播放」). */}
					{p.film ? (
						<SpotlightPlayer
							url={p.film.url}
							poster={p.film.poster || p.cover}
							height={300}
						/>
					) : (
						<Image source={{ uri: p.cover }} style={s.pageCover} />
					)}
					<View style={s.pageCardBody}>
						<Text style={ui.rowTitle}>{p.name}</Text>
						<Text style={ui.rowSub}>{p.place}</Text>
						<Text
							style={[s.figures, s.pageFigures]}
							numberOfLines={1}
							adjustsFontSizeToFit
							minimumFontScale={0.7}
						>
							{figuresLine(p.price, p.facts)}
						</Text>
						{reasons[p.id] ? (
							<View style={s.pageReason}>
								<Face agent={agent} size={20} />
								<Text style={s.pageReasonTxt}>“{reasons[p.id]}”</Text>
							</View>
						) : null}
					</View>
				</View>
			))}
		</View>
	);
}

/**
 * The page the client will open, drawn here before it goes (phase902; owner:
 * 「最后一页写preview and send preview里应该也有option去share」): the letter,
 * then each community — cover, name, its three figures, the agent's line.
 */
export function StepPreview({
	agent,
	clients,
	active,
	onActive,
	sent,
	greeting,
	letter,
	places,
	reasons,
}: {
	agent: AgentCard | null;
	clients: readonly string[];
	active: number;
	onActive: (i: number) => void;
	sent: readonly string[];
	greeting: (client: string) => string;
	letter: Letter;
	places: readonly PickTile[];
	reasons: Readonly<Record<string, string>>;
}) {
	return (
		<>
			<Text style={s.previewLabel}>
				WHAT {greeting(clients[active] ?? "").toUpperCase()} SEES
			</Text>
			<ClientSwitch
				clients={clients}
				active={active}
				onActive={onActive}
				sent={sent}
				greeting={greeting}
			/>
			<ClientPage
				agent={agent}
				letter={letter}
				places={places}
				reasons={reasons}
			/>
		</>
	);
}

// ─── Sent ───────────────────────────────────────────────────────────────────

export function StepSent({
	clients,
	name,
}: { clients: readonly string[]; name: string }) {
	return (
		<View style={s.done}>
			<View style={[s.doneMark, ui.soft]}>
				<Text style={s.doneMarkTxt}>✓</Text>
			</View>
			<Text style={s.doneTitle}>
				Sent to {clients.length} {clients.length === 1 ? "client" : "clients"}
			</Text>
			<Text style={s.doneLine}>“{name}” is saved in your picks.</Text>
			<View style={ui.card}>
				{clients.map((c, i) => (
					<View key={c} style={[ui.row, i === 0 && ui.rowFirst]}>
						<View style={s.avatar}>
							<Text style={s.initials}>{initials(c)}</Text>
						</View>
						<View style={ui.rowText}>
							<Text style={ui.rowTitle} numberOfLines={1}>
								{c}
							</Text>
							<Text style={s.sentTxt}>Sent</Text>
						</View>
					</View>
				))}
			</View>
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
	nameSearch: { marginBottom: 12 },
	searchInput: {
		...textStyles.body,
		color: colors.ink,
		flex: 1,
		paddingVertical: 0,
	},
	addNew: {
		borderRadius: radii.tile,
		paddingHorizontal: 14,
		paddingVertical: 12,
		marginTop: 8,
	},
	addNewTxt: { ...textStyles.headline, fontSize: 15, color: colors.accent },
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
	seg: {
		flexDirection: "row",
		backgroundColor: colors.surface2,
		borderRadius: 11,
		padding: 3,
		marginBottom: 12,
	},
	segItem: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 8,
		borderRadius: 9,
	},
	segOn: { backgroundColor: colors.bg },
	segTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	segTxtOn: { color: colors.ink },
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
	caret: { fontSize: 12, color: colors.ink2 },
	filters: { flexDirection: "row", gap: 6, marginBottom: 10 },
	filter: {
		flex: 1,
		flexDirection: "row",
		gap: 3,
		height: 38,
		borderRadius: 11,
		borderWidth: 1,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 6,
	},
	filterOn: { borderColor: colors.accent, backgroundColor: explore.posBg },
	filterTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	filterTxtOn: { color: colors.accent },
	wait: { marginTop: 24 },
	none: { ...textStyles.footnote, color: colors.ink2, marginTop: 8 },
	card: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		padding: 8,
		borderRadius: radii.tile + 2,
		borderWidth: 1.5,
		borderColor: colors.border,
		marginBottom: 8,
	},
	cardOn: { borderColor: colors.accent, backgroundColor: colors.bg },
	cardBlocked: { opacity: 0.45 },
	cover: {
		width: 72,
		height: 72,
		borderRadius: 11,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	coverTick: { position: "absolute", left: 5, top: 5 },
	cardLine: { ...textStyles.footnote, color: colors.ink2 },
	figures: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	homes: { color: colors.accent, fontWeight: "600" },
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
	previewLabel: {
		...textStyles.caption,
		color: colors.ink3,
		marginTop: 8,
		marginBottom: 10,
	},
	page: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile + 4,
		padding: 16,
		backgroundColor: colors.surface,
	},
	pageTitle: {
		...textStyles.title2,
		fontSize: 22,
		lineHeight: 28,
		color: colors.ink,
		marginTop: 12,
	},
	pageNote: {
		...textStyles.body,
		fontSize: 15,
		lineHeight: 22,
		color: colors.ink,
		marginTop: 10,
	},
	pageCard: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		borderRadius: radii.tile + 2,
		overflow: "hidden",
		marginTop: 14,
	},
	pageCover: {
		width: "100%",
		aspectRatio: 4 / 3,
		backgroundColor: colors.surface2,
	},
	pageCardBody: { padding: 12 },
	pageFigures: { marginTop: 6 },
	pageReason: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 8,
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 9,
		marginTop: 8,
	},
	pageReasonTxt: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink,
		flex: 1,
	},
	done: { paddingTop: 40 },
	doneMark: {
		width: 68,
		height: 68,
		borderRadius: 34,
		alignItems: "center",
		justifyContent: "center",
		alignSelf: "center",
	},
	doneMarkTxt: { fontSize: 30, color: colors.accent, fontWeight: "700" },
	doneTitle: {
		...textStyles.title2,
		color: colors.ink,
		textAlign: "center",
		marginTop: 16,
	},
	doneLine: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 6,
		marginBottom: 20,
	},
	sentTxt: { ...textStyles.footnote, color: colors.accent, fontWeight: "600" },
});
