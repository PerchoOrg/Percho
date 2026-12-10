/**
 * The four steps of New picks (phase894; owner off `/demos/client-picks-v3`:
 * 「好 不要用set 就用picks」). Each draws one question; `app/agent/picks/new.tsx`
 * holds the answers and moves between them.
 *
 *   1. Who it is for — one client or several; each gets their own link.
 *   2. Which communities — picks saved before, or found by city (buttons, no
 *      map: 「where不要那个地图 就直接可以选城市」), price, home and more;
 *      nothing ticked until the agent ticks it, at most ten.
 *   3. A name for these picks, to send them again, and an optional line on
 *      why each one was picked.
 *   4. The letter, per client: a title and a note in the agent's voice.
 */
import {
	type FinderFilters,
	type FinderPlace,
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
import type { PickTile, SavedPicks } from "../../../lib/agent/api";
import { ago, initials } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import type { FinderSheetName } from "../../search/FinderSheet";
import { Question, Tick, ui } from "./flow-ui";

// ─── 1. Who it is for ───────────────────────────────────────────────────────

export type KnownClient = { name: string; last: string };

export function StepClients({
	known,
	chosen,
	onToggle,
	onAdd,
}: {
	known: readonly KnownClient[];
	chosen: readonly string[];
	onToggle: (name: string) => void;
	onAdd: (name: string) => void;
}) {
	const [adding, setAdding] = useState(known.length === 0);
	const [name, setName] = useState("");
	const add = () => {
		const n = name.trim();
		if (!n) return;
		onAdd(n);
		setName("");
		setAdding(false);
	};
	// Names typed this time come after the ones the agent has sent to before.
	const typed = chosen.filter((c) => !known.some((k) => k.name === c));
	return (
		<>
			<Question
				title="Who is it for?"
				line="Pick one or more. Each gets their own link, so you see what each one likes."
			/>
			<View style={ui.card}>
				{[
					...known.map((k) => ({ ...k, isNew: false })),
					...typed.map((n) => ({ name: n, last: "", isNew: true })),
				].map((c, i) => (
					<Pressable
						key={c.name}
						style={[ui.row, i === 0 && ui.rowFirst]}
						onPress={() => onToggle(c.name)}
						accessibilityRole="checkbox"
						accessibilityState={{ checked: chosen.includes(c.name) }}
					>
						<Tick on={chosen.includes(c.name)} />
						<View style={s.avatar}>
							<Text style={s.initials}>{initials(c.name)}</Text>
						</View>
						<View style={ui.rowText}>
							<Text style={ui.rowTitle} numberOfLines={1}>
								{c.name}
							</Text>
							<Text style={ui.rowSub}>
								{c.isNew ? "New client" : `Last picks ${ago(c.last)}`}
							</Text>
						</View>
					</Pressable>
				))}
				{adding ? (
					<View
						style={[ui.row, known.length + typed.length === 0 && ui.rowFirst]}
					>
						<TextInput
							style={[ui.fieldInput, s.newName]}
							value={name}
							onChangeText={setName}
							placeholder="Client’s name"
							placeholderTextColor={colors.ink3}
							autoFocus={known.length > 0}
							autoCorrect={false}
							maxLength={80}
							returnKeyType="done"
							onSubmitEditing={add}
						/>
						<Pressable onPress={add} hitSlop={8} accessibilityRole="button">
							<Text style={s.addTxt}>Add</Text>
						</Pressable>
					</View>
				) : (
					<Pressable
						style={[ui.row, known.length + typed.length === 0 && ui.rowFirst]}
						onPress={() => setAdding(true)}
						accessibilityRole="button"
					>
						<Text style={s.addTxt}>＋ New client</Text>
					</Pressable>
				)}
			</View>
		</>
	);
}

// ─── 2. Which communities: saved picks, or find new ones ────────────────────

export function StepSaved({
	saved,
	onPick,
	onFind,
}: {
	saved: readonly SavedPicks[] | null;
	onPick: (p: SavedPicks) => void;
	onFind: () => void;
}) {
	return (
		<>
			<Question
				title="Which communities?"
				line="Start from picks you saved, or find new ones."
			/>
			{saved === null ? <ActivityIndicator color={colors.ink3} /> : null}
			{(saved ?? []).map((p) => (
				<Pressable
					key={p.id}
					style={s.saved}
					onPress={() => onPick(p)}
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
			))}
			<Pressable
				style={[s.saved, s.findNew]}
				onPress={onFind}
				accessibilityRole="button"
			>
				<Text style={s.addTxt}>＋ Find new communities</Text>
			</Pressable>
		</>
	);
}

export function StepFind({
	places,
	filters,
	onFilters,
	onSheet,
	found,
	finding,
	ticked,
	onToggle,
}: {
	places: readonly FinderPlace[];
	filters: FinderFilters;
	onFilters: (patch: Partial<FinderFilters>) => void;
	onSheet: (sheet: FinderSheetName) => void;
	found: readonly PickTile[] | null;
	finding: boolean;
	ticked: readonly string[];
	onToggle: (id: string) => void;
}) {
	const [allCities, setAllCities] = useState(false);
	const counts = new Map<string, number>();
	for (const p of places) counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
	const cities = [...counts]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(([c]) => c);
	// The chosen ones always show, then the most-filmed.
	const shownCities = allCities
		? cities
		: [
				...filters.where,
				...cities.filter((c) => !filters.where.includes(c)),
			].slice(0, 9);
	const more = moreCount(filters);
	const full = ticked.length >= PICKS_MAX;
	// Ticked ones first, in the order found, so the count above means something.
	const list = found
		? [
				...found.filter((p) => ticked.includes(p.id)),
				...found.filter((p) => !ticked.includes(p.id)),
			]
		: [];
	return (
		<>
			<Question title="Find communities" />
			<Text style={[ui.label, s.firstLabel]}>CITIES</Text>
			<View style={s.chips}>
				{shownCities.map((c) => {
					const on = filters.where.includes(c);
					return (
						<Pressable
							key={c}
							style={[s.chip, on && s.chipOn]}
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
							<Text style={[s.chipTxt, on && s.chipTxtOn]}>{c}</Text>
						</Pressable>
					);
				})}
				{!allCities && cities.length > shownCities.length ? (
					<Pressable
						style={s.chip}
						onPress={() => setAllCities(true)}
						accessibilityRole="button"
					>
						<Text style={s.chipTxt}>+{cities.length - shownCities.length}</Text>
					</Pressable>
				) : null}
			</View>
			<View style={s.slots}>
				<Slot
					words={priceWords(filters.price)}
					on={filters.price.length > 0}
					onPress={() => onSheet("price")}
				/>
				<Slot
					words={kindsWords(filters.kinds)}
					on={filters.kinds.length > 0}
					onPress={() => onSheet("kinds")}
				/>
				<Slot
					words={more > 0 ? `More · ${more}` : "More"}
					on={more > 0}
					onPress={() => onSheet("more")}
				/>
			</View>
			<View style={s.count}>
				<Text style={s.countTxt}>Pick up to {PICKS_MAX}</Text>
				{finding ? (
					<ActivityIndicator size="small" color={colors.ink3} />
				) : null}
				<Text style={[s.countTxt, s.countOn]}>
					{ticked.length} of {PICKS_MAX}
				</Text>
			</View>
			{found && found.length === 0 ? (
				<Text style={ui.rowSub}>
					No communities with a tour match yet. Try another city or price.
				</Text>
			) : null}
			{list.map((p, i) => {
				const on = ticked.includes(p.id);
				return (
					<Pressable
						key={p.id}
						style={[ui.row, i === 0 && ui.rowFirst]}
						onPress={() => onToggle(p.id)}
						disabled={!on && full}
						accessibilityRole="checkbox"
						accessibilityState={{ checked: on, disabled: !on && full }}
					>
						<Tick on={on} blocked={full} />
						<Image source={{ uri: p.cover }} style={ui.thumb} />
						<View style={ui.rowText}>
							<Text style={ui.rowTitle} numberOfLines={1}>
								{p.name}
							</Text>
							<Text style={ui.rowSub} numberOfLines={1}>
								{[p.place.split(",")[0], p.price].filter(Boolean).join(" · ")}
							</Text>
							<Text style={ui.rowSub}>
								{p.homes > 0
									? `${p.homes} for sale in budget`
									: "None for sale in budget now"}
							</Text>
						</View>
					</Pressable>
				);
			})}
		</>
	);
}

function Slot({
	words,
	on,
	onPress,
}: { words: string; on: boolean; onPress: () => void }) {
	return (
		<Pressable
			style={[s.slot, on && s.slotOn]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${words}. Change`}
		>
			<Text style={[s.slotTxt, on && s.slotTxtOn]} numberOfLines={1}>
				{words}
			</Text>
			<Text style={[s.caret, on && s.slotTxtOn]}>▾</Text>
		</Pressable>
	);
}

// ─── 3. A name, and why each one ────────────────────────────────────────────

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
			<Question
				title="Name these picks"
				line="So you can send them to other clients later."
			/>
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
			<Text style={ui.label}>
				WHY YOU PICKED EACH ONE <Text style={s.optional}>(optional)</Text>
			</Text>
			<Text style={[ui.rowSub, s.reasonHint]}>
				Your client sees this under each community, with your photo.
			</Text>
			{chosen.map((p, i) => (
				<View key={p.id} style={[ui.row, s.reasonRow, i === 0 && ui.rowFirst]}>
					<Image source={{ uri: p.cover }} style={ui.thumb} />
					<View style={ui.rowText}>
						<Text style={ui.rowTitle} numberOfLines={1}>
							{p.name}
						</Text>
						<TextInput
							style={s.reason}
							value={reasons[p.id] ?? ""}
							onChangeText={(t) => onReason(p.id, t)}
							placeholder="Add a line…"
							placeholderTextColor={colors.ink3}
							multiline
							maxLength={PICKS_REASON_MAX}
						/>
					</View>
				</View>
			))}
		</>
	);
}

// ─── 4. The letter ──────────────────────────────────────────────────────────

export type Letter = { title: string; note: string };

export function StepMessage({
	clients,
	active,
	onActive,
	letters,
	onLetter,
	sent,
	watchNew,
	onWatchNew,
}: {
	clients: readonly string[];
	active: number;
	onActive: (i: number) => void;
	letters: Readonly<Record<string, Letter>>;
	onLetter: (client: string, patch: Partial<Letter>) => void;
	sent: readonly string[];
	watchNew: boolean;
	onWatchNew: (on: boolean) => void;
}) {
	const client = clients[active] ?? clients[0] ?? "";
	const letter = letters[client] ?? { title: "", note: "" };
	return (
		<>
			<Question title="Your message" />
			{clients.length > 1 ? (
				<View style={s.seg}>
					{clients.map((c, i) => (
						<Pressable
							key={c}
							style={[s.segItem, i === active && s.segOn]}
							onPress={() => onActive(i)}
							accessibilityRole="tab"
							accessibilityState={{ selected: i === active }}
						>
							<Text
								style={[s.segTxt, i === active && s.segTxtOn]}
								numberOfLines={1}
							>
								{sent.includes(c) ? "✓ " : ""}
								{c}
							</Text>
						</Pressable>
					))}
				</View>
			) : null}
			<View style={ui.field}>
				<Text style={ui.fieldLabel}>Title</Text>
				<TextInput
					style={ui.fieldInput}
					value={letter.title}
					onChangeText={(t) => onLetter(client, { title: t })}
					multiline
					maxLength={120}
				/>
			</View>
			<View style={ui.field}>
				<Text style={ui.fieldLabel}>Note</Text>
				<TextInput
					style={[ui.fieldInput, s.note]}
					value={letter.note}
					onChangeText={(t) => onLetter(client, { note: t })}
					multiline
					maxLength={1000}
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

const s = StyleSheet.create({
	avatar: {
		width: 38,
		height: 38,
		borderRadius: 19,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: { ...textStyles.headline, color: colors.accent },
	newName: { flex: 1 },
	addTxt: { ...textStyles.headline, color: colors.accent },
	saved: {
		borderWidth: 1.5,
		borderColor: colors.border,
		borderRadius: radii.tile,
		paddingHorizontal: 14,
		paddingVertical: 12,
		marginBottom: 8,
	},
	findNew: { borderStyle: "dashed" },
	firstLabel: { marginTop: 0 },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	chip: {
		borderWidth: 1.5,
		borderColor: colors.border,
		borderRadius: radii.pill,
		paddingHorizontal: 13,
		height: 34,
		justifyContent: "center",
	},
	chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	chipTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	chipTxtOn: { color: colors.onCard },
	slots: { flexDirection: "row", gap: 8, marginTop: 14 },
	slot: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 4,
		height: 36,
		paddingHorizontal: 10,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: colors.border,
	},
	slotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	slotTxt: {
		...textStyles.footnote,
		fontWeight: "500",
		color: colors.ink,
		flexShrink: 1,
	},
	slotTxtOn: { color: colors.surface, fontWeight: "600" },
	caret: { fontSize: 11, color: colors.ink2 },
	count: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 18,
		marginBottom: 2,
	},
	countTxt: { ...textStyles.headline, color: colors.ink },
	countOn: { color: colors.accent },
	bigInput: { ...textStyles.title2, color: colors.ink },
	optional: { fontWeight: "400" },
	reasonHint: { marginBottom: 4 },
	reasonRow: { alignItems: "flex-start" },
	reason: {
		...textStyles.footnote,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 9,
		paddingHorizontal: 10,
		paddingTop: 7,
		paddingBottom: 7,
		marginTop: 5,
		minHeight: 34,
	},
	seg: {
		flexDirection: "row",
		backgroundColor: colors.surface2,
		borderRadius: 10,
		padding: 2,
		marginBottom: 12,
	},
	segItem: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 7,
		borderRadius: 8,
	},
	segOn: { backgroundColor: colors.bg },
	segTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	segTxtOn: { color: colors.ink },
	note: { minHeight: 170, textAlignVertical: "top" },
	switchRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 12,
		marginTop: 4,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
});
