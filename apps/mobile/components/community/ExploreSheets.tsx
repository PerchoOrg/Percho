import {
	type CommunityHomeFacts,
	type CommunityProfile,
	type CommunityRank,
	communityPrice,
} from "@percho/shared/community-profile";
/**
 * What a tile on the community explore page opens (phase339): the full chart
 * behind the tile's finding, in a bottom sheet.
 *
 * The page is one screen because nobody reads eight sections (owner
 * 2026-11-15); the charts that prove each finding live here, on demand.
 */
import { usdShort } from "@percho/shared/money";
import { rankShare, topShare } from "@percho/shared/rank-share";
import {
	rankState,
	schoolGradeNote,
	schoolWord,
} from "@percho/shared/school-grade";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
	type EventView,
	type ExploreTileKey,
	type NearbyView,
	againstBaseline,
	axisTop,
	closeBy,
	homeRanks,
	otherRanks,
	priceBasis,
	rankGroups,
	schoolName,
	schoolRanks,
} from "../../lib/community/explore";
import { homeFactRows } from "../../lib/community/home-facts";
import { openLink } from "../../lib/open-link";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { Ring } from "../charts/Marks";
import { Lines } from "./ExploreCharts";
import { parts } from "./ExploreParts";

const open = (url: string) => void openLink(url);
const LINK_MARK = " ↗";

/**
 * Rows of standing: what is ranked, and the rank as a share ("Top 38%") over
 * what it is a share of ("of 1,220 in GA" — the count lives here, not on the
 * tile). No dot on a line: the share already says it (owner 2026-11-22).
 *
 * `named` rows are schools — their `note` is the school's name and leads, with
 * the level beneath; any other row leads with its label.
 */
function RankRows({
	rows,
	named,
}: { rows: readonly CommunityRank[]; named?: boolean }) {
	return (
		<>
			{rows.map((r) => (
				<View key={`${r.group}-${r.label}`} style={styles.rankRow}>
					<View style={styles.rankLeft}>
						<Text style={styles.rowTitle}>
							{named ? (r.note ?? r.label) : r.label}
						</Text>
						{named
							? !!r.note && (
									<Text style={styles.rowNote}>
										{r.label}
										{r.distance ? ` · ${r.distance}` : ""}
									</Text>
								)
							: !!r.note && <Text style={styles.rowNote}>{r.note}</Text>}
					</View>
					<View style={styles.rankRight}>
						<Text style={styles.rankValue}>{topShare(r)}</Text>
						<Text style={styles.rowNote}>{r.of}</Text>
					</View>
				</View>
			))}
		</>
	);
}

function Schools({ ranks }: { ranks: NonNullable<CommunityProfile["ranks"]> }) {
	const schools = schoolRanks(ranks);
	const rest = rankGroups(otherRanks(ranks));
	const best = Math.min(...schools.map(rankShare));
	const bestWord = schools.length > 0 ? schoolWord(best) : null;
	const state = rankState(schools[0]?.of);
	return (
		<>
			<Text style={styles.title}>Schools nearby</Text>
			{/* A ring a school (phase390): filled to its standing, the share
			    inside, the name and the distance under it. The Schools tile
			    drew these until it became one figure (phase1083). */}
			{schools.length > 0 && (
				<View style={[parts.cells, styles.rings]}>
					{schools.map((r) => (
						<View key={r.label} style={[parts.cell, parts.cellCenter]}>
							<Ring size={72} pct={100 - rankShare(r)}>
								<Text style={parts.ringTop}>Top</Text>
								<Text style={parts.ringValue}>{rankShare(r)}%</Text>
							</Ring>
							<Text
								style={[parts.cellName, parts.cellNameCenter]}
								numberOfLines={2}
							>
								{schoolName(r)}
							</Text>
							{!!r.distance && (
								<Text style={parts.cellLabel}>{r.distance}</Text>
							)}
						</View>
					))}
				</View>
			)}
			{schools.length > 0 && (
				<View style={styles.block}>
					<RankRows rows={schools} named />
					<Text style={styles.caption}>
						Among {state} schools at that level, by state test results.
					</Text>
					{/* The feed card's schools word (a letter from phase404.17 to
					    phase1100), with what it is a word for. */}
					{bestWord && (
						<Text style={styles.caption}>
							The best of them is in the top {best}% — {bestWord}.{" "}
							{schoolGradeNote(state)}
						</Text>
					)}
				</View>
			)}
			{(ranks.schools?.length ?? 0) > 0 && (
				<View style={styles.links}>
					{ranks.schools?.map((s) => (
						<Pressable
							key={s.url}
							hitSlop={6}
							onPress={() => open(s.url)}
							accessibilityRole="link"
						>
							<Text style={styles.link}>
								{s.name}
								{LINK_MARK}
							</Text>
						</Pressable>
					))}
				</View>
			)}
			{!!ranks.note && <Text style={styles.caption}>{ranks.note}</Text>}
			{/* What else a profile ranks — a community's size among its city's —
			    keeps a place under its own heading. */}
			{rest.map((g) => (
				<View key={g.group} style={[styles.block, styles.blockAfter]}>
					<Text style={styles.group}>{g.group}</Text>
					<RankRows rows={g.rows} />
				</View>
			))}
		</>
	);
}

/**
 * A price with no value history behind it (phase1191): the figure the tile
 * printed, and whose sales it is the middle of.
 */
function PriceOnly({ profile }: { profile: CommunityProfile }) {
	const price = communityPrice(profile);
	const line = priceBasis(profile);
	if (!price || !line) return null;
	return (
		<View style={styles.block}>
			<Text style={styles.big}>{usdShort(price.mid)}</Text>
			<Text style={styles.caption}>{line}</Text>
		</View>
	);
}

function HomeValue({
	homeValue,
	estimate,
	standing,
}: {
	homeValue: NonNullable<CommunityProfile["homeValue"]>;
	/** The community's own figure, and how it was arrived at. */
	estimate: CommunityProfile["estimate"];
	/** Where the value and its growth stand among their peers. */
	standing: readonly CommunityRank[];
}) {
	const { series } = homeValue;
	const values = series.map((p) => p.value);
	const baseline = series.map((p) => p.baseline);
	const max = axisTop([...values, ...baseline]);
	const first = series[0];
	const last = series[series.length - 1];
	const mid = series[Math.floor((series.length - 1) / 2)];
	const against = againstBaseline(homeValue);
	// Where a line ends, as a share of the chart's height from the top.
	const endAt = (v: number) => `${(1 - v / max) * 100}%` as const;
	return (
		<>
			{estimate && (
				<View style={styles.block}>
					<Text style={styles.big}>{estimate.display}</Text>
					<Text style={styles.caption}>
						{estimate.label} · {estimate.basis}
					</Text>
				</View>
			)}
			<Text style={styles.title}>{homeValue.headline}</Text>
			<View style={styles.block}>
				<View style={styles.chart}>
					<View style={styles.plot}>
						{[max, max / 2].map((v) => (
							<View key={v} style={[styles.gridline, { top: endAt(v) }]}>
								<Text style={styles.gridLabel}>{usdShort(v)}</Text>
							</View>
						))}
						<View style={styles.baselineRule} />
						<Lines
							height={CHART_H}
							max={max}
							series={[
								{
									values: baseline,
									color: colors.seriesMuted,
									weight: 2,
									endDot: true,
								},
								{ values, color: colors.accent, weight: 2.5, endDot: true },
							]}
						/>
					</View>
					{last && (
						<>
							<Text style={[styles.endValue, { top: endAt(last.value) }]}>
								{usdShort(last.value)}
							</Text>
							<Text
								style={[
									styles.endValue,
									styles.endBaseline,
									{ top: endAt(last.baseline) },
								]}
							>
								{usdShort(last.baseline)}
							</Text>
						</>
					)}
				</View>
				<View style={styles.years}>
					<Text style={styles.rowNote}>{first?.year}</Text>
					<Text style={styles.rowNote}>{mid?.year}</Text>
					<Text style={styles.rowNote}>{last?.year}</Text>
				</View>
				<View style={styles.key}>
					<View style={[styles.keyDot, { backgroundColor: colors.accent }]} />
					<Text style={styles.rowNote}>{homeValue.area}</Text>
					<View
						style={[
							styles.keyDot,
							styles.keyGap,
							{ backgroundColor: colors.seriesMuted },
						]}
					/>
					<Text style={styles.rowNote}>{homeValue.baseline}</Text>
				</View>
				{/* How far apart the two lines end — the tile's second line
				    until phase1083. */}
				{against && <Text style={styles.caption}>{against}</Text>}
			</View>
			{standing.length > 0 && (
				<View style={styles.block}>
					<RankRows rows={standing} />
				</View>
			)}
		</>
	);
}

/**
 * What a month of owning costs before the mortgage (phase370). It was the
 * last block of the home value sheet; the page gives it its own tile, so it
 * has its own sheet.
 */
export function HoldingCost({
	holding,
}: {
	holding: NonNullable<NonNullable<CommunityProfile["homeValue"]>["holding"]>;
}) {
	const total = holding.rows.reduce((a, r) => a + r.usd, 0);
	return (
		<>
			<Text style={styles.title}>What it costs to hold</Text>
			<View style={styles.block}>
				<Text style={styles.big}>{holding.display}</Text>
				<Text style={styles.caption}>{holding.basis}</Text>
				<View style={styles.costBar}>
					{holding.rows.map((r, i) => (
						<View
							key={r.label}
							style={[
								styles.costPart,
								{ flex: r.usd / (total || 1) },
								i === 0 && styles.costLead,
							]}
						/>
					))}
				</View>
				{holding.rows.map((r, i) => (
					<View key={r.label} style={styles.costRow}>
						<View style={[styles.costSwatch, i === 0 && styles.costLead]} />
						<Text style={styles.costLabel}>
							{r.label}
							{!!r.note && <Text style={styles.rowNote}>{`  ${r.note}`}</Text>}
						</Text>
						<Text style={styles.costValue}>${r.usd}</Text>
					</View>
				))}
			</View>
		</>
	);
}

/**
 * Facts about the place: how far help is, and FEMA's flood zone. Crime
 * figures are not here and not on the page; the agencies' own map is a link
 * (owner 2026-11-22 — `packages/shared/src/community-profile.ts`).
 */
function Safety({
	safety,
	links,
}: {
	safety: NonNullable<CommunityProfile["safety"]>;
	links: NonNullable<CommunityProfile["links"]>;
}) {
	return (
		<>
			<Text style={styles.title}>Safety</Text>
			<View style={styles.block}>
				{safety.rows.map((r) => (
					<View key={r.label} style={styles.rankRow}>
						<View style={styles.safetyLeft}>
							<Text style={styles.rowNote}>{r.label}</Text>
							<Text style={styles.rowTitle}>{r.name}</Text>
						</View>
						{!!r.note && <Text style={styles.rankValue}>{r.note}</Text>}
					</View>
				))}
				<Text style={styles.caption}>
					Distances are straight-line from the community. The flood zone is
					FEMA's at the community's point on the map; one lot's can differ.
				</Text>
			</View>
			<Text style={styles.caption}>
				Percho does not show crime figures. The agencies publish their own:
			</Text>
			<View style={styles.links}>
				{links.map((l) => (
					<Pressable
						key={l.url}
						onPress={() => open(l.url)}
						accessibilityRole="link"
						hitSlop={6}
					>
						<Text style={styles.link}>
							{l.label}
							{LINK_MARK}
						</Text>
					</Pressable>
				))}
			</View>
		</>
	);
}

function Dues({ dues }: { dues: NonNullable<CommunityProfile["dues"]> }) {
	return (
		<>
			<Text style={styles.title}>{dues.headline}</Text>
			<View style={styles.columns}>
				<View style={[styles.block, styles.column]}>
					<Text style={[styles.columnHead, styles.pos]}>In your dues</Text>
					<Text style={styles.amount}>
						{dues.display}
						<Text style={styles.rowNote}>{`  ${dues.period}`}</Text>
					</Text>
					{dues.included.map((it) => (
						<View key={it.title} style={styles.item}>
							<Text style={styles.rowTitle}>{it.title}</Text>
							{!!it.note && <Text style={styles.rowNote}>{it.note}</Text>}
						</View>
					))}
				</View>
				<View style={[styles.block, styles.column]}>
					<Text style={[styles.columnHead, styles.watch]}>
						Separate, optional
					</Text>
					<Text style={styles.amount}>
						Extra
						<Text style={styles.rowNote}>{"  ask each"}</Text>
					</Text>
					{dues.separate.map((it) => (
						<View key={it.title} style={styles.item}>
							<Text style={styles.rowTitle}>{it.title}</Text>
							{!!it.note && <Text style={styles.rowNote}>{it.note}</Text>}
							{!!it.url && (
								<Pressable
									hitSlop={6}
									onPress={() => it.url && open(it.url)}
									accessibilityRole="link"
								>
									<Text style={[styles.link, styles.itemLink]}>
										Its site{LINK_MARK}
									</Text>
								</Pressable>
							)}
						</View>
					))}
				</View>
			</View>
		</>
	);
}

/**
 * The drive to the highway, then the nearest place of each kind the film
 * visits — the Convenience tile's rows until phase1083. They took the place
 * of a dot for every stop, tapped for its name (owner 2026-12-20 「全部按照
 * 推荐的做」 on `/demos/app-subtraction-v1`): the film's own progress bar,
 * place label and closing page already show its stops.
 */
function Nearby({
	view,
	highway,
}: {
	view: NearbyView;
	/** The drive to the highway, and how it was measured. */
	highway: CommunityProfile["highway"];
}) {
	return (
		<>
			<Text style={styles.title}>Convenience</Text>
			{highway && (
				<View style={styles.block}>
					<Text style={styles.big}>{highway.display}</Text>
					<Text style={styles.caption}>
						{highway.label} · {highway.basis}
					</Text>
				</View>
			)}
			<View style={styles.block}>
				{closeBy(view).map((s) => (
					<View key={s.group} style={styles.rankRow}>
						<View style={styles.safetyLeft}>
							<Text style={styles.rowNote}>{s.group}</Text>
							<Text style={styles.rowTitle}>{s.name}</Text>
						</View>
						<Text style={styles.rankValue}>{s.miles} mi</Text>
					</View>
				))}
				<Text style={styles.caption}>
					The nearest of each kind the film visits.
				</Text>
			</View>
		</>
	);
}

function Events({ events }: { events: readonly EventView[] }) {
	return (
		<>
			<Text style={styles.title}>Coming up</Text>
			<View style={styles.block}>
				{events.map((e, i) => (
					<Pressable
						key={e.key}
						style={[styles.event, i > 0 && styles.eventRule]}
						onPress={() => e.url && open(e.url)}
						disabled={!e.url}
						accessibilityRole={e.url ? "link" : "text"}
					>
						<View style={styles.date}>
							<Text style={styles.dateMonth}>{e.month}</Text>
							<Text style={styles.dateDay}>{e.day}</Text>
						</View>
						<View style={styles.eventText}>
							<Text style={styles.rowTitle}>{e.title}</Text>
							<Text style={styles.rowNote}>
								{e.when} · {e.where}
							</Text>
						</View>
						{!!e.url && <Text style={styles.link}>↗</Text>}
					</Pressable>
				))}
			</View>
		</>
	);
}

/** The body of the sheet a tile opens. */
/**
 * What the homes sold here are (phase743): kinds, year built, size, lot, the
 * association's dues and what it shares — each as most homes here are. The
 * figures Search finds the place by. No line on where they come from (owner,
 * 2026-12-07: 「最底下的数据来源删除不用给user看这个」).
 */
function Homes({ facts }: { facts: CommunityHomeFacts }) {
	return (
		<>
			<Text style={styles.title}>Homes here</Text>
			<View style={styles.block}>
				{homeFactRows(facts).map((r) => (
					<View key={r.label} style={styles.rankRow}>
						<Text style={styles.rowNote}>{r.label}</Text>
						<Text style={[styles.rankValue, styles.homesValue]}>{r.value}</Text>
					</View>
				))}
			</View>
		</>
	);
}

export function ExploreSheet({
	which,
	profile,
	nearby,
	events,
}: {
	which: ExploreTileKey;
	profile: CommunityProfile;
	nearby: NearbyView | null;
	events: readonly EventView[];
}) {
	return (
		<ScrollView
			contentContainerStyle={styles.body}
			showsVerticalScrollIndicator={false}
		>
			{which === "schools" && profile.ranks && (
				<Schools ranks={profile.ranks} />
			)}
			{which === "homeValue" && profile.homeValue && (
				<HomeValue
					homeValue={profile.homeValue}
					estimate={profile.estimate}
					standing={homeRanks(profile.ranks)}
				/>
			)}
			{which === "homeValue" && !profile.homeValue && (
				<PriceOnly profile={profile} />
			)}
			{which === "safety" && profile.safety && (
				<Safety
					safety={profile.safety}
					links={(profile.links ?? []).filter((l) => l.group === "Safety")}
				/>
			)}
			{which === "cost" && profile.homeValue?.holding && (
				<HoldingCost holding={profile.homeValue.holding} />
			)}
			{which === "dues" && profile.dues && <Dues dues={profile.dues} />}
			{which === "homes" && profile.homeFacts && (
				<Homes facts={profile.homeFacts} />
			)}
			{which === "nearby" && nearby && (
				<Nearby view={nearby} highway={profile.highway} />
			)}
			{which === "events" && <Events events={events} />}
		</ScrollView>
	);
}

const CHART_H = 150;
const END_LABEL_W = 50;

const styles = StyleSheet.create({
	body: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36 },
	title: { ...textStyles.title2, color: colors.ink, marginBottom: 12 },
	/** The schools' rings, on the sheet's white above their rows. */
	rings: { marginTop: 0, marginBottom: 14 },
	// The sheet is white; its blocks are the page's paper, recessed.
	block: {
		backgroundColor: colors.bg,
		borderRadius: radii.btn,
		padding: 14,
		marginBottom: 10,
	},
	// A block that follows loose text (a caption, a row of links), not another block.
	blockAfter: { marginTop: 12 },
	group: {
		...textStyles.caption,
		fontSize: 12,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 2,
	},
	caption: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 20,
		color: colors.ink2,
		marginTop: 8,
	},
	rowTitle: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
	},
	rowNote: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	link: {
		...textStyles.footnote,
		fontSize: 15,
		fontWeight: "500",
		color: colors.accent,
	},
	links: {
		flexDirection: "row",
		flexWrap: "wrap",
		columnGap: 14,
		rowGap: 8,
		marginTop: 2,
	},

	rankRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 7,
	},
	safetyLeft: { flex: 1, minWidth: 0, gap: 1 },
	rankLeft: { flex: 1, minWidth: 0 },
	rankRight: { alignItems: "flex-end" },
	rankValue: {
		...textStyles.headline,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	/** A "Homes here" figure: to the right of its label, wrapping under itself. */
	homesValue: { flex: 1, textAlign: "right" },

	chart: { height: CHART_H, marginTop: 6 },
	plot: {
		position: "absolute",
		left: 0,
		right: END_LABEL_W,
		top: 0,
		bottom: 0,
	},
	gridline: {
		position: "absolute",
		left: 0,
		right: 0,
		height: StyleSheet.hairlineWidth,
		backgroundColor: colors.border,
	},
	gridLabel: {
		...textStyles.footnote,
		fontSize: 12,
		color: colors.ink2,
		position: "absolute",
		left: 0,
		top: 2,
	},
	baselineRule: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: StyleSheet.hairlineWidth,
		backgroundColor: colors.border,
	},
	endValue: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "700",
		color: colors.ink,
		position: "absolute",
		right: 0,
		width: END_LABEL_W - 8,
		marginTop: -8,
	},
	endBaseline: { fontWeight: "400", color: colors.ink2 },
	years: {
		flexDirection: "row",
		justifyContent: "space-between",
		marginRight: END_LABEL_W,
		marginTop: 6,
	},
	key: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
	keyDot: { width: 10, height: 10, borderRadius: 5 },
	keyGap: { marginLeft: 10 },

	big: { ...textStyles.display, fontSize: 34, color: colors.ink },
	costBar: {
		flexDirection: "row",
		gap: 2,
		height: 14,
		marginTop: 12,
		marginBottom: 8,
	},
	costPart: { backgroundColor: colors.seriesMuted, borderRadius: 3 },
	costLead: { backgroundColor: colors.accent },
	costRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingVertical: 4,
	},
	costSwatch: {
		width: 10,
		height: 10,
		borderRadius: 3,
		backgroundColor: colors.seriesMuted,
	},
	costLabel: {
		...textStyles.footnote,
		fontSize: 16,
		color: colors.ink,
		flex: 1,
	},
	costValue: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},

	columns: { flexDirection: "row", gap: 10 },
	column: { flex: 1, padding: 12 },
	columnHead: { ...textStyles.caption, fontSize: 12 },
	pos: { color: colors.pos },
	watch: { color: colors.watch },
	amount: {
		...textStyles.title2,
		fontSize: 22,
		color: colors.ink,
		marginTop: 2,
		marginBottom: 4,
	},
	item: {
		paddingVertical: 8,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		gap: 1,
	},
	itemLink: { fontSize: 14, marginTop: 2 },

	event: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
	},
	eventRule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	eventText: { flex: 1, minWidth: 0, gap: 1 },
	date: {
		width: 46,
		height: 50,
		borderRadius: 12,
		backgroundColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	dateMonth: {
		...textStyles.caption,
		fontSize: 12,
		letterSpacing: 0.8,
		color: colors.ink2,
	},
	dateDay: { ...textStyles.title2, fontSize: 21, color: colors.ink },
});

/**
 * The sheets' own type and layout — the body's padding, the title, a block,
 * a row's title and note, a figure at a row's right, a caption — for a sheet
 * drawn outside this file: a metro area's (phase1465), so that it is set in
 * what a community's is.
 */
export const sheetParts = styles;
