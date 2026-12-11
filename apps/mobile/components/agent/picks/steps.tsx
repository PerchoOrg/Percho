/**
 * The four steps of Send picks (phase894; drawn again in phase900 — owner:
 * 「重新设计四个步骤create picks 重点主要是ui上和用的话」, then 「a 可以」 off
 * the v4 design). Each draws one question; `app/agent/picks/new.tsx` holds the
 * answers and moves between them.
 *
 *   1. Clients — a search box over the clients sent to before; a name not
 *      among them is added ("+ Add “Jen” as a new client"); the chosen ones
 *      ride above as green chips.
 *   2. Communities — Find new (cities as a row of buttons, Price / Home /
 *      More, results as cards with a large cover that tick) or My saved picks;
 *      the chosen covers sit in a tray at the foot, "4 of 10".
 *   3. Name — the picks' name ("Only you see this name…") and a line on each
 *      community, with ready phrases from its card's own figures.
 *   4. Message — a letter card with the agent's picture, title and note
 *      written on it; the clients switched by their initials.
 *   And a last screen once every client is sent to.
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
	ScrollView,
	StyleSheet,
	Switch,
	Text,
	TextInput,
	View,
} from "react-native";
import type { AgentCard, PickTile, SavedPicks } from "../../../lib/agent/api";
import { ago, initials } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import type { FinderSheetName } from "../../search/FinderSheet";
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
				<Text style={s.searchIcon}>⌕</Text>
				<TextInput
					style={s.searchInput}
					value={query}
					onChangeText={setQuery}
					placeholder="Search or add a client"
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

export function StepCommunities({
	mode,
	onMode,
	saved,
	onSaved,
	cities,
	filters,
	onFilters,
	onSheet,
	found,
	finding,
	ticked,
	onToggle,
}: {
	mode: "find" | "saved";
	onMode: (m: "find" | "saved") => void;
	saved: readonly SavedPicks[] | null;
	onSaved: (p: SavedPicks) => void;
	/** Cities with filmed communities, the most first. */
	cities: readonly string[];
	filters: FinderFilters;
	onFilters: (patch: Partial<FinderFilters>) => void;
	onSheet: (sheet: FinderSheetName) => void;
	found: readonly PickTile[] | null;
	finding: boolean;
	ticked: readonly string[];
	onToggle: (id: string) => void;
}) {
	const more = moreCount(filters);
	const full = ticked.length >= PICKS_MAX;
	// The chosen cities first, then the rest, most-filmed first.
	const cityRow = [
		...filters.where,
		...cities.filter((c) => !filters.where.includes(c)),
	];
	const savedCount = saved?.length ?? 0;
	return (
		<>
			<Question title="Choose communities" />
			{savedCount > 0 ? (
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
								{m === "find" ? "Find new" : `My saved picks · ${savedCount}`}
							</Text>
						</Pressable>
					))}
				</View>
			) : null}

			{mode === "saved" ? (
				(saved ?? []).map((p) => (
					<Pressable
						key={p.id}
						style={s.saved}
						onPress={() => onSaved(p)}
						accessibilityRole="button"
					>
						<Text style={ui.rowTitle}>{p.name}</Text>
						<Text style={ui.rowSub}>
							{p.communityIds.length}{" "}
							{p.communityIds.length === 1 ? "community" : "communities"}
							{p.sentTo > 0
								? ` · sent to ${p.sentTo} ${p.sentTo === 1 ? "client" : "clients"}`
								: ""}
						</Text>
					</Pressable>
				))
			) : (
				<>
					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						style={s.cityScroll}
						contentContainerStyle={s.cityRow}
						keyboardShouldPersistTaps="handled"
					>
						{cityRow.map((c) => {
							const on = filters.where.includes(c);
							return (
								<Pressable
									key={c}
									style={[s.city, on && s.cityOn]}
									onPress={() =>
										onFilters({
											where: on
												? filters.where.filter((w) => w !== c)
												: [...filters.where, c],
										})
									}
									accessibilityRole="button"
									accessibilityState={{ selected: on }}
								>
									<Text style={[s.cityTxt, on && s.cityTxtOn]}>{c}</Text>
								</Pressable>
							);
						})}
					</ScrollView>
					<View style={s.filters}>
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
					{found === null || (finding && found.length === 0) ? (
						<ActivityIndicator style={s.wait} color={colors.ink3} />
					) : found.length === 0 ? (
						<Text style={s.none}>
							No communities with a tour match yet. Try another city or price.
						</Text>
					) : (
						found.map((p) => {
							const on = ticked.includes(p.id);
							const blocked = !on && full;
							return (
								<Pressable
									key={p.id}
									style={[s.card, on && s.cardOn, blocked && s.cardBlocked]}
									onPress={() => onToggle(p.id)}
									disabled={blocked}
									accessibilityRole="checkbox"
									accessibilityState={{ checked: on, disabled: blocked }}
									accessibilityLabel={p.name}
								>
									<View style={s.cover}>
										<Image
											source={{ uri: p.cover }}
											style={StyleSheet.absoluteFill}
										/>
										<View style={s.coverTick}>
											<Tick on={on} />
										</View>
									</View>
									<View style={ui.rowText}>
										<Text style={ui.rowTitle} numberOfLines={1}>
											{p.name}
										</Text>
										<Text style={s.cardLine} numberOfLines={1}>
											{[p.place.split(",")[0], p.price]
												.filter(Boolean)
												.join(" · ")}
										</Text>
										{p.facts.length > 0 ? (
											<Text style={s.cardLine} numberOfLines={1}>
												{p.facts.join(" · ")}
											</Text>
										) : null}
										<Text style={[s.cardLine, p.homes > 0 && s.homes]}>
											{p.homes > 0
												? `${p.homes} ${p.homes === 1 ? "home" : "homes"} for sale in budget`
												: "None for sale in budget now"}
										</Text>
									</View>
								</Pressable>
							);
						})
					)}
				</>
			)}
		</>
	);
}

function FilterButton({
	words,
	on,
	onPress,
}: { words: string; on: boolean; onPress: () => void }) {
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
	return (
		<>
			<Question title="Name these picks" />
			<View style={ui.field}>
				<TextInput
					style={[ui.fieldInput, s.bigInput]}
					value={name}
					onChangeText={onName}
					placeholder="Suwanee families under $750K"
					placeholderTextColor={colors.ink3}
					maxLength={120}
				/>
			</View>
			<Text style={s.help}>
				Only you see this name. Use it to send the same picks to another client.
			</Text>
			<Text style={ui.label}>A LINE ON EACH · OPTIONAL</Text>
			{chosen.map((p) => {
				const text = reasons[p.id] ?? "";
				// Ready phrases from the card's own figures: schools, the drive, the price.
				const ready = [
					...p.facts,
					...(p.price ? [`${p.price} asking`] : []),
				].slice(0, 3);
				return (
					<View key={p.id} style={s.why}>
						<View style={s.whyHead}>
							<Image source={{ uri: p.cover }} style={s.whyCover} />
							<Text style={ui.rowTitle} numberOfLines={1}>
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
						</View>
						<TextInput
							style={s.reason}
							value={text}
							onChangeText={(t) => onReason(p.id, t)}
							placeholder="Why this one for them?"
							placeholderTextColor={colors.ink3}
							multiline
							maxLength={PICKS_REASON_MAX}
						/>
					</View>
				);
			})}
		</>
	);
}

// ─── 4. Message ─────────────────────────────────────────────────────────────

export type Letter = { title: string; note: string };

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
			{clients.length > 1 ? (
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
			) : null}
			<View style={s.letter}>
				{agent?.photoUrl ? (
					<Image source={{ uri: agent.photoUrl }} style={s.letterFace} />
				) : (
					<View style={[s.letterFace, s.letterFaceEmpty]}>
						<Text style={s.chosenInitials}>
							{agent ? initials(agent.name) : ""}
						</Text>
					</View>
				)}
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
	searchIcon: { fontSize: 17, color: colors.ink3 },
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
	saved: {
		borderWidth: 1.5,
		borderColor: colors.border,
		borderRadius: radii.tile,
		paddingHorizontal: 14,
		paddingVertical: 12,
		marginBottom: 8,
	},
	cityScroll: { marginHorizontal: -20 },
	cityRow: { paddingHorizontal: 20, gap: 8 },
	city: {
		borderWidth: 1.5,
		borderColor: colors.border,
		borderRadius: radii.pill,
		paddingHorizontal: 14,
		height: 36,
		justifyContent: "center",
	},
	cityOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	cityTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	cityTxtOn: { color: colors.onCard },
	filters: { flexDirection: "row", gap: 8, marginTop: 10, marginBottom: 12 },
	filter: {
		flex: 1,
		height: 36,
		borderRadius: 11,
		borderWidth: 1,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 8,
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
	bigInput: { ...textStyles.title2, fontSize: 20, color: colors.ink },
	help: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: -2,
		marginHorizontal: 2,
	},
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
	letterFace: {
		width: 44,
		height: 44,
		borderRadius: 22,
		backgroundColor: colors.surface2,
	},
	letterFaceEmpty: { alignItems: "center", justifyContent: "center" },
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
