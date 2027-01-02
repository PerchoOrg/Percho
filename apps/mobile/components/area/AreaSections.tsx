/**
 * The sections of a metro area's Explore page (phase1551): Where to live,
 * Price, Work, Getting around, Crime, Weather — a card each under the page's
 * Facts.
 *
 * They stand where the page had four small tiles that each opened a sheet
 * (phase1470). The cards and the rules are a community's and a city's
 * (`ExploreSections.tsx`, `CitySections.tsx`): a section tells one thing, and
 * a buyer who taps nothing has been shown it. The forms are the ones on
 * `/demos/explore-city-area-v2`, Crime's on `/demos/area-crime-v1`. What each says is `lib/area/sections.ts`.
 *
 * Where to live is a row of photographs a part (phase1579, "A" on
 * `/demos/area-cities-row-v1`), as Communities is on a city's page: the way on
 * from an area is to its cities, and a photograph opens the city's card.
 */
import type { AreaDetailDTO } from "@percho/shared/area";
import { useMemo, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import {
	type AreaCrimeView,
	type AreaFigureView,
	type AreaWeatherView,
	type AreaWhereView,
	type AreaWorkView,
	PIE,
	areaCommute,
	areaCrime,
	areaPrice,
	areaWeather,
	areaWhere,
	areaWork,
	markStarts,
	weatherChart,
} from "../../lib/area/sections";
import { smoothPath } from "../../lib/community/sections";
import type { SectionIcon } from "../../lib/community/sections";
import { openPlace } from "../../lib/place/open-card";
import { colors, explore, jobSlice } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { BarRows, Caption, Figures, RulerLine } from "../charts/SectionMarks";
import {
	Card,
	Chips,
	PAD,
	PriceSection,
	sectionStyles as shared,
} from "../community/ExploreSections";

const Gap = () => <View style={styles.gap} />;

/**
 * A part's cities, sideways. A list and not the `Strip` the other sections
 * have: Greater Atlanta's five rows hold 65 photographs, and only the ones
 * near the screen are fetched. The card opens in a deck of its row, so a
 * swipe there goes on to the next city of the same part.
 */
function CityRow({
	cards,
}: { cards: AreaWhereView["parts"][number]["cards"] }) {
	const paths = cards.map((c) => `/city/${c.slug}`);
	return (
		<FlatList
			horizontal
			data={cards}
			keyExtractor={(c) => c.slug}
			showsHorizontalScrollIndicator={false}
			style={[shared.strip, styles.row]}
			contentContainerStyle={styles.rowInner}
			ItemSeparatorComponent={Gap}
			initialNumToRender={5}
			windowSize={3}
			renderItem={({ item: c }) => (
				<Pressable
					style={({ pressed }) => [shared.photo, pressed && styles.pressed]}
					onPress={() => void openPlace(paths, `/city/${c.slug}`, "feed")}
					accessibilityRole="link"
				>
					{c.photo ? (
						<Image source={{ uri: c.photo }} style={shared.photoImage} />
					) : (
						<View style={shared.photoImage} />
					)}
					<Text style={shared.photoName} numberOfLines={2}>
						{c.name}
					</Text>
					{!!c.price && <Text style={styles.cityPrice}>{c.price}</Text>}
				</Pressable>
			)}
		/>
	);
}

function WhereSection({ view }: { view: AreaWhereView }) {
	return (
		<Card icon="map" title="Where to live" corner={view.corner}>
			{view.parts.map((p, i) => (
				<View key={p.name} style={[styles.part, i > 0 && styles.partNext]}>
					<Text style={styles.partName}>{p.name}</Text>
					{!!p.knownFor && <Text style={styles.partKnown}>{p.knownFor}</Text>}
					{p.cards.length > 0 && <CityRow cards={p.cards} />}
					{!!p.rest && <Text style={styles.rest}>{p.rest}</Text>}
				</View>
			))}
		</Card>
	);
}

/** A figure of the whole area, then the same by county: Getting around. */
function FigureSection({
	icon,
	title,
	view,
	name,
	figure,
}: {
	icon: SectionIcon;
	title: string;
	view: AreaFigureView;
	/** The bars' columns: a county's name, its figure. */
	name: number;
	figure: number;
}) {
	return (
		<Card
			icon={icon}
			title={title}
			corner={view.ruler || view.bars ? "by county" : undefined}
		>
			{!!view.amount && <Text style={shared.amount}>{view.amount}</Text>}
			<Text style={shared.line}>{view.line}</Text>
			{view.ruler && <RulerLine ruler={view.ruler} />}
			{view.bars && (
				<View style={styles.bars}>
					<BarRows rows={view.bars} name={name} figure={figure} />
				</View>
			)}
			{!!view.note && <Text style={shared.source}>{view.note}</Text>}
		</Card>
	);
}

/**
 * The jobs by field: each slice says its share, and beside the pie each field
 * says its jobs. On a narrow phone or in a longer language a name takes two
 * lines; the figures keep their column.
 */
function JobsPie({ fields }: { fields: AreaWorkView["fields"] }) {
	return (
		<View style={styles.pie}>
			<Svg width={PIE} height={PIE}>
				{fields.map((f, i) => (
					<Path
						key={f.who}
						d={f.d}
						fill={jobSlice[i]?.fill}
						stroke={colors.surface}
						strokeWidth={1.5}
					/>
				))}
				{fields.map((f, i) => (
					<SvgText
						key={f.who}
						x={f.x}
						// Quiet on the slice (owner, 2026-12-31: 「饼里的百分比不要太显眼」).
						y={f.y + 3.6}
						textAnchor="middle"
						fontSize={10}
						fill={jobSlice[i]?.ink}
						fillOpacity={0.75}
					>
						{f.percent}
					</SvgText>
				))}
			</Svg>
			<View style={styles.pieNames}>
				{fields.map((f, i) => (
					<View key={f.who} style={styles.pieRow}>
						<View
							style={[styles.pieDot, { backgroundColor: jobSlice[i]?.fill }]}
						/>
						<Text style={styles.pieName}>{f.who}</Text>
						<Text style={styles.pieJobs}>{f.jobs}</Text>
					</View>
				))}
			</View>
		</View>
	);
}

function WorkSection({ view }: { view: AreaWorkView }) {
	return (
		<Card icon="work" title="Work" corner={view.corner}>
			<Figures figures={view.figures} />
			{view.fields.length > 0 && (
				<>
					<Caption>Jobs by field</Caption>
					<JobsPie fields={view.fields} />
				</>
			)}
			{view.centres.length > 0 && (
				<>
					<Caption>Where the jobs are</Caption>
					<Chips chips={view.centres} />
				</>
			)}
			<Text style={shared.source}>{view.source}</Text>
		</Card>
	);
}

/** Above the dots: the state's and the country's names. */
const MARK_H = 20;
const at = (x: number) => `${x * 100}%` as const;

function CrimeSection({ view }: { view: AreaCrimeView }) {
	const base = MARK_H + 4 + view.height;
	const [width, setWidth] = useState(0);
	const [words, setWords] = useState<[number, number]>([0, 0]);
	const starts = markStarts(
		view.marks.map((m) => m.x),
		words,
		width,
	);
	return (
		<Card icon="report" title="Crime" corner={view.corner}>
			<Text style={shared.measure}>Violent crimes per 100,000 people</Text>
			<View
				style={[styles.crime, { height: base + 24 }]}
				onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
			>
				{view.marks.map((m) => (
					<View
						key={m.who}
						style={[styles.mark, { left: at(m.x), height: base - MARK_H + 6 }]}
					/>
				))}
				{view.marks.map((m, i) => (
					<View
						key={m.who}
						style={[
							styles.markWords,
							{ left: starts[i], opacity: width && words[i] ? 1 : 0 },
						]}
						onLayout={(e) => {
							const wide = e.nativeEvent.layout.width;
							setWords(([a, b]) => (i === 0 ? [wide, b] : [a, wide]));
						}}
					>
						<Text style={styles.markWho} numberOfLines={1}>
							{m.who}
						</Text>
						<Text style={styles.markRate} numberOfLines={1}>
							{m.rate}
						</Text>
					</View>
				))}
				{view.dots.map((d, i) => (
					<View
						// Dots on a line: the position is the identity.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						key={i}
						style={[
							styles.cityDot,
							{
								width: view.dot,
								height: view.dot,
								marginLeft: -view.dot / 2,
								left: at(d.x),
								top: base - view.dot - 2 - d.up,
							},
						]}
					/>
				))}
				<View style={[styles.crimeLine, { top: base }]} />
				{view.ticks.map((t) => (
					<Text
						key={t.say}
						style={[styles.tick, { left: at(t.x), top: base + 6 }]}
					>
						{t.say}
					</Text>
				))}
			</View>
			<Text style={styles.crimeSay}>{view.line}</Text>
			<Text style={shared.source}>{view.note}</Text>
		</Card>
	);
}

const CHART_H = 150;
const MONTHS = "JFMAMJJASOND";

/** The year as a band between the highs and the lows, a bar of wet days under each month. */
function WeatherChart({
	months,
}: { months: NonNullable<AreaWeatherView["months"]> }) {
	const [width, setWidth] = useState(0);
	const chart = useMemo(
		() => (width > 0 ? weatherChart(months, width) : null),
		[months, width],
	);
	const last = chart?.low[chart.low.length - 1];
	return (
		<View
			style={styles.chart}
			onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
		>
			{chart && last && (
				<Svg width={width} height={CHART_H}>
					<Path
						d={`${smoothPath(chart.high)}L${last[0].toFixed(1)},${last[1].toFixed(1)}${smoothPath([...chart.low].reverse()).replace(/^M[^C]*/, "")}Z`}
						fill={explore.costBar4}
					/>
					<Path
						d={smoothPath(chart.high)}
						fill="none"
						stroke={colors.accent}
						strokeWidth={2}
					/>
					<Path
						d={smoothPath(chart.low)}
						fill="none"
						stroke={explore.costBar2}
						strokeWidth={2}
					/>
					<SvgText
						x={chart.hottest.x}
						y={chart.hottest.y - 5}
						textAnchor="middle"
						fontSize={11}
						fontWeight="700"
						fill={colors.ink}
					>
						{chart.hottest.say}
					</SvgText>
					<SvgText
						x={chart.coldest.x}
						y={chart.coldest.y + 14}
						textAnchor={
							chart.coldest.i === 0
								? "start"
								: chart.coldest.i === 11
									? "end"
									: "middle"
						}
						fontSize={11}
						fontWeight="700"
						fill={colors.ink}
					>
						{chart.coldest.say}
					</SvgText>
					{chart.wet.map((w, i) => (
						<Rect
							key={MONTHS[i]}
							x={w.x - 6}
							y={138 - w.tall}
							width={12}
							height={w.tall}
							rx={2}
							fill={explore.costBar3}
						/>
					))}
					{chart.wet.map((w, i) => (
						<SvgText
							// Twelve months in their order: the position is the identity.
							// biome-ignore lint/suspicious/noArrayIndexKey: see above
							key={i}
							x={w.x}
							y={149}
							textAnchor="middle"
							fontSize={9.5}
							fill={colors.ink3}
						>
							{MONTHS[i]}
						</SvgText>
					))}
				</Svg>
			)}
		</View>
	);
}

const KEY = [
	[colors.accent, "average high"],
	[explore.costBar2, "average low"],
	[explore.costBar3, "wet days in the month"],
] as const;

function WeatherSection({ view }: { view: AreaWeatherView }) {
	return (
		<Card icon="sun" title="Weather" corner="a normal year">
			<Figures figures={view.figures} />
			{view.months && (
				<>
					<WeatherChart months={view.months} />
					<View style={styles.key}>
						{KEY.map(([ink, word]) => (
							<View key={word} style={styles.keyItem}>
								<View style={[styles.keyDot, { backgroundColor: ink }]} />
								<Text style={styles.keyWord}>{word}</Text>
							</View>
						))}
					</View>
				</>
			)}
			{!!view.source && <Text style={shared.source}>{view.source}</Text>}
		</Card>
	);
}

export function AreaSections({ data }: { data: AreaDetailDTO }) {
	const where = useMemo(() => areaWhere(data), [data]);
	const price = useMemo(() => areaPrice(data), [data]);
	const work = useMemo(() => areaWork(data), [data]);
	const commute = useMemo(() => areaCommute(data), [data]);
	const crime = useMemo(() => areaCrime(data), [data]);
	const weather = useMemo(() => areaWeather(data), [data]);
	return (
		<View style={shared.sections}>
			{where && <WhereSection view={where} />}
			{price && <PriceSection view={price} />}
			{work && <WorkSection view={work} />}
			{commute && (
				<FigureSection
					icon="car"
					title="Getting around"
					view={commute}
					name={124}
					figure={50}
				/>
			)}
			{crime && <CrimeSection view={crime} />}
			{weather && <WeatherSection view={weather} />}
		</View>
	);
}

const styles = StyleSheet.create({
	pressed: { opacity: 0.6 },
	part: { paddingBottom: 12 },
	partNext: {
		paddingTop: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	partName: {
		...textStyles.footnote,
		fontSize: 15,
		lineHeight: 20,
		fontWeight: "700",
		color: colors.ink,
	},
	partKnown: {
		...textStyles.footnote,
		fontSize: 13,
		lineHeight: 17,
		color: colors.ink2,
		marginTop: 1,
	},
	row: { marginTop: 10 },
	rowInner: { paddingHorizontal: PAD },
	gap: { width: 8 },
	// As a community's in a city's row (`CitySections.tsx`).
	cityPrice: {
		...textStyles.note,
		fontSize: 12.5,
		lineHeight: 16,
		fontWeight: "700",
		color: colors.accent,
	},
	rest: {
		...textStyles.note,
		fontSize: 12.5,
		lineHeight: 17,
		color: colors.ink3,
		marginTop: 9,
	},
	bars: { marginTop: 10 },
	pie: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 2 },
	pieNames: { flex: 1 },
	pieRow: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 19 },
	pieDot: { width: 8, height: 8, borderRadius: 4 },
	pieName: {
		...textStyles.note,
		fontSize: 12,
		lineHeight: 15,
		color: colors.ink2,
		flex: 1,
	},
	pieJobs: {
		...textStyles.note,
		fontSize: 12,
		lineHeight: 15,
		fontWeight: "600",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	// The ends' ticks are as wide as this on either side of the line.
	crime: { marginTop: 8, marginHorizontal: 10 },
	mark: {
		position: "absolute",
		top: MARK_H - 2,
		width: 1.5,
		marginLeft: -0.75,
		backgroundColor: colors.ink,
	},
	markWords: {
		position: "absolute",
		top: 0,
		flexDirection: "row",
		alignItems: "baseline",
		gap: 4,
		// Two rates a hair apart stand back to back at their lines (Charlotte: 328 and 330).
		paddingHorizontal: 4,
	},
	markWho: { ...textStyles.note, fontSize: 12.5, color: colors.ink2 },
	markRate: {
		...textStyles.note,
		fontSize: 12.5,
		fontWeight: "700",
		color: colors.ink,
	},
	cityDot: {
		position: "absolute",
		borderRadius: 5,
		backgroundColor: colors.accent,
		opacity: 0.6,
	},
	crimeLine: {
		position: "absolute",
		left: -4,
		right: -4,
		height: 2,
		borderRadius: 1,
		backgroundColor: colors.border,
	},
	tick: {
		...textStyles.note,
		position: "absolute",
		width: 40,
		marginLeft: -20,
		textAlign: "center",
		fontSize: 11.5,
		color: colors.ink3,
	},
	crimeSay: {
		...textStyles.footnote,
		fontSize: 13.5,
		color: colors.ink,
		marginTop: 6,
	},
	chart: { height: CHART_H, marginTop: 8 },
	key: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
	keyItem: { flexDirection: "row", alignItems: "center", gap: 5 },
	keyDot: { width: 8, height: 8, borderRadius: 4 },
	keyWord: { ...textStyles.note, fontSize: 12, color: colors.ink2 },
});
