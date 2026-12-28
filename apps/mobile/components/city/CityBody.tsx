/**
 * A city's page under its name (phase1326): what its Explore page holds and
 * what its feed card opens onto (`components/cards/CardPage.tsx`) — one body,
 * so the two cannot come to say different things.
 *
 * Until then this was `app/city/[slug].tsx`'s own; the notes on what each part
 * is and why are that file's header.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { GLANCE_TOPICS, type GlanceTopic } from "@percho/shared/glance";
import {
	SCHOOL_GRADE_NOTE,
	schoolWord,
	typicalShare,
} from "@percho/shared/school-grade";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
	cityTiles,
	crimeFigure,
	crimeLevel,
	crimeRate,
	glancePart,
	hazardLevel,
	otherRankings,
	schoolsByLevel,
} from "../../lib/city/page";
import { linkGroups } from "../../lib/community/explore";
import { openLink } from "../../lib/open-link";
import { type ReviewStatus, fetchMyReview } from "../../lib/reviews/reviews";
import { useAuthStore } from "../../state/auth";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";
import { Pips } from "../charts/Marks";
import { CreditsFoot } from "../community/CreditsFoot";
import {
	GAP,
	PAGE_PAD,
	Resources,
	Tile,
	parts,
} from "../community/ExploreParts";
import { HoldingCost } from "../community/ExploreSheets";
import { FactsBlock } from "../community/Facts";
import { ReviewsSection } from "../community/ReviewsSection";
import { WrongOnPage } from "../community/WrongOnPage";
import {
	DriveTimes,
	GlanceTiles,
	HistoryTimeline,
	PlanList,
	RankingBadges,
	SchoolLadder,
} from "./CityCharts";

const openSite = (url: string) => void openLink(url);

/**
 * A sheet's row for a place: its name, a quieter word, its figure — and the
 * place's own website one tap away where it has one (owner 2026-11-24: "这些
 * 地方有官网的可以直接放链接"). The tiles stay one button each; the links are
 * here, where a row is tall enough to tap.
 */
function PlaceRow({
	name,
	site,
	aside,
	figure,
	share,
	level,
	rating,
}: {
	name: string;
	site?: string | undefined;
	aside?: string | undefined;
	figure?: string | undefined;
	/** The figure is a "Top N%" share, in its fixed column. */
	share?: boolean;
	/**
	 * Where the figure's word sits on its five steps, as pips before it — on
	 * the Safety tile's rows from phase390 until the tile became one figure
	 * (phase1083). 0 draws none.
	 */
	level?: number;
	/** The figure is one of FEMA's ratings, in its fixed column. */
	rating?: boolean;
}) {
	return (
		<Pressable
			style={({ pressed }) => [styles.placeRow, pressed && styles.pressed]}
			onPress={() => site && openSite(site)}
			disabled={!site}
			accessibilityRole={site ? "link" : "text"}
		>
			<Text style={parts.rowName} numberOfLines={1}>
				{name}
				{!!site && <Text style={styles.linkMark}> ↗</Text>}
			</Text>
			{!!aside && <Text style={parts.rowAside}>{aside}</Text>}
			{!!level && <Pips level={level} />}
			{!!figure && (
				<Text
					style={[
						parts.rowFigure,
						share && parts.rowShare,
						rating && styles.rating,
					]}
				>
					{figure}
				</Text>
			)}
		</Pressable>
	);
}

function Section({
	title,
	children,
}: { title: string; children: React.ReactNode }) {
	return (
		<>
			<Text style={styles.sectionHead}>{title}</Text>
			{children}
		</>
	);
}

/** A city's own pages lead its links; where people talk about it comes last. */
const CITY_LINK_ORDER = [
	"City",
	"Homes",
	"Schools",
	"Safety",
	"Articles",
	"Community",
];

export function CityBody({
	data,
	width,
	open,
}: {
	data: CityDetailDTO;
	/** What the body is laid out in: the screen, or the feed's card. */
	width: number;
	/** A feed figure's topic: the page opens on that tile's sheet. */
	open?: string | undefined;
}) {
	const [sheet, setSheet] = useState<GlanceTopic | null>(null);
	// The signed-in person's own review of the city, in any status — as on the
	// community page, so the field can say "waiting to be read".
	const uid = useAuthStore((st) => st.session?.user.id);
	const [myStatus, setMyStatus] = useState<ReviewStatus | null>(null);
	const cityId = data.id;
	useEffect(() => {
		if (!uid) return;
		let alive = true;
		fetchMyReview(uid, { kind: "city", id: cityId })
			.then((mine) => alive && setMyStatus(mine?.status ?? null))
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [uid, cityId]);
	const resources = useMemo(
		() => linkGroups(data.links, CITY_LINK_ORDER),
		[data.links],
	);

	// Reached from a figure under the feed card (phase378): open the sheet of
	// the tile it names, once the city is in — and only a tile the page draws.
	useEffect(() => {
		const key = GLANCE_TOPICS.find((t) => t === open);
		if (key && cityTiles(data).some((t) => t.key === key)) setSheet(key);
	}, [data, open]);

	// Floored, so two halves and their gap never round up past the row.
	const half = Math.floor((width - PAGE_PAD * 2 - GAP) / 2);
	const rankings = otherRankings(data);
	const tiles = cityTiles(data);
	const crime = crimeFigure(data);
	const safetyLinks = (data.links ?? []).filter((l) => l.group === "Safety");
	const allSchools = data.allSchools ?? [];
	const typical = typicalShare(allSchools);
	const typicalWord = typical === null ? null : schoolWord(typical);

	return (
		<>
			{rankings.length > 0 && (
				<View style={styles.badges}>
					<RankingBadges rankings={rankings} />
				</View>
			)}

			{/* What a mover would learn of the city only after living there, before
			    the figures, as on a community's page (phase1396; owner 2026-12-28,
			    of a city's page printing its Facts: 「好」). */}
			{data.facts && (
				<FactsBlock name={data.name} slug={data.slug} facts={data.facts} />
			)}

			{/* Two across; the fifth stays half the row, at the left. */}
			<View style={parts.grid}>
				{tiles.map((t) => (
					<Tile
						key={t.key}
						label={t.label}
						figure={t.figure}
						line={t.line}
						width={half}
						onPress={() => setSheet(t.key)}
					/>
				))}
			</View>

			{data.history.length > 0 && (
				<Section title="History">
					<HistoryTimeline history={data.history} />
				</Section>
			)}

			<Resources groups={resources} />

			{/* Reviews at the foot, as on a community's page (owner
			    2026-11-22: "最底下还是要有review 部分"). */}
			<ReviewsSection
				reviews={data.reviews}
				myStatus={myStatus}
				onWrite={() => {
					if (!uid) {
						router.push("/auth");
						return;
					}
					router.push({
						pathname: "/community/review",
						params: { id: data.id, name: data.name, kind: "city" },
					});
				}}
				onUpload={() => {
					if (!uid) {
						router.push("/auth");
						return;
					}
					router.push({
						pathname: "/contribute",
						params: { cityId: data.id, name: data.name },
					});
				}}
			/>

			<CreditsFoot
				sources={data.sources.map((src) => src.name).join(" · ")}
				google={data.credits.google}
				commons={data.credits.commons}
			/>
			<WrongOnPage place={{ cityId: data.id, name: data.name }} />

			<BottomSheet
				visible={sheet !== null}
				detent="large"
				onClose={() => setSheet(null)}
			>
				<ScrollView
					contentContainerStyle={styles.sheet}
					showsVerticalScrollIndicator={false}
				>
					{sheet === "safety" && (
						<>
							{data.violentCrime && (
								<>
									<Text style={styles.sheetTitle}>Violent crime</Text>
									{/* The figure, the state's and the country's, one under the
									    other: no pips, no word for which way it leans (phase1398). */}
									<PlaceRow
										name={data.name}
										figure={crimeRate(data.violentCrime.rate)}
									/>
									<PlaceRow
										name={data.violentCrime.against}
										figure={crimeRate(data.violentCrime.stateRate)}
									/>
									{!!data.violentCrime.usRate && (
										<PlaceRow
											name="United States"
											figure={crimeRate(data.violentCrime.usRate)}
										/>
									)}
									<Text style={styles.sheetCaption}>
										Violent crimes reported to the {data.violentCrime.agency} in{" "}
										{data.violentCrime.year}, for each 100,000 residents, beside{" "}
										{data.violentCrime.against}'s figure and the country's. One
										figure for the whole city: it says nothing about a single
										street or neighbourhood, and it counts only what was
										reported.
									</Text>
									{!!data.violentCrime.source.url && (
										<Pressable
											onPress={() =>
												openSite(data.violentCrime?.source.url ?? "")
											}
											accessibilityRole="link"
											hitSlop={6}
											style={styles.sheetLinks}
										>
											<Text style={styles.sheetLink}>
												{data.violentCrime.source.name} ↗
											</Text>
										</Pressable>
									)}
								</>
							)}
							{!data.violentCrime && data.crime && (
								<>
									<Text style={styles.sheetTitle}>Violent crime</Text>
									<PlaceRow
										name={`${data.crime.year}, reported`}
										level={crimeLevel(data)}
										figure={crime ?? undefined}
									/>
									<Text style={styles.sheetCaption}>
										Violent crimes reported to the {data.crime.agency} in{" "}
										{data.crime.year}, per resident, against{" "}
										{data.crime.against}'s rate. One figure for the whole city:
										it says nothing about a single street or neighbourhood, and
										it counts only what was reported.
									</Text>
									{!!data.crime.source.url && (
										<Pressable
											onPress={() => openSite(data.crime?.source.url ?? "")}
											accessibilityRole="link"
											hitSlop={6}
											style={styles.sheetLinks}
										>
											<Text style={styles.sheetLink}>
												{data.crime.source.name} ↗
											</Text>
										</Pressable>
									)}
								</>
							)}
							{data.hazards && (
								<>
									<Text
										style={
											data.violentCrime || data.crime
												? styles.sheetHeadSpaced
												: styles.sheetTitle
										}
									>
										Natural hazards
									</Text>
									<PlaceRow
										name="Overall"
										level={hazardLevel(data.hazards.overall)}
										figure={data.hazards.overall}
										rating
									/>
									<View style={styles.sheetGap}>
										{data.hazards.rows.map((r) => (
											<PlaceRow
												key={r.label}
												name={r.label}
												level={hazardLevel(r.rating)}
												figure={r.rating}
												rating
											/>
										))}
									</View>
									<Text style={styles.sheetCaption}>
										FEMA's National Risk Index{" "}
										{data.hazards.version ? `(${data.hazards.version}) ` : ""}
										rates every census tract in the country against the rest.
										Each line is the rating most of the {data.hazards.tracts}{" "}
										tracts within {data.hazards.miles} miles of the city's
										centre carry.
									</Text>
								</>
							)}
							<Text style={styles.sheetCaption}>
								For more, the agencies publish their own:
							</Text>
							<View style={styles.sheetLinks}>
								{safetyLinks.map((l) => (
									<Pressable
										key={l.url}
										onPress={() => void openLink(l.url)}
										accessibilityRole="link"
										hitSlop={6}
									>
										<Text style={styles.sheetLink}>{l.label} ↗</Text>
									</Pressable>
								))}
							</View>
						</>
					)}
					{sheet === "schools" && (
						<>
							<Text style={styles.sheetTitle}>Schools</Text>
							<SchoolLadder education={data.education} />
							{/* Every school, not only the ones a publisher ranked. A
							    different measure from the ranks above, and it says so. */}
							{allSchools.length > 0 && (
								<>
									<Text style={styles.sheetHead}>
										All {allSchools.length} in and around {data.name}
									</Text>
									<Text style={styles.sheetCaption}>
										Where each stands among Georgia's schools at its level, by
										state test results. Miles are from the city's centre. Nearby
										schools — not an attendance zone.
									</Text>
									{/* The feed card's schools word (a letter from phase404.17
									    to phase1100), with what it is a word for. */}
									{typicalWord && (
										<Text style={styles.sheetCaption}>
											The typical one is in the top {typical}% — {typicalWord}.{" "}
											{SCHOOL_GRADE_NOTE}
										</Text>
									)}
									{schoolsByLevel(allSchools).map((g) => (
										<View key={g.heading} style={styles.sheetGap}>
											<Text style={styles.sheetRowKind}>{g.heading}</Text>
											{g.schools.map((sc) => (
												<PlaceRow
													key={sc.name}
													name={sc.name}
													site={sc.site}
													aside={
														sc.miles !== undefined
															? `${sc.miles} mi`
															: undefined
													}
													figure={`Top ${sc.share}%`}
													share
												/>
											))}
										</View>
									))}
								</>
							)}
						</>
					)}
					{sheet === "convenience" && (
						<>
							{(data.everyday ?? []).length > 0 && (
								<>
									<Text style={styles.sheetTitle}>Everyday</Text>
									{(data.everyday ?? []).map((k) => (
										<View key={k.kind} style={styles.sheetGap}>
											<Text style={styles.sheetRowKind}>{k.kind}</Text>
											{k.places.map((pl) => (
												<PlaceRow
													key={pl.name}
													name={pl.name}
													site={pl.site}
													figure={`${pl.miles} mi`}
												/>
											))}
										</View>
									))}
									<Text style={styles.sheetCaption}>
										The closest of each kind to the city's centre,
										straight-line. Places from OpenStreetMap; ↗ opens a place's
										own site.
									</Text>
								</>
							)}
							<Text
								style={
									(data.everyday ?? []).length > 0
										? styles.sheetHeadSpaced
										: styles.sheetTitle
								}
							>
								Getting around
							</Text>
							<DriveTimes rows={data.gettingAround} />
						</>
					)}
					{sheet === "potential" && (
						<>
							<Text style={styles.sheetTitle}>Growth and what's next</Text>
							<GlanceTiles
								city={data}
								only={(t) => glancePart(t) === "potential"}
							/>
							{data.forecast && (
								<>
									<Text style={styles.sheetHead}>
										Forecast for {data.forecast.year}
									</Text>
									<Text style={styles.sheetFigure}>
										{data.forecast.value.toLocaleString("en-US")}
									</Text>
									<Text style={styles.sheetCaption}>
										{data.forecast.area} residents by {data.forecast.year} —{" "}
										{data.forecast.takeaway} (
										{data.forecast.baseValue.toLocaleString("en-US")} in{" "}
										{data.forecast.baseYear}). A published forecast, for the
										county rather than the city.
									</Text>
									{!!data.forecast.source.url && (
										<Pressable
											onPress={() =>
												void openLink(data.forecast?.source.url ?? "")
											}
											accessibilityRole="link"
											hitSlop={6}
											style={styles.sheetLinks}
										>
											<Text style={styles.sheetLink}>
												{data.forecast.source.name} ↗
											</Text>
										</Pressable>
									)}
								</>
							)}
							{/* Income and schooling against the state, and whatever else
							    the city counts — "At a glance" on the page until
							    phase1083. Each card still opens its source. */}
							<View style={styles.sheetGap}>
								<GlanceTiles
									city={data}
									only={(t) => glancePart(t) === "rest"}
								/>
							</View>
							{data.planning.length > 0 && (
								<View style={styles.sheetGap}>
									<PlanList planning={data.planning} />
								</View>
							)}
						</>
					)}
					{sheet === "cost" && (
						<>
							{data.holding ? (
								<>
									<HoldingCost holding={data.holding} />
									<Text style={styles.sheetHead}>Home value and rent</Text>
									<View style={styles.sheetGap} />
								</>
							) : (
								<Text style={styles.sheetTitle}>What homes cost</Text>
							)}
							<GlanceTiles city={data} only={(t) => glancePart(t) === "cost"} />
						</>
					)}
				</ScrollView>
			</BottomSheet>
		</>
	);
}

const styles = StyleSheet.create({
	/**
	 * FEMA's rating in a fixed column — wide enough for "Relatively Moderate"
	 * — so the pips before it line up down the sheet.
	 */
	rating: { width: 156 },
	badges: { marginTop: 18, marginHorizontal: -18, paddingLeft: 18 },
	sectionHead: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},

	sheet: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36 },
	sheetTitle: { ...textStyles.title2, color: colors.ink, marginBottom: 12 },
	sheetGap: { marginTop: 12 },
	sheetFigure: { ...textStyles.title1, color: colors.ink, marginTop: 6 },
	sheetHead: { ...textStyles.headline, color: colors.ink, marginTop: 22 },
	sheetHeadSpaced: {
		...textStyles.title2,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 12,
	},
	pressed: { opacity: 0.6 },
	/** A sheet row that may be a link: the tile's row, tall enough to tap. */
	placeRow: {
		flexDirection: "row",
		alignItems: "baseline",
		gap: 10,
		paddingVertical: 7,
	},
	linkMark: { color: colors.accent },
	sheetRowKind: { ...textStyles.note, color: colors.ink2 },
	sheetCaption: { ...textStyles.note, color: colors.ink2, marginTop: 10 },
	sheetLinks: {
		flexDirection: "row",
		flexWrap: "wrap",
		columnGap: 14,
		rowGap: 8,
		marginTop: 8,
	},
	sheetLink: {
		...textStyles.footnote,
		fontWeight: "500",
		color: colors.accent,
	},
});
