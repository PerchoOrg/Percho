/**
 * Search's Where (phase1095; the whole country since phase1602).
 *
 * A city typed by name; or a part of Atlanta, taken whole or opened to its
 * cities (「有几百个city你怎么挑？」 — a list of every city does not scale, and
 * the parts are his own word of 2026-12-07: 「你可以说大的范围 比如north atlanta
 * 之类的」); or the drive to work, for someone who knows no name at all
 * (「我在意的是堵不堵车 上班时长」). A city two parts share is offered under each,
 * for that side's places.
 *
 * That was all of it, and all of it was Atlanta. Owner, 2026-12-31: 「在哪里
 * filtering 全是亚特兰大 这不对 / 要侧重亚特兰大 但是整体要open to all」, then "A" off
 * `/demos/where-v1`:
 *
 *   · `WhereAll` — Greater Atlanta first, a row that opens its page; then each
 *     metro area we have cities of, the same; the largest of the others as
 *     cells; and a row for all of them, by state. Typing finds any of them, by
 *     a main city or a state too.
 *   · `WhereInside` — a metro area's page: all of it, then Atlanta's parts and
 *     the drive to work (its four places of work are Atlanta's), or the cities.
 *   · `WhereStates` — every metro area, A to Z by state.
 *
 * `Where` is what it was, for a list of communities alone: the agent's Picks.
 */
import { WORK_PLACES, type WorkPlace } from "@percho/shared/community-profile";
import {
	type FinderFilters,
	type FinderPlace,
	RUSH_MAX_OPTIONS,
	WORK_LABEL,
	cityInPartKey,
	driveHolds,
	leftWith,
	partKey,
	searchWhereWords,
	toggled,
	whereLabel,
} from "@percho/shared/finder";
import {
	ATLANTA_AREA,
	REGION_LABEL,
	type Region,
	regionOf,
} from "@percho/shared/regions";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
	type OpenArea,
	type PlaceEntry,
	type WherePlaces,
	type WhereRow as WhereRowOf,
	areaShort,
	areasByState,
	chosenInside,
	insideWords,
	whereNamed,
} from "../../lib/search/where-places";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { TimedImage } from "../TimedImage";
import { TourActions } from "./TourActions";
import {
	Bar,
	Cell,
	Cells,
	Group,
	type Option,
	Question,
	TypeField,
	rowStyles,
} from "./sheet-options";

interface Props {
	places: readonly FinderPlace[];
	filters: FinderFilters;
	onChange: (patch: Partial<FinderFilters>) => void;
	onClose: () => void;
}

/** One place Where can name. `among` is where to look for what it leaves, when that is known to be fewer. */
function keyOption(
	{ places, filters, onChange }: Props,
	key: string,
	label: string,
	among: readonly FinderPlace[] = places,
): Option {
	/** Where as it would be. A drive to work in Atlanta goes when nothing left in it is there. */
	const patch = (
		where: string[],
		of: readonly FinderPlace[],
	): Partial<FinderFilters> =>
		filters.commute === null || driveHolds(of, where)
			? { where }
			: { where, commute: null };
	return {
		key,
		label,
		on: filters.where.includes(key),
		left: leftWith(among, filters, "all", patch([key], among)),
		onPress: () => onChange(patch(toggled(filters.where, key), places)),
	};
}

// ─── The whole country ───────────────────────────────────────────────────────

/** Metro areas offered as cells before the row that opens them all. */
const MORE = 8;

export function WhereAll({
	where,
	onArea,
	onStates,
	...props
}: Props & {
	where: WherePlaces;
	/** A metro area's row tapped, by its path. */
	onArea: (path: string) => void;
	onStates: () => void;
}) {
	const { places, filters } = props;
	const areaOption = useAreaOption(props);
	const { open } = where;
	const more = where.areas
		.filter((a) => !open.some((o) => o.area.key === a.key))
		.slice(0, MORE);
	// What is chosen and not to be seen below.
	const seen = new Set([
		...open.flatMap((o) => chosenInside(o, filters.where)),
		...more.map((a) => a.key),
	]);
	const loose = filters.where.filter((key) => !seen.has(key));
	const atlanta = useMemo(
		() => citiesByPart(places).cities.join(", "),
		[places],
	);
	return (
		<TypedPlaces {...props} where={where}>
			{loose.length > 0 && (
				<View style={styles.loose}>
					<Cells columns={2}>
						{loose.map((key) => (
							<Cell key={key} o={keyOption(props, key, whereLabel(key))} />
						))}
					</Cells>
				</View>
			)}
			{open.map((o) => (
				<OpensRow
					key={o.area.key}
					name={o.area.name}
					sub={
						o.area.area === ATLANTA_AREA
							? atlanta
							: o.cities.map((c) => c.name).join(", ")
					}
					chosen={insideWords(o, filters)}
					{...(o.area.thumbUrl ? { thumbUrl: o.area.thumbUrl } : {})}
					onPress={() => onArea(o.area.path)}
				/>
			))}
			{more.length > 0 && (
				<>
					<Group title="More metro areas" />
					<View style={styles.cells}>
						<Cells columns={2}>
							{more.map((a) => (
								<Cell key={a.key} o={areaOption(a)} />
							))}
						</Cells>
					</View>
					<OpensRow
						name="All metro areas"
						sub="Every part of the country, by state"
						chosen={null}
						onPress={onStates}
					/>
				</>
			)}
		</TypedPlaces>
	);
}

export function WhereInside({ open, ...props }: Props & { open: OpenArea }) {
	const { area, cities } = open;
	const all = (
		<Cells columns={1}>
			<Cell o={keyOption(props, area.key, `All of ${area.name}`)} />
		</Cells>
	);
	if (area.area === ATLANTA_AREA) {
		return (
			<>
				<View style={styles.whole}>{all}</View>
				<Parts {...props} />
				{driveHolds(props.places, props.filters.where) && <Work {...props} />}
			</>
		);
	}
	return (
		<View style={styles.cells}>
			{all}
			<Cells columns={2}>
				{cities.map((c) => (
					<Cell key={c.key} o={keyOption(props, c.key, c.name)} />
				))}
			</Cells>
		</View>
	);
}

export function WhereStates({
	where,
	...props
}: Props & { where: WherePlaces }) {
	const areaOption = useAreaOption(props);
	const states = useMemo(() => areasByState(where.areas), [where.areas]);
	return (
		<TypedPlaces {...props} where={where}>
			{states.map((s) => (
				<Question key={s.state} label={s.state}>
					<Cells columns={2}>
						{s.areas.map((a) => (
							<Cell key={a.key} o={areaOption(a)} />
						))}
					</Cells>
				</Question>
			))}
		</TypedPlaces>
	);
}

/** A metro area as a cell. A hundred stand on one page: each looks among its own places alone. */
function useAreaOption(props: Props): (area: PlaceEntry) => Option {
	const { places } = props;
	const byArea = useMemo(() => {
		const by = new Map<string, FinderPlace[]>();
		for (const p of places) {
			if (!p.area) continue;
			const list = by.get(p.area);
			if (list) list.push(p);
			else by.set(p.area, [p]);
		}
		return by;
	}, [places]);
	return (a) =>
		keyOption(
			props,
			a.key,
			areaShort(a.name),
			a.area === ATLANTA_AREA ? places : (byArea.get(a.area ?? "") ?? []),
		);
}

/** A field that finds any place by name, over what stands there until it is typed in. */
function TypedPlaces({
	where,
	children,
	...props
}: Props & { where: WherePlaces; children: ReactNode }) {
	const { places, onClose } = props;
	const [typed, setTyped] = useState("");
	/** The words last asked for. */
	const [requested, setRequested] = useState<string | null>(null);
	const communities = useMemo(() => places.filter((p) => !p.level), [places]);
	const rows = useMemo(
		() => whereNamed(typed, where, communities),
		[typed, where, communities],
	);
	const words = typed.trim();
	return (
		<>
			<TypeField
				value={typed}
				onChange={setTyped}
				placeholder="City, metro area or state"
			/>
			{!words ? (
				children
			) : rows.length > 0 ? (
				rows.map((row) => (
					<NamedRow
						key={row.key}
						row={row}
						o={keyOption(props, row.key, row.name)}
					/>
				))
			) : (
				<View style={styles.ask}>
					<Text style={rowStyles.none}>Nothing by that name yet.</Text>
					<TourActions
						query={words}
						city
						requested={requested === words}
						onRequested={() => setRequested(words)}
						onSignIn={onClose}
					/>
				</View>
			)}
		</>
	);
}

/** A row that opens a page: what it holds, or what is chosen there. */
function OpensRow({
	name,
	sub,
	chosen,
	thumbUrl,
	onPress,
}: {
	name: string;
	sub: string;
	chosen: string | null;
	thumbUrl?: string;
	onPress: () => void;
}) {
	return (
		<Pressable
			style={[rowStyles.head, styles.row]}
			onPress={onPress}
			accessibilityRole="button"
		>
			{!!thumbUrl && (
				<TimedImage source={{ uri: thumbUrl }} style={styles.photo} />
			)}
			<View style={rowStyles.words}>
				<Text style={rowStyles.name}>{name}</Text>
				<Text
					style={[rowStyles.sub, chosen !== null && rowStyles.set]}
					numberOfLines={1}
				>
					{chosen ?? sub}
				</Text>
			</View>
			<Text style={rowStyles.chevron}>›</Text>
		</Pressable>
	);
}

/** A place the typed words name, chosen where it stands. */
function NamedRow({ row, o }: { row: WhereRowOf; o: Option }) {
	const none = o.left === 0 && !o.on;
	return (
		<Pressable
			style={[rowStyles.head, styles.row, none && styles.faint]}
			onPress={o.onPress}
			disabled={none}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: o.on, disabled: none }}
			accessibilityLabel={`${row.name}, ${row.sub}`}
		>
			<View style={styles.photo}>
				{!!row.thumbUrl && (
					<TimedImage
						source={{ uri: row.thumbUrl }}
						style={StyleSheet.absoluteFill}
					/>
				)}
			</View>
			<View style={rowStyles.words}>
				<Text style={rowStyles.name} numberOfLines={1}>
					{row.name}
				</Text>
				<Text style={rowStyles.sub} numberOfLines={1}>
					{row.sub}
				</Text>
			</View>
			<View style={[styles.tick, o.on && styles.tickOn]}>
				{o.on && <Text style={styles.tickTxt}>✓</Text>}
			</View>
		</Pressable>
	);
}

// ─── A list of communities alone ─────────────────────────────────────────────

/** Where in the one sheet: what is chosen, and the way to its page. */
export function WhereRow({
	filters,
	onPress,
}: { filters: FinderFilters; onPress: () => void }) {
	const set = filters.where.length > 0 || filters.commute !== null;
	return (
		<Pressable
			style={rowStyles.head}
			onPress={onPress}
			accessibilityRole="button"
		>
			<View style={rowStyles.words}>
				<Text style={styles.title}>Where</Text>
				<Text style={[rowStyles.sub, set && rowStyles.set]} numberOfLines={1}>
					{set
						? searchWhereWords(filters)
						: "City, part of Atlanta, or drive to work"}
				</Text>
			</View>
			<Text style={rowStyles.chevron}>›</Text>
		</Pressable>
	);
}

export function Where(props: Props) {
	const { places, filters } = props;
	const [typed, setTyped] = useState("");
	const cities = useMemo(
		() =>
			[...new Set(places.map((p) => p.city))].sort((a, b) =>
				a.localeCompare(b),
			),
		[places],
	);
	const option = (key: string): Option => {
		const o = keyOption(props, key, key);
		return {
			...o,
			onPress: () => {
				o.onPress();
				setTyped("");
			},
		};
	};

	const q = typed.trim().toLowerCase();
	const found = q
		? [
				...cities.filter((c) => c.toLowerCase().startsWith(q)),
				...cities.filter(
					(c) => !c.toLowerCase().startsWith(q) && c.toLowerCase().includes(q),
				),
			]
		: [];
	// Cities chosen by name stay in sight above the parts.
	const named = filters.where.filter((k) => !k.includes("|"));

	return (
		<>
			<TypeField value={typed} onChange={setTyped} placeholder="Type a city" />
			{q ? (
				found.length > 0 ? (
					<Cells columns={2}>
						{found.map((c) => (
							<Cell key={c} o={option(c)} />
						))}
					</Cells>
				) : (
					<Text style={rowStyles.none}>
						No city by that name has a film yet.
					</Text>
				)
			) : (
				<>
					{named.length > 0 && (
						<View style={styles.loose}>
							<Cells columns={2}>
								{named.map((c) => (
									<Cell key={c} o={option(c)} />
								))}
							</Cells>
						</View>
					)}
					<Parts {...props} />
				</>
			)}
			<Work {...props} />
		</>
	);
}

// ─── Atlanta ─────────────────────────────────────────────────────────────────

interface Part {
	part: Region;
	/** Its cities, most places first, as Where keys ("Suwanee|north"). */
	keys: string[];
}

const cityOf = (key: string) => key.slice(0, key.indexOf("|"));

/** The parts of Atlanta the communities are in, the most first, and all their cities the same way. */
function citiesByPart(places: readonly FinderPlace[]): {
	parts: Part[];
	cities: string[];
} {
	const inPart = new Map<string, number>();
	const byPart = new Map<Region, number>();
	const byCity = new Map<string, number>();
	for (const p of places) {
		const part = p.level ? undefined : regionOf(p.features);
		if (!part) continue;
		const key = cityInPartKey(p.city, part);
		inPart.set(key, (inPart.get(key) ?? 0) + 1);
		byPart.set(part, (byPart.get(part) ?? 0) + 1);
		byCity.set(p.city, (byCity.get(p.city) ?? 0) + 1);
	}
	const most = (counts: Iterable<[string, number]>) =>
		[...counts]
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([k]) => k);
	return {
		parts: [...byPart]
			.sort((a, b) => b[1] - a[1])
			.map(([part]) => ({
				part,
				keys: most([...inPart].filter(([k]) => k.endsWith(`|${part}`))),
			})),
		cities: most(byCity),
	};
}

function Parts(props: Props) {
	const { places, filters } = props;
	const [open, setOpen] = useState<Region | null>(null);
	const { parts } = useMemo(() => citiesByPart(places), [places]);
	return parts.map(({ part, keys }) => {
		const whole = filters.where.includes(partKey(part));
		const picked = keys.filter((k) => filters.where.includes(k));
		const isOpen = open === part;
		return (
			<View key={part} style={styles.row}>
				<Pressable
					style={rowStyles.head}
					onPress={() => setOpen(isOpen ? null : part)}
					accessibilityRole="button"
					accessibilityState={{ expanded: isOpen }}
				>
					<View style={rowStyles.words}>
						<Text style={rowStyles.name}>{REGION_LABEL[part]}</Text>
						<Text
							style={[
								rowStyles.sub,
								(whole || picked.length > 0) && rowStyles.set,
							]}
							numberOfLines={1}
						>
							{whole
								? "All of it"
								: (picked.length > 0 ? picked : keys).map(cityOf).join(", ")}
						</Text>
					</View>
					<Text style={[rowStyles.chevron, isOpen && styles.chevronOpen]}>
						›
					</Text>
				</Pressable>
				{isOpen && (
					<View style={styles.cells}>
						<Cells columns={1}>
							<Cell
								o={keyOption(
									props,
									partKey(part),
									`All of ${REGION_LABEL[part]}`,
								)}
							/>
						</Cells>
						<Cells columns={2}>
							{keys.map((k) => (
								<Cell key={k} o={keyOption(props, k, cityOf(k))} />
							))}
						</Cells>
					</View>
				)}
			</View>
		);
	});
}

function Work(props: Props) {
	const { filters, onChange } = props;
	return (
		<>
			<Group title="Close to work" />
			<Question label="Where is work?">
				<Cells columns={2}>
					{WORK_PLACES.map((to) => (
						<Cell
							key={to}
							o={{
								key: to,
								label: WORK_LABEL[to],
								on: filters.commute?.to === to,
								// A place of work narrows nothing until a most is chosen.
								left: 1,
								onPress: () =>
									onChange({
										commute:
											filters.commute?.to === to
												? null
												: { to, max: filters.commute?.max ?? null },
									}),
							}}
						/>
					))}
				</Cells>
			</Question>
			<Question label="Rush-hour drive, at most">
				<Bar options={rushOptions(props, filters.commute?.to)} />
			</Question>
		</>
	);
}

function rushOptions(props: Props, to: WorkPlace | undefined): Option[] {
	const { places, filters, onChange } = props;
	return RUSH_MAX_OPTIONS.map((o) => ({
		key: `rush:${o.value}`,
		label: o.label,
		on: filters.commute?.max === o.value,
		// No place of work yet: nothing to time the drive to.
		left:
			to === undefined
				? 0
				: leftWith(places, filters, "all", { commute: { to, max: o.value } }),
		onPress: () => {
			if (to === undefined) return;
			onChange({
				commute: { to, max: filters.commute?.max === o.value ? null : o.value },
			});
		},
	}));
}

const PHOTO = 40;

const styles = StyleSheet.create({
	title: { ...textStyles.sectionHead, color: colors.ink },
	loose: { paddingTop: 6, paddingBottom: 6 },
	row: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	cells: { gap: 8, paddingTop: 2, paddingBottom: 14 },
	whole: { paddingBottom: 10 },
	chevronOpen: { transform: [{ rotate: "90deg" }] },
	photo: {
		width: PHOTO,
		height: PHOTO,
		borderRadius: PHOTO / 2,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	faint: { opacity: 0.35 },
	tick: {
		width: 24,
		height: 24,
		borderRadius: 12,
		borderWidth: 1.5,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	tickTxt: { color: colors.surface, fontSize: 13, fontWeight: "700" },
	ask: { gap: 4 },
});
