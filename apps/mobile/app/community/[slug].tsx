/**
 * `/community/[slug]` — "Why people love it".
 *
 * The destination of the community card's CTA (owner, 2026-08-02:
 * 「最后还有why people love it的跳转button」). The card had drawn that button since
 * the 2026-07-30 redline with no `onExplore` handler behind it, on the grounds
 * that there was nowhere to send it. Now there is.
 *
 * ── Scope: the button's own promise, not spec-v3 §3.3 ───────────────────────
 *
 * §3.3 specifies a six-section explore page anchored on 四柱 (安/学/便/潜). None
 * of the four has data on the live DB — no crime, school-rating or commute
 * source, `community_pois` populated for 1 of 8,679 communities,
 * `median_home_value` NULL on all of them, 3 of 260 listings carrying a
 * `community_id`. §3.4's own rule is 「缺数据显示 "–" 不编造」, and four
 * "not enough data" grades is not a destination worth pushing a screen for.
 *
 * What IS real is the material the button names: what residents said, and the
 * evidence under it. Server rules live in `apps/web/lib/communities/detail.ts`.
 *
 * ── Structure, top to bottom (owner's redesign notes, 2026-09-04/05) ────────
 *
 *   TourHero      the photos and the film, one plain frame (phase1087)
 *   NameBand      the name alone on its line; city/state under it, with
 *                 the homes' button (phase1111; one baseline until then)
 *   StatBand      residents / owner-occupied / median age, as numerals
 *   NearbyChart   counts of real places by kind, bars, biggest first
 *   WHY PEOPLE…   the card's three reasons, WITH their evidence lines
 *   ALSO SAID     every other stated reason, as labels only
 *   INTO          the interest ranking, chips, no ordinals
 *   REVIEWS       score, four dimension bars, the reviews themselves
 *
 * The through-line of the 2026-09-05 pass is "text is not preferred, numbers
 * are, except for the key insights": the blurb paragraph is gone, the reason
 * sentences survive only on the top three, and everything that was a
 * `label ——— value` row is now a numeral or a bar. Nothing was deleted for
 * space that is not still on the page as a figure.
 *
 * When a pillar gets a source, §3.3 is the target and this becomes its Vibe
 * section. It is not a placeholder in the meantime — every row on it is a real
 * row.
 *
 * ── A community with a profile (phase339) ───────────────────────────────────
 *
 * `communities.profile` is a researched document, and a community that has one
 * gets `ExploreBody` in place of everything between the headline and the
 * reviews: its Facts and seven sections, a card each (phase1540; it was a
 * screen of tiles, each opening its chart).
 * The sections above are what every other community still draws.
 */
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
import { AgeMark } from "../../components/community/AgeMark";
import { CommunityBody } from "../../components/community/CommunityBody";
import { CommunityFilms } from "../../components/community/CommunityFilms";
import { NameBand } from "../../components/community/NameBand";
import { PhotoViewer } from "../../components/community/PhotoViewer";
import { PlaceDeckLink } from "../../components/community/PlaceDeckLink";
import { TourHero } from "../../components/community/TourHero";
import { PageBar } from "../../components/page-bar/PageBar";
import { useStatusBacking } from "../../components/page-bar/status-backing";
import { useHomesOn } from "../../hooks/use-test-homes";
import { askPlace, contactAgent } from "../../lib/agent/contact";
import { communityDetailUrl } from "../../lib/api/base";
import type { CommunityDetailDTO } from "../../lib/community/detail-dto";
import { listedFilms, playingFilm } from "../../lib/community/films";
import { wallPhotos } from "../../lib/community/photos";
import type { RecentPlace } from "../../lib/feed/recent";
import { parseSubtitles } from "../../lib/feed/subtitles";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { loadJson, peekJson } from "../../lib/net/json-cache";
import { communityTour } from "../../lib/place/tour-ask";
import { backOrFeed } from "../../lib/share/back-or-feed";
import { openShareSheet } from "../../lib/share/share-sheet";
import { useLangStore } from "../../state/lang";
import { useSavedStore } from "../../state/saved";
import { toggleLike } from "../../state/verdict";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/* The DTO moved to `lib/community/detail-dto.ts` in phase261 — the compare
   screen reads the same wire shape, and two hand-kept copies of one contract
   is the defect the two phases before it were about. */

export default function CommunityWhyScreen() {
	const { slug } = useLocalSearchParams<{ slug: string }>();
	// Opened by an agent from where they choose: Select at the foot (phase1676).
	const choice = useChoice();
	const insets = useSafeAreaInsets();
	// The page's lines come in it: a buyer who changes it is sent them again.
	const lang = useLangStore((s) => s.lang);
	const homesOn = useHomesOn();
	const { width, height: screenH } = useWindowDimensions();
	// Drawn from the deck's read ahead when it is there (phase778).
	const [data, setData] = useState<CommunityDetailDTO | null>(() =>
		slug
			? (peekJson<CommunityDetailDTO>(communityDetailUrl(slug)) ?? null)
			: null,
	);
	const [error, setError] = useState<string | null>(null);
	// The film the buyer picked from the page's VIDEOS row (phase515); null
	// until they pick, and the page plays the feed card's.
	const [pickedFilm, setPickedFilm] = useState<string | null>(null);
	// The still open full screen, by its place in the page's photos (phase574).
	const [viewing, setViewing] = useState<number | null>(null);
	// The film at the whole screen, in place (phase680).
	const [filmFull, setFilmFull] = useState(false);
	const status = useStatusBacking(filmFull || viewing !== null);
	const scroller = useRef<ScrollView>(null);
	const toggleFilmFull = () => {
		if (!filmFull) scroller.current?.scrollTo({ y: 0, animated: false });
		setFilmFull(!filmFull);
	};

	// The listing hero's height rule (reference §3.1): clamp(340, 46vh, 460).
	const heroH = filmFull
		? screenH
		: Math.min(Math.max(340, screenH * 0.46), 460);

	// The community's save entry point lives HERE, not on the card face — the
	// card's top-right corner belongs to the tour video's place/distance label
	// (owner 2026-08-20: "remove the save button on the top right for cards").
	const saved = useSavedStore((s) => (data ? s.isSaved(data.id) : false));

	useEffect(() => {
		if (!slug) return;
		let alive = true;
		(async () => {
			try {
				const json = await loadJson<CommunityDetailDTO>(
					communityDetailUrl(slug),
				);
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
					<Text style={styles.err}>Couldn't load this neighborhood.</Text>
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

	const place = [data.city, data.state].filter(Boolean).join(", ");
	const center = data.center;
	/** This community as a verdict knows it — the row RECENT will show. */
	const verdictPlace: RecentPlace = {
		id: data.id,
		kind: "community",
		title: data.name,
		subtitle: place,
		...(data.heroUrl ? { thumbUrl: data.heroUrl } : {}),
	};
	// More than one film (phase515): the hero plays the one picked.
	const films = listedFilms(data);
	const film = playingFilm(films, pickedFilm, data.videoUrl);
	// Percho's own film is the one the feed card plays — without its end card
	// where there is such a cut — and ends as the card does (phase681; owner:
	// 「用一样的视频和结尾」). A Spotlight picked here ends on its agent's card.
	const pageFilmUrl = film?.videoUrl ?? data.videoUrl;
	const ownFilm = !!pageFilmUrl && pageFilmUrl === data.videoUrl;
	const bodyCut = ownFilm && !!data.bodyVideoUrl;
	const videoUrl = bodyCut ? data.bodyVideoUrl : pageFilmUrl;
	const segments = bodyCut
		? (data.bodyTourSegments ?? [])
		: film
			? (film.tourSegments ?? [])
			: (data.tourSegments ?? []);
	// Percho's own film's words (phase990); a Spotlight picked here has none.
	const subtitles = ownFilm ? parseSubtitles(data.subtitles) : [];
	const said = ownFilm ? parseSubtitles(data.inLang?.subtitles) : [];
	const frameCredits = ownFilm ? parseSubtitles(data.frameCredits) : [];
	// With one film the page's own fields say whose it is (phase858).
	const filmBy = film ? film.by : data.videoBy;
	const filmPortrait = film
		? film.portrait === true
		: data.videoPortrait === true;
	// The picked film's own photos (phase626); the page's on an older API.
	const photos = wallPhotos(film?.photos ? film : data);
	const profile = data.profile;
	return (
		<View style={styles.root}>
			<ScrollView
				ref={scroller}
				scrollEnabled={!filmFull}
				contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
				showsVerticalScrollIndicator={false}
				// The payment calculator's figures are typed (phase1540): the
				// one being typed stays above the keyboard, a drag puts the
				// keyboard away, and a tap on another figure goes to it.
				automaticallyAdjustKeyboardInsets
				keyboardDismissMode="on-drag"
				keyboardShouldPersistTaps="handled"
				{...status.scroll}
			>
				{/*
				 * The film with its places as a strip — the listing hero's pattern.
				 * Same film the feed card plays (HLS for an assembled tour, mp4 for
				 * a legacy AI video); the strip appears only when the film's
				 * structure is known.
				 */}
				<TourHero
					// A picked film starts from its own first place — the one the
					// page opened on too, picked while its photos show (phase1191:
					// same url, same key, and the hero stayed on the photos).
					key={`${videoUrl ?? "none"}${pickedFilm === null ? "" : ":picked"}`}
					watchId={`community/${slug}`}
					width={width}
					height={heroH}
					{...(videoUrl ? { videoUrl } : {})}
					{...(data.heroUrl ? { heroUrl: data.heroUrl } : {})}
					initial={data.name.trim().charAt(0).toUpperCase()}
					segments={segments}
					subtitles={subtitles}
					said={said}
					frameCredits={frameCredits}
					showPlace
					photos={photos}
					// The photos first; a film picked from the row below plays.
					photosFirst={pickedFilm === null}
					onOpenPhoto={setViewing}
					expanded={filmFull}
					onToggleExpand={toggleFilmFull}
					title={{ name: data.name, ...(place ? { where: place } : {}) }}
					{...(filmBy
						? {
								agent: {
									name: filmBy.name,
									photoUrl: filmBy.photoUrl,
									onPress: () => contactAgent(filmBy, askPlace(data)),
								},
							}
						: {})}
					portrait={filmPortrait}
					saved={saved}
					onBack={backOrFeed}
					// The heart is a like and a save, the card's rule.
					onToggleSave={() => toggleLike(verdictPlace)}
					{...(center
						? {
								map: {
									onPress: () =>
										router.navigate({
											pathname: "/(tabs)/search",
											params: {
												focusLat: String(center.lat),
												focusLng: String(center.lng),
												focusKind: "community",
											},
										}),
									label: `Show ${data.name} on the map`,
								},
							}
						: {})}
					// Share (phase D) — the public web page for this community,
					// which opens here when the buyer has the app (phase335).
					onShare={() =>
						openShareSheet({
							kind: "community",
							slug: data.slug,
							name: data.name,
							...(data.heroUrl ? { image: data.heroUrl } : {}),
							...(data.city ? { where: `${data.city}, ${data.state}` } : {}),
						})
					}
				/>

				<View style={styles.body} onLayout={status.onBodyLayout}>
					{/* Headline under the media, where the listing page puts its own:
					    the name, then the city with the way into the neighbourhood's
					    own deck (phase404.4) — its homes. A build without homes does
					    not ask whether there are any. */}
					<NameBand
						onLayout={status.onBandLayout}
						name={data.name}
						{...(place ? { place } : {})}
						{...(profile?.age ? { mark: <AgeMark age={profile.age} /> } : {})}
						{...(data.visit ? { go: { name: data.name, ...data.visit } } : {})}
						{...(LISTINGS_IN_APP || homesOn
							? {
									deck: (
										<PlaceDeckLink
											focus={{
												kind: "community",
												id: data.slug,
												name: data.name,
											}}
										/>
									),
								}
							: {})}
					/>

					{data.cityPage && (
						<View style={styles.tour}>
							<UpRow kind="city" name={data.city} {...data.cityPage} />
						</View>
					)}

					{!videoUrl && (
						<View style={styles.tour}>
							<TourButtons place={communityTour(data)} />
						</View>
					)}

					{film && (
						<CommunityFilms
							films={films}
							playing={film}
							place={askPlace(data)}
							onPick={(f) => setPickedFilm(f.videoUrl)}
						/>
					)}

					<CommunityBody data={data} width={width} />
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
		alignItems: "center",
		justifyContent: "center",
		gap: 14,
		backgroundColor: colors.bg,
	},
	err: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		paddingHorizontal: 32,
	},

	/** The name band (`NameBand`) bleeds out of this padding. */
	body: { paddingHorizontal: 18, paddingTop: 20 },
	/** The two buttons of a place with no film, under its name. */
	tour: { marginTop: 14 },
});
