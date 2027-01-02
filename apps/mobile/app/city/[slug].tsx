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
 *
 * phase1551 (owner 2026-12-30: 「不错 类似这个现在设计city和metro area的
 * explore」): the tiles and their sheets are sections, a card each, as a
 * community's page has them — Price, Communities, Life, Schools, Convenience,
 * Work, Getting around, Crime, People, then What's next and one rating of
 * natural hazards (`components/city/CitySections.tsx`). The badges of
 * rankings and the timeline of history are not drawn; one ranking is a line
 * of Life.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
	ActivityIndicator,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../components/Text";
import { UpRow } from "../../components/UpRow";
import { PickFoot, useChoice } from "../../components/agent/picks/PickFoot";
import { TourButtons } from "../../components/cards/TourButtons";
import { CityBody } from "../../components/city/CityBody";
import { NameBand } from "../../components/community/NameBand";
import { PhotoViewer } from "../../components/community/PhotoViewer";
import { PlaceDeckLink } from "../../components/community/PlaceDeckLink";
import { TourHero } from "../../components/community/TourHero";
import { PageBar } from "../../components/page-bar/PageBar";
import { useStatusBacking } from "../../components/page-bar/status-backing";
import { cityDetailUrl } from "../../lib/api/base";
import { wallPhotos } from "../../lib/community/photos";
import type { RecentPlace } from "../../lib/feed/recent";
import { parseSubtitles } from "../../lib/feed/subtitles";
import { loadJson, peekJson } from "../../lib/net/json-cache";
import { placeTour } from "../../lib/place/tour-ask";
import { backOrFeed } from "../../lib/share/back-or-feed";
import { openShareSheet } from "../../lib/share/share-sheet";
import { useLangStore } from "../../state/lang";
import { useSavedStore } from "../../state/saved";
import { toggleLike } from "../../state/verdict";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function CityScreen() {
	const { slug } = useLocalSearchParams<{ slug: string }>();
	// Opened by an agent from where they choose: Select at the foot (phase1676).
	const choice = useChoice();
	const insets = useSafeAreaInsets();
	// The page's lines come in it: a buyer who changes it is sent them again.
	const lang = useLangStore((s) => s.lang);
	const { width, height: screenH } = useWindowDimensions();
	// Drawn from the deck's read ahead when it is there (phase778).
	const [data, setData] = useState<CityDetailDTO | null>(() =>
		slug ? (peekJson<CityDetailDTO>(cityDetailUrl(slug)) ?? null) : null,
	);
	const [error, setError] = useState<string | null>(null);
	// The still open full screen, by its place in the page's photos (phase574).
	const [viewing, setViewing] = useState<number | null>(null);
	// The film at the whole screen, in place, as the community page's (phase714).
	const [filmFull, setFilmFull] = useState(false);
	const status = useStatusBacking(filmFull || viewing !== null);
	const scroller = useRef<ScrollView>(null);
	const toggleFilmFull = () => {
		if (!filmFull) scroller.current?.scrollTo({ y: 0, animated: false });
		setFilmFull(!filmFull);
	};
	// The community page's hero height (reference §3.1): clamp(340, 46vh, 460).
	const heroH = filmFull
		? screenH
		: Math.min(Math.max(340, screenH * 0.46), 460);

	// A city is saved under the id its feed card carries, so the card's
	// bookmark and this page's are one save.
	const savedId = data?.geoUnitId ? `area-${data.geoUnitId}` : null;
	const saved = useSavedStore((s) => (savedId ? s.isSaved(savedId) : false));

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
	}, [slug, lang]);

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
	const said = parseSubtitles(data.inLang?.subtitles);
	const frameCredits = parseSubtitles(data.frameCredits);

	return (
		<View style={styles.root}>
			<ScrollView
				ref={scroller}
				scrollEnabled={!filmFull}
				contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
				showsVerticalScrollIndicator={false}
				// As a community's page (phase1540): the figure being typed in the
				// calculator stays above the keyboard.
				automaticallyAdjustKeyboardInsets
				keyboardDismissMode="on-drag"
				keyboardShouldPersistTaps="handled"
				{...status.scroll}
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
					said={said}
					frameCredits={frameCredits}
					showPlace
					figures
					photos={photos}
					photosFirst
					onOpenPhoto={setViewing}
					expanded={filmFull}
					onToggleExpand={toggleFilmFull}
					title={{ name: data.name, ...(where ? { where } : {}) }}
					saved={saved}
					onBack={backOrFeed}
					// The heart is a like and a save, the card's rule.
					onToggleSave={() => {
						if (verdictPlace) toggleLike(verdictPlace);
					}}
					// Map, which stood over the city's card on the feed until that
					// block opened on the name (phase801), then on the band until
					// phase1111.
					{...(geoUnitId
						? {
								map: {
									onPress: () =>
										router.navigate({
											pathname: "/(tabs)/search",
											params: { focus: geoUnitId },
										}),
									label: `Show ${data.name} on the map`,
								},
							}
						: {})}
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

				<View style={styles.body} onLayout={status.onBodyLayout}>
					{/* The name, then the way into the city's own deck (phase404.3),
					    its neighbourhoods. The county stands there only where the
					    row under it has no metro area to name (phase1612). */}
					<NameBand
						onLayout={status.onBandLayout}
						name={data.name}
						{...(where && !data.area ? { place: where } : {})}
						{...(data.geoUnitId
							? {
									deck: (
										<PlaceDeckLink
											focus={{
												kind: "city",
												id: data.geoUnitId,
												name: data.name,
											}}
										/>
									),
								}
							: {})}
					/>

					{data.area && (
						<View style={styles.tour}>
							<UpRow kind="area" {...data.area} />
						</View>
					)}

					{!videoUrl && (
						<View style={styles.tour}>
							<TourButtons place={placeTour("city", data)} />
						</View>
					)}

					<CityBody data={data} />
				</View>
			</ScrollView>
			{choice && !filmFull && <PickFoot choice={choice} />}
			{status.backing}
			{viewing !== null && (
				<PhotoViewer
					photos={photos}
					initialIndex={viewing}
					onClose={() => setViewing(null)}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: colors.bg },
	center: {
		flex: 1,
		backgroundColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
		gap: 14,
	},
	err: { ...textStyles.footnote, fontSize: 17, color: colors.ink2 },

	/** The name band (`NameBand`) bleeds out of this padding. */
	body: { paddingHorizontal: 18, paddingTop: 20 },
	/** The two buttons of a place with no film, under its name. */
	tour: { marginTop: 14 },
});
