/**
 * `/area/[slug]` — a metro area: its film, its Facts, and its sections —
 * where in it to live, price, work, getting around, weather (phase1461; the
 * sections since phase1551).
 *
 * The destination of a metro area card's Explore (owner, 2026-12-28:
 * 「现在做都会区的卡片和页面」). Built as the city's page is — the same hero, the
 * same name band, the same heart — and, since his 「explore页面需要整体和city
 * community保持一致」 (2026-12-29), the same body: one block of Facts, the
 * sections a card each, the sources at the foot
 * (`components/area/AreaBody.tsx`).
 *
 * At a city's parity since phase1470 (owner 2026-12-29, of what a city's page
 * has and this one lacked: 「都做」): the film's photographs behind the Photos ·
 * Video switch and in the viewer; Map — an area has no mark of its own on the
 * map, so it opens centred on the area's point, as a community's does; Share,
 * its film page on the site (`/watch/area/<slug>`); and on the band "Browse
 * cities ›", the deck of its cities that have a film.
 */
import type { AreaDetailDTO } from "@percho/shared/area";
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
import { AreaBody } from "../../components/area/AreaBody";
import { TourButtons } from "../../components/cards/TourButtons";
import { NameBand } from "../../components/community/NameBand";
import { PhotoViewer } from "../../components/community/PhotoViewer";
import { AreaDeckLink } from "../../components/community/PlaceDeckLink";
import { TourHero } from "../../components/community/TourHero";
import { PageBar } from "../../components/page-bar/PageBar";
import { useStatusBacking } from "../../components/page-bar/status-backing";
import { areaDetailUrl } from "../../lib/api/base";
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

export default function AreaScreen() {
	const { slug } = useLocalSearchParams<{ slug: string }>();
	const insets = useSafeAreaInsets();
	// The page's lines come in it: a buyer who changes it is sent them again.
	const lang = useLangStore((s) => s.lang);
	const { width, height: screenH } = useWindowDimensions();
	// Drawn from the deck's read ahead when it is there, as a city's page is.
	const [data, setData] = useState<AreaDetailDTO | null>(() =>
		slug ? (peekJson<AreaDetailDTO>(areaDetailUrl(slug)) ?? null) : null,
	);
	const [error, setError] = useState<string | null>(null);
	// The still open full screen, by its place in the page's photos.
	const [viewing, setViewing] = useState<number | null>(null);
	// The film at the whole screen, in place, as the city page's.
	const [filmFull, setFilmFull] = useState(false);
	const status = useStatusBacking(filmFull || viewing !== null);
	const scroller = useRef<ScrollView>(null);
	const toggleFilmFull = () => {
		if (!filmFull) scroller.current?.scrollTo({ y: 0, animated: false });
		setFilmFull(!filmFull);
	};
	// The city page's hero height: clamp(340, 46vh, 460).
	const heroH = filmFull
		? screenH
		: Math.min(Math.max(340, screenH * 0.46), 460);

	// Saved under the id its feed card carries, so the card's heart and this
	// page's are one save.
	const savedId = data?.geoUnitId ? `area-${data.geoUnitId}` : null;
	const saved = useSavedStore((s) => (savedId ? s.isSaved(savedId) : false));

	useEffect(() => {
		if (!slug) return;
		let alive = true;
		(async () => {
			try {
				const json = await loadJson<AreaDetailDTO>(areaDetailUrl(slug));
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
					<Text style={styles.err}>Couldn't load this metro area.</Text>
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

	/** This area as a verdict knows it, under its feed card's own id. */
	const verdictPlace: RecentPlace | null = savedId
		? {
				id: savedId,
				kind: "area",
				title: data.name,
				subtitle: data.state,
				...(data.posterUrl ? { thumbUrl: data.posterUrl } : {}),
				geoUnitId: data.geoUnitId,
			}
		: null;
	// What the band says under the name: the kind word, then the state. Put
	// in the buyer's language as it is drawn, part by part.
	const where = ["Metro area", data.state].filter(Boolean).join(" · ");
	const photos = wallPhotos(data);
	const center = data.center;
	const citySlugs = data.citySlugs ?? [];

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
				<TourHero
					watchId={`area/${slug}`}
					width={width}
					height={heroH}
					{...(data.videoUrl ? { videoUrl: data.videoUrl } : {})}
					{...(data.posterUrl ? { heroUrl: data.posterUrl } : {})}
					initial={data.name.trim().charAt(0).toUpperCase()}
					segments={data.tourSegments ?? []}
					subtitles={parseSubtitles(data.subtitles)}
					said={parseSubtitles(data.inLang?.subtitles)}
					frameCredits={parseSubtitles(data.frameCredits)}
					showPlace
					photos={photos}
					photosFirst
					onOpenPhoto={setViewing}
					expanded={filmFull}
					onToggleExpand={toggleFilmFull}
					title={{ name: data.name, where: data.state }}
					saved={saved}
					onBack={backOrFeed}
					onToggleSave={() => {
						if (verdictPlace) toggleLike(verdictPlace);
					}}
					// Map: by point, as a community's — the map draws no mark for
					// a metro area to be found by — at the whole area's span.
					{...(center
						? {
								map: {
									onPress: () =>
										router.navigate({
											pathname: "/(tabs)/search",
											params: {
												focusLat: String(center.lat),
												focusLng: String(center.lng),
												focusKind: "area",
											},
										}),
									label: `Show ${data.name} on the map`,
								},
							}
						: {})}
					// Share: the area's film page on the site, which opens here
					// when the buyer has the app.
					onShare={() =>
						openShareSheet({
							kind: "area",
							slug: data.slug,
							name: data.name,
							...(data.posterUrl ? { image: data.posterUrl } : {}),
							where: data.state,
						})
					}
				/>

				<View style={styles.body} onLayout={status.onBodyLayout}>
					<NameBand
						onLayout={status.onBandLayout}
						name={data.name}
						place={where}
						// The way into the area's own deck: its cities that have a
						// film. The pill draws itself only when one is in the pool.
						{...(citySlugs.length > 0
							? {
									deck: (
										<AreaDeckLink
											focus={{
												kind: "area",
												id: data.slug,
												name: data.name,
												citySlugs,
											}}
										/>
									),
								}
							: {})}
					/>
					{!data.videoUrl && (
						<View style={styles.tour}>
							<TourButtons place={placeTour("area", data)} />
						</View>
					)}
					<AreaBody data={data} />
				</View>
			</ScrollView>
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
