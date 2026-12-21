/**
 * `/city/[slug]` — a city: its film, then its fundamentals, as charts.
 *
 * The destination of the city card's Explore link (phase327). It answers "what
 * is this place as a whole": rankings, the numbers against the state, schools
 * at every level, where it came from, the drive to the city, what is planned.
 *
 * Redrawn in phase333. Owner, on the first version: "现在太多文字 又臭又长 重新设计
 * 比如可以用一些图表". Every section is now a figure (`components/city/
 * CityCharts.tsx`, shaped by `lib/city/page.ts`): the long summary is replaced
 * by the one-line tagline, rankings are badges, the numbers are tiles with
 * their own small chart, history is a timeline that shows one sentence at a
 * time, drive times are bars, plans and sources fold shut.
 *
 * The hero is the community page's `TourHero` (phase331). Every figure names
 * its source.
 *
 * Brought in line with the community page in phase371 (owner 2026-11-22:
 * "把city card explore也做对应的优化"): the same five titled tiles — Safety,
 * Schools, Convenience, Potential, Cost — each with its chart one tap away in
 * a sheet, then the history and the Resources links. Schools, Getting around
 * and What's next were sections of their own; they are those sheets now.
 * Safety is the place's exposure to natural hazards (phase384) and a link out
 * for crime — a city's hospital and stations said nothing one city has and
 * another lacks; `packages/shared/src/city.ts`.
 *
 * phase714: the film opens to the whole screen in place and ends on the page
 * after it — the city's places, its two-level map, its tools — as the
 * community page's does; it plays the cut without the end card where there is
 * one.
 *
 * phase1083 (owner 2026-12-20 「全部按照推荐的做」 on
 * `/demos/app-subtraction-v1`): the five tiles are small, two across, ONE
 * figure and one line each (`cityTiles`, `lib/city/page.ts`) — the rows,
 * badges, bars and donut they had grown are in their sheets, which drew them
 * already. "At a glance" is gone from the page: its cards are in the
 * Potential and Cost sheets (`glancePart`).
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { GLANCE_TOPICS, type GlanceTopic } from "@percho/shared/glance";
import {
	SCHOOL_GRADE_NOTE,
	schoolGrade,
	typicalShare,
} from "@percho/shared/school-grade";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "../../components/BottomSheet";
import { Pips } from "../../components/charts/Marks";
import {
	DriveTimes,
	GlanceTiles,
	HistoryTimeline,
	PlanList,
	RankingBadges,
	SchoolLadder,
} from "../../components/city/CityCharts";
import { CreditsFoot } from "../../components/community/CreditsFoot";
import {
	GAP,
	PAGE_PAD,
	Resources,
	Tile,
	parts,
} from "../../components/community/ExploreParts";
import { HoldingCost } from "../../components/community/ExploreSheets";
import { FilmRecutBar } from "../../components/community/FilmRecutBar";
import { PhotoViewer } from "../../components/community/PhotoViewer";
import { PlaceDeckLink } from "../../components/community/PlaceDeckLink";
import { ReviewsSection } from "../../components/community/ReviewsSection";
import { TourHero } from "../../components/community/TourHero";
import { WrongOnPage } from "../../components/community/WrongOnPage";
import { PageBar } from "../../components/page-bar/PageBar";
import { cityDetailUrl } from "../../lib/api/base";
import {
	cityTiles,
	crimeFigure,
	crimeLevel,
	glancePart,
	hazardLevel,
	otherRankings,
	schoolsByLevel,
} from "../../lib/city/page";
import { linkGroups } from "../../lib/community/explore";
import { wallPhotos } from "../../lib/community/photos";
import type { RecentPlace } from "../../lib/feed/recent";
import { parseSubtitles } from "../../lib/feed/subtitles";
import { loadJson, peekJson } from "../../lib/net/json-cache";
import { openLink } from "../../lib/open-link";
import { type ReviewStatus, fetchMyReview } from "../../lib/reviews/reviews";
import { backOrFeed } from "../../lib/share/back-or-feed";
import { openShareSheet } from "../../lib/share/share-sheet";
import { useAuthStore } from "../../state/auth";
import { useFeedSession } from "../../state/feed-session";
import { useSavedStore } from "../../state/saved";
import { toggleDislike, toggleLike } from "../../state/verdict";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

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

export default function CityScreen() {
	const { slug, open } = useLocalSearchParams<{
		slug: string;
		open?: string;
	}>();
	const insets = useSafeAreaInsets();
	const { width, height: screenH } = useWindowDimensions();
	// Drawn from the deck's read ahead when it is there (phase778).
	const [data, setData] = useState<CityDetailDTO | null>(() =>
		slug ? (peekJson<CityDetailDTO>(cityDetailUrl(slug)) ?? null) : null,
	);
	const [error, setError] = useState<string | null>(null);
	const [sheet, setSheet] = useState<GlanceTopic | null>(null);
	// The still open full screen, by its place in the page's photos (phase574).
	const [viewing, setViewing] = useState<number | null>(null);
	// Counts the photo viewer's closings, so the re-cut bar asks again.
	const [reviewed, setReviewed] = useState(0);
	// The film at the whole screen, in place, as the community page's (phase714).
	const [filmFull, setFilmFull] = useState(false);
	const scroller = useRef<ScrollView>(null);
	const toggleFilmFull = () => {
		if (!filmFull) scroller.current?.scrollTo({ y: 0, animated: false });
		setFilmFull(!filmFull);
	};
	// The signed-in person's own review of the city, in any status — as on the
	// community page, so the field can say "waiting to be read".
	const uid = useAuthStore((st) => st.session?.user.id);
	const [myStatus, setMyStatus] = useState<ReviewStatus | null>(null);
	const cityId = data?.id;
	useEffect(() => {
		if (!uid || !cityId) return;
		let alive = true;
		fetchMyReview(uid, { kind: "city", id: cityId })
			.then((mine) => alive && setMyStatus(mine?.status ?? null))
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [uid, cityId]);
	const resources = useMemo(
		() => linkGroups(data?.links, CITY_LINK_ORDER),
		[data?.links],
	);

	// The community page's hero height (reference §3.1): clamp(340, 46vh, 460).
	const heroH = filmFull
		? screenH
		: Math.min(Math.max(340, screenH * 0.46), 460);

	// A city is saved under the id its feed card carries, so the card's
	// bookmark and this page's are one save.
	const savedId = data?.geoUnitId ? `area-${data.geoUnitId}` : null;
	const saved = useSavedStore((s) => (savedId ? s.isSaved(savedId) : false));
	const hidden = useFeedSession((s) =>
		savedId ? s.hiddenIds.includes(savedId) : false,
	);

	useEffect(() => {
		if (!slug) return;
		let alive = true;
		(async () => {
			try {
				const json = await loadJson<CityDetailDTO>(cityDetailUrl(slug));
				if (alive) setData(json);
			} catch (e) {
				if (alive) setError(e instanceof Error ? e.message : "failed to load");
			}
		})();
		return () => {
			alive = false;
		};
	}, [slug]);

	// Reached from a figure under the feed card (phase378): open the sheet of
	// the tile it names, once the city is in — and only a tile the page draws.
	useEffect(() => {
		if (!data) return;
		const key = GLANCE_TOPICS.find((t) => t === open);
		if (key && cityTiles(data).some((t) => t.key === key)) setSheet(key);
	}, [data, open]);

	if (error) {
		return (
			<View style={styles.root}>
				<PageBar onBack={backOrFeed} />
				<View style={styles.center}>
					<Text style={styles.err}>Couldn't load this city.</Text>
				</View>
			</View>
		);
	}

	if (!data) {
		return (
			<View style={styles.root}>
				<PageBar onBack={backOrFeed} />
				<View style={styles.center}>
					<ActivityIndicator color={colors.accent} />
				</View>
			</View>
		);
	}

	const geoUnitId = data.geoUnitId;
	const where = [data.county ? `${data.county} County` : null, data.state]
		.filter(Boolean)
		.join(", ");
	/**
	 * This city as a verdict knows it — the row RECENT will show. Under the
	 * feed card's own id (`area-<unit>`), so the card and the page are one
	 * place; a city with no unit has no card and takes no verdict.
	 */
	const verdictPlace: RecentPlace | null =
		savedId && data.geoUnitId
			? {
					id: savedId,
					kind: "area",
					title: data.name,
					subtitle: data.state,
					...(data.posterUrl ? { thumbUrl: data.posterUrl } : {}),
					geoUnitId: data.geoUnitId,
				}
			: null;
	// Floored, so two halves and their gap never round up past the row.
	const half = Math.floor((width - PAGE_PAD * 2 - GAP) / 2);
	const rankings = otherRankings(data);
	const tiles = cityTiles(data);
	const crime = crimeFigure(data);
	const safetyLinks = (data.links ?? []).filter((l) => l.group === "Safety");
	const allSchools = data.allSchools ?? [];
	const typical = typicalShare(allSchools);
	const typicalGrade = typical === null ? null : schoolGrade(typical);
	const photos = wallPhotos(data);
	// The film the feed card plays — without its end card where there is such
	// a cut — so the page ends as the card does (phase714).
	const bodyCut = !!data.videoUrl && !!data.bodyVideoUrl;
	const videoUrl = bodyCut ? data.bodyVideoUrl : data.videoUrl;
	const segments = bodyCut
		? (data.bodyTourSegments ?? [])
		: (data.tourSegments ?? []);
	// The film's words (phase990), the same on either cut.
	const subtitles = parseSubtitles(data.subtitles);
	const frameCredits = parseSubtitles(data.frameCredits);

	return (
		<View style={styles.root}>
			<ScrollView
				ref={scroller}
				scrollEnabled={!filmFull}
				contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
				showsVerticalScrollIndicator={false}
			>
				{/* The community page's hero, as is (phase331): same height, glass
				    buttons, sound toggle, and its chip strip — one chip per
				    chapter of the film. */}
				<TourHero
					watchId={`city/${slug}`}
					width={width}
					height={heroH}
					{...(videoUrl ? { videoUrl } : {})}
					{...(data.posterUrl ? { heroUrl: data.posterUrl } : {})}
					initial={data.name.trim().charAt(0).toUpperCase()}
					segments={segments}
					subtitles={subtitles}
					frameCredits={frameCredits}
					showPlace
					photos={photos}
					photosFirst
					onOpenPhoto={setViewing}
					expanded={filmFull}
					onToggleExpand={toggleFilmFull}
					title={{ name: data.name, ...(where ? { where } : {}) }}
					{...(videoUrl
						? { aroundOf: { slug: data.slug, body: bodyCut, scope: "city" } }
						: {})}
					saved={saved}
					hidden={hidden}
					onBack={backOrFeed}
					// The card's two verdicts, with the card's rules: the heart is
					// a like and a save, the thumbs-down hides the city from the
					// feed and takes a heart with it.
					onToggleSave={() => {
						if (verdictPlace) toggleLike(verdictPlace);
					}}
					onToggleHide={() => {
						if (verdictPlace) toggleDislike(verdictPlace);
					}}
					// Share (phase335) — the city's web page, which opens here
					// when the buyer has the app.
					onShare={() =>
						openShareSheet({
							kind: "city",
							slug: data.slug,
							name: data.name,
							...(data.posterUrl ? { image: data.posterUrl } : {}),
						})
					}
				/>

				{/* The owner's one Re-cut for this city's film (phase612). */}
				<FilmRecutBar
					kind="city"
					slug={data.slug}
					refreshKey={reviewed}
					onReview={photos.length > 0 ? () => setViewing(0) : undefined}
				/>

				<View style={styles.body}>
					<View style={styles.headline}>
						<Text style={styles.name}>{data.name}</Text>
						<View style={styles.where}>
							{!!where && <Text style={styles.place}>{where}</Text>}
							{/* Map, which stood over the city's card on the feed until
							    that block opened on the name (phase801). */}
							{!!geoUnitId && (
								<Pressable
									onPress={() =>
										router.navigate({
											pathname: "/(tabs)/search",
											params: { focus: geoUnitId },
										})
									}
									hitSlop={10}
									accessibilityRole="button"
									accessibilityLabel={`Show ${data.name} on the map`}
									style={({ pressed }) => [
										styles.mapPill,
										pressed && styles.mapPressed,
									]}
								>
									<Text style={styles.mapLabel}>Map</Text>
								</Pressable>
							)}
						</View>
					</View>

					{/* Into the city's own deck (phase404.3) — its neighbourhoods. */}
					{!!data.geoUnitId && (
						<PlaceDeckLink
							focus={{ kind: "city", id: data.geoUnitId, name: data.name }}
						/>
					)}

					{rankings.length > 0 && (
						<View style={styles.badges}>
							<RankingBadges rankings={rankings} />
						</View>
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
				</View>
			</ScrollView>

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
							{data.crime && (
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
											data.crime ? styles.sheetHeadSpaced : styles.sheetTitle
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
									{/* The feed card's schools letter (phase404.17), with what
									    it is a letter for. */}
									{typicalGrade && (
										<Text style={styles.sheetCaption}>
											The typical one is in the top {typical}% — {typicalGrade}.{" "}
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
			{viewing !== null && (
				<PhotoViewer
					photos={photos}
					initialIndex={viewing}
					onClose={() => {
						setViewing(null);
						setReviewed((n) => n + 1);
					}}
				/>
			)}
		</View>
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

const styles = StyleSheet.create({
	/**
	 * FEMA's rating in a fixed column — wide enough for "Relatively Moderate"
	 * — so the pips before it line up down the sheet.
	 */
	rating: { width: 156 },
	root: { flex: 1, backgroundColor: colors.bg },
	center: {
		flex: 1,
		backgroundColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
		gap: 14,
	},
	err: { ...textStyles.footnote, fontSize: 17, color: colors.ink2 },

	body: { paddingHorizontal: 18, paddingTop: 20 },
	/**
	 * The page's name, on the band (phase492): the film, then a block of the
	 * green with the name in white, then the page. Bled to the screen's edges
	 * out of `body`'s padding.
	 */
	headline: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 10,
		marginHorizontal: -18,
		marginTop: -20,
		paddingHorizontal: 18,
		paddingTop: 16,
		paddingBottom: 15,
		backgroundColor: colors.band,
	},
	name: {
		...textStyles.title1,
		fontWeight: "800",
		color: colors.onBand,
		flexShrink: 1,
	},
	place: { ...textStyles.footnote, fontSize: 16, color: colors.onBandDim },
	/** The county and state and, after them, Map — as a community's page has it. */
	where: { flexDirection: "row", alignItems: "center", gap: 10 },
	mapPill: {
		height: 28,
		borderRadius: 14,
		paddingHorizontal: 12,
		justifyContent: "center",
		borderWidth: 1.5,
		borderColor: colors.onBand,
	},
	mapPressed: { opacity: 0.6 },
	mapLabel: { ...textStyles.footnote, fontWeight: "600", color: colors.onBand },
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
