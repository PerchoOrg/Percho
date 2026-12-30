/**
 * The sections of a city's Explore page (phase1551): Price, Communities,
 * Life, Schools, Convenience, Work, Getting around, Crime, People — a card
 * each, one under another, under the page's Facts; then What's next and one
 * rating of natural hazards.
 *
 * They stand where the page had five small tiles that each opened a sheet
 * (phase1083). The cards are a community's (`ExploreSections.tsx`, owner
 * 2026-12-30: 「不错 类似这个现在设计city和metro area的explore」) and so are the
 * rules: a section tells one thing, and a buyer who taps nothing has been
 * shown it. The forms are the ones on `/demos/explore-city-area-v2`. What
 * each says is `lib/city/sections.ts`; this only draws it.
 *
 * One thing opens: the corner of Schools, onto every school and the state
 * ranks (his 「全部学校的名单可以放在学校那部分的右上角，可以点击的链接」).
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { hazardLevel } from "../../lib/city/page";
import {
	type CityConvenienceView,
	type CityPriceView,
	type CityRouteView,
	type CitySchoolsView,
	type CityWorkView,
	type CommunitiesView,
	type HazardView,
	type LifeView,
	type PeopleView,
	cityCommunities,
	cityConvenience,
	cityCrime,
	cityHazards,
	cityLife,
	cityPeople,
	cityPrice,
	cityRoute,
	citySchools,
	cityWork,
} from "../../lib/city/sections";
import { openPlace } from "../../lib/place/open-card";
import { colors, explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { Pips } from "../charts/Marks";
import { BarRows, Caption, Figures, RulerLine } from "../charts/SectionMarks";
import {
	Card,
	Chips,
	CrimeSection,
	Spark,
	Strip,
	sectionStyles as shared,
} from "../community/ExploreSections";
import { PaymentCalculator } from "../community/PaymentCalculator";
import { SectionGlyph } from "../community/SectionGlyph";
import { PlanList } from "./CityCharts";

function PriceSection({ view, place }: { view: CityPriceView; place: string }) {
	return (
		<Card icon="tag" title="Price">
			<Text style={shared.amount}>{view.amount}</Text>
			<Text style={shared.line}>{view.line}</Text>
			{view.peers && (
				<>
					<RulerLine ruler={view.peers.ruler} />
					<Text style={shared.source}>{view.peers.note}</Text>
				</>
			)}
			{view.calc && (
				<PaymentCalculator
					calc={view.calc}
					place={place}
					after="A community's HOA is on its own page."
				/>
			)}
		</Card>
	);
}

function CommunitiesSection({ view }: { view: CommunitiesView }) {
	return (
		<Card icon="home" title="Communities" corner={view.corner}>
			<Strip>
				{view.rows.map((c) => (
					<Pressable
						key={c.slug}
						style={({ pressed }) => [shared.photo, pressed && styles.pressed]}
						onPress={() => void openPlace([], `/community/${c.slug}`, "feed")}
						accessibilityRole="link"
					>
						<Image source={{ uri: c.photo }} style={shared.photoImage} />
						<Text style={shared.photoName} numberOfLines={2}>
							{c.name}
						</Text>
						{!!c.price && <Text style={styles.price}>{c.price}</Text>}
					</Pressable>
				))}
			</Strip>
		</Card>
	);
}

function LifeSection({ view }: { view: LifeView }) {
	return (
		<Card icon="star" title="Life">
			<Strip>
				{view.photos.map((p) => (
					<View key={p.label} style={shared.photo}>
						<Image source={{ uri: p.url }} style={shared.photoImage} />
						<Text style={shared.photoName} numberOfLines={2}>
							{p.label}
						</Text>
					</View>
				))}
			</Strip>
			{!!view.line && <Text style={shared.under}>{view.line}</Text>}
		</Card>
	);
}

/** Where on a level's line a share sits: a little in from each end. */
const dotAt = (share: number) => `${2 + share * 0.96}%` as const;

function SchoolsSection({
	view,
	onAll,
}: { view: CitySchoolsView; onAll: () => void }) {
	return (
		<Card
			icon="school"
			title="Schools"
			corner={view.link}
			onCorner={view.link ? onAll : undefined}
		>
			{view.levels.length > 0 && (
				<>
					<Text style={shared.measure}>
						{`among ${view.state} public schools`}
					</Text>
					{view.levels.map((l) => (
						<View key={l.level} style={styles.level}>
							<View style={styles.levelHead}>
								<Text style={styles.levelName}>{l.level}</Text>
								<Text style={styles.levelCount} numberOfLines={1}>
									{l.count}
								</Text>
							</View>
							<View style={styles.dots}>
								<View style={styles.dotsLine} />
								<View style={[styles.tick, { left: dotAt(10) }]} />
								<View style={[styles.tick, { left: dotAt(50) }]} />
								{l.shares.map((share, i) => (
									<View
										// Dots on a line: the position is the identity.
										// biome-ignore lint/suspicious/noArrayIndexKey: see above
										key={i}
										style={[styles.schoolDot, { left: dotAt(share) }]}
									/>
								))}
							</View>
						</View>
					))}
					<View style={styles.axis}>
						<Text style={[styles.axisWord, { left: dotAt(0) }]}>Best</Text>
						<Text style={[styles.axisWord, { left: dotAt(10) }]}>Top 10%</Text>
						<Text style={[styles.axisWord, { left: dotAt(50) }]}>Top half</Text>
					</View>
					<Caption>Highest at each level</Caption>
					{view.levels.map((l) => (
						<View key={l.level} style={styles.best}>
							<Text style={styles.bestLevel}>{l.level}</Text>
							<Text style={styles.bestName} numberOfLines={1}>
								{l.best.name}
							</Text>
							<Text style={styles.bestShare}>{l.best.share}</Text>
						</View>
					))}
				</>
			)}
			{view.ranked.map((s) => (
				<View key={s.name} style={styles.ranked}>
					<Text style={styles.rank}>{s.rank}</Text>
					<View style={styles.rankedWords}>
						<Text style={styles.bestName} numberOfLines={1}>
							{s.name}
						</Text>
						<Text style={styles.levelCount}>{s.note}</Text>
					</View>
				</View>
			))}
			{view.graduation && (
				<>
					<Caption>{view.graduation.measure}</Caption>
					<BarRows rows={view.graduation.rows} name={112} />
				</>
			)}
		</Card>
	);
}

function ConvenienceSection({ view }: { view: CityConvenienceView }) {
	return (
		<Card icon="pin" title="Convenience" corner="in and around town">
			{view.rows.map((r) => (
				<View key={r.kind} style={styles.kind}>
					<View style={styles.kindMark}>
						<SectionGlyph name={r.icon} size={15} />
					</View>
					<View style={styles.kindWords}>
						<Text style={styles.kindName}>{r.kind}</Text>
						<Text style={styles.kindPlaces}>{r.names}</Text>
					</View>
				</View>
			))}
		</Card>
	);
}

/** The largest fields, darkest first; the rest is the track's own grey. */
const FIELD_INK = [colors.accent, explore.costBar2, explore.costBar4];

function WorkSection({ view }: { view: CityWorkView }) {
	const { employers, fields } = view;
	return (
		<Card icon="work" title="Work">
			<Figures figures={view.figures} />
			{employers && (
				<>
					<Caption>{employers.caption}</Caption>
					<BarRows
						rows={employers.rows.map((r) => ({
							who: r.name,
							display: r.people,
							share: r.share,
						}))}
						name={150}
						figure={46}
					/>
				</>
			)}
			{fields && (
				<>
					<Caption>What residents do</Caption>
					<View style={styles.stack}>
						{fields.rows.map((f, i) => (
							<View
								key={f.name}
								style={{ flex: f.pct, backgroundColor: FIELD_INK[i] }}
							/>
						))}
						<View style={{ flex: fields.rest }} />
					</View>
					{fields.rows.map((f, i) => (
						<View key={f.name} style={styles.field}>
							<View
								style={[styles.fieldDot, { backgroundColor: FIELD_INK[i] }]}
							/>
							<Text style={styles.fieldName}>{f.name}</Text>
							<Text style={styles.fieldShare}>{f.pct}%</Text>
						</View>
					))}
					<View style={styles.field}>
						<View style={styles.fieldDot} />
						<Text style={styles.fieldName}>Everything else</Text>
						<Text style={styles.fieldShare}>{fields.rest}%</Text>
					</View>
				</>
			)}
			{!!view.source && <Text style={shared.source}>{view.source}</Text>}
		</Card>
	);
}

function RouteSection({ view }: { view: CityRouteView }) {
	const half = `${50 / view.stops.length}%` as const;
	return (
		<Card icon="car" title="Getting around" corner="by car on a weekday">
			<View style={shared.route}>
				{view.stops.length > 1 && (
					<View style={[shared.road, { left: half, right: half }]} />
				)}
				{view.stops.map((s) => (
					<View key={s.name} style={shared.stop}>
						<View style={shared.stopMark}>
							<SectionGlyph name={s.icon} />
						</View>
						<View style={shared.stopFigure}>
							<Text style={shared.stopMinutes}>{s.minutes}</Text>
							<Text style={shared.stopUnit}>min</Text>
						</View>
						<Text style={shared.stopName} numberOfLines={1}>
							{s.name}
						</Text>
						{!!s.range && (
							<Text style={shared.stopRush} numberOfLines={1}>
								{s.range}
							</Text>
						)}
					</View>
				))}
			</View>
			{view.notes.length > 0 && (
				<Text style={shared.under}>{view.notes.join(" · ")}</Text>
			)}
		</Card>
	);
}

function PeopleSection({ view }: { view: PeopleView }) {
	const { trend } = view;
	return (
		<Card icon="users" title="People">
			<Text style={shared.amount}>{view.amount}</Text>
			<Text style={shared.line}>{view.line}</Text>
			{trend && (
				<View style={shared.trend}>
					<Spark values={trend.values} />
					<View style={shared.trendWords}>
						<View style={shared.trendTop}>
							<Text style={shared.trendChange}>{trend.change}</Text>
							<Text style={shared.trendSince}>{trend.since}</Text>
						</View>
						<Text style={shared.trendBasis}>{trend.basis}</Text>
					</View>
				</View>
			)}
			{view.rows.map((r) => (
				<View key={r.label}>
					<Caption>{r.label}</Caption>
					<BarRows rows={r.bars} figure={66} />
				</View>
			))}
			{!!view.source && <Text style={shared.source}>{view.source}</Text>}
		</Card>
	);
}

function NextSection({ planning }: { planning: CityDetailDTO["planning"] }) {
	return (
		<Card icon="next" title="What's next">
			<PlanList planning={planning} plain />
		</Card>
	);
}

function HazardSection({ view }: { view: HazardView }) {
	return (
		<Card icon="storm" title="Natural hazards">
			<View style={styles.hazard}>
				<Text style={shared.amount}>{view.overall}</Text>
				<Pips level={hazardLevel(view.overall)} />
			</View>
			<Text style={shared.line}>
				FEMA's rating of the area, against the rest of the country
			</Text>
			{view.highest.length > 0 && (
				<>
					<Caption>Rated moderate or higher here</Caption>
					<Chips chips={view.highest} />
				</>
			)}
			<Text style={shared.source}>{view.source}</Text>
		</Card>
	);
}

export function CitySections({
	data,
	onSchools,
}: {
	data: CityDetailDTO;
	/** Open every school and the state ranks: the one link the sections have. */
	onSchools: () => void;
}) {
	const price = useMemo(() => cityPrice(data), [data]);
	const communities = useMemo(() => cityCommunities(data), [data]);
	const life = useMemo(() => cityLife(data), [data]);
	const schools = useMemo(() => citySchools(data), [data]);
	const convenience = useMemo(() => cityConvenience(data), [data]);
	const work = useMemo(() => cityWork(data), [data]);
	const route = useMemo(() => cityRoute(data), [data]);
	const crime = useMemo(() => cityCrime(data), [data]);
	const people = useMemo(() => cityPeople(data), [data]);
	const hazards = useMemo(() => cityHazards(data), [data]);
	return (
		<View style={shared.sections}>
			{price && <PriceSection view={price} place={data.name} />}
			{communities && <CommunitiesSection view={communities} />}
			{life && <LifeSection view={life} />}
			{schools && <SchoolsSection view={schools} onAll={onSchools} />}
			{convenience && <ConvenienceSection view={convenience} />}
			{work && <WorkSection view={work} />}
			{route && <RouteSection view={route} />}
			{crime && <CrimeSection view={crime} />}
			{people && <PeopleSection view={people} />}
			{/* After the nine, as he placed them (2026-12-30: 「放在后面」). */}
			{data.planning.length > 0 && <NextSection planning={data.planning} />}
			{hazards && <HazardSection view={hazards} />}
		</View>
	);
}

const styles = StyleSheet.create({
	pressed: { opacity: 0.6 },
	price: {
		...textStyles.note,
		fontSize: 12.5,
		lineHeight: 16,
		fontWeight: "700",
		color: colors.accent,
	},

	level: { marginTop: 7 },
	levelHead: { flexDirection: "row", alignItems: "baseline", gap: 8 },
	levelName: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "700",
		color: colors.ink,
	},
	levelCount: {
		...textStyles.note,
		fontSize: 12.5,
		color: colors.ink3,
		flex: 1,
	},
	dots: { height: 18, justifyContent: "center" },
	dotsLine: {
		height: 2,
		borderRadius: 1,
		backgroundColor: colors.border,
	},
	tick: {
		position: "absolute",
		top: 3,
		width: 1,
		height: 12,
		backgroundColor: colors.seriesMuted,
	},
	schoolDot: {
		position: "absolute",
		top: 5,
		width: 8,
		height: 8,
		marginLeft: -4,
		borderRadius: 4,
		backgroundColor: colors.accent,
		opacity: 0.55,
	},
	axis: { height: 16, marginTop: 1 },
	axisWord: {
		...textStyles.note,
		position: "absolute",
		top: 0,
		fontSize: 11.5,
		lineHeight: 15,
		color: colors.ink3,
		paddingLeft: 3,
	},
	best: { flexDirection: "row", alignItems: "baseline", gap: 8, minHeight: 22 },
	bestLevel: {
		...textStyles.note,
		fontSize: 12.5,
		color: colors.ink3,
		width: 76,
	},
	bestName: {
		...textStyles.footnote,
		fontSize: 13.5,
		fontWeight: "600",
		color: colors.ink,
		flex: 1,
	},
	bestShare: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "700",
		color: colors.accent,
		fontVariant: ["tabular-nums"],
	},
	ranked: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		minHeight: 40,
	},
	rank: {
		...textStyles.footnote,
		fontSize: 18,
		fontWeight: "800",
		color: colors.accent,
		width: 52,
		fontVariant: ["tabular-nums"],
	},
	rankedWords: { flex: 1, minWidth: 0 },

	kind: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 6,
	},
	kindMark: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	kindWords: { flex: 1, minWidth: 0 },
	kindName: {
		...textStyles.note,
		fontSize: 11.5,
		fontWeight: "700",
		letterSpacing: 0.5,
		textTransform: "uppercase",
		color: colors.ink3,
	},
	kindPlaces: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 18,
		color: colors.ink,
	},

	stack: {
		flexDirection: "row",
		height: 10,
		borderRadius: 5,
		overflow: "hidden",
		backgroundColor: colors.surface2,
		marginBottom: 6,
	},
	field: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 21 },
	fieldDot: {
		width: 8,
		height: 8,
		borderRadius: 4,
		backgroundColor: colors.surface2,
	},
	fieldName: {
		...textStyles.footnote,
		fontSize: 13,
		color: colors.ink,
		flex: 1,
	},
	fieldShare: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink2,
		fontVariant: ["tabular-nums"],
	},

	hazard: { flexDirection: "row", alignItems: "center", gap: 10 },
});
