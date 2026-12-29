/**
 * `/area/[slug]` — a metro area: its film, its Facts, and its tiles — where
 * in it to live, cost, commute, weather, schools, life (phase1461).
 *
 * The destination of a metro area card's Explore (owner, 2026-12-28:
 * 「现在做都会区的卡片和页面」). Built as the city's page is — the same hero, the
 * same name band, the same heart — and, since his 「explore页面需要整体和city
 * community保持一致」 (2026-12-29), the same body: one block of Facts, tiles
 * that open sheets, the sources at the foot (`components/area/AreaBody.tsx`).
 * `?open=<tile>` opens on that tile's sheet, as a city's does.
 *
 * No Map and no Share on the film: the map's marks are cities and
 * communities, and the site has no film page for an area to send.
 */
import type { AreaDetailDTO } from "@percho/shared/area";
import { useLocalSearchParams } from "expo-router";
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
import { NameBand } from "../../components/community/NameBand";
import { TourHero } from "../../components/community/TourHero";
import { PageBar } from "../../components/page-bar/PageBar";
import { useStatusBacking } from "../../components/page-bar/status-backing";
import { areaDetailUrl } from "../../lib/api/base";
import type { RecentPlace } from "../../lib/feed/recent";
import { parseSubtitles } from "../../lib/feed/subtitles";
import { loadJson, peekJson } from "../../lib/net/json-cache";
import { backOrFeed } from "../../lib/share/back-or-feed";
import { useSavedStore } from "../../state/saved";
import { toggleLike } from "../../state/verdict";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function AreaScreen() {
	const { slug, open } = useLocalSearchParams<{
		slug: string;
		open?: string;
	}>();
	const insets = useSafeAreaInsets();
	const { width, height: screenH } = useWindowDimensions();
	// Drawn from the deck's read ahead when it is there, as a city's page is.
	const [data, setData] = useState<AreaDetailDTO | null>(() =>
		slug ? (peekJson<AreaDetailDTO>(areaDetailUrl(slug)) ?? null) : null,
	);
	const [error, setError] = useState<string | null>(null);
	// The film at the whole screen, in place, as the city page's.
	const [filmFull, setFilmFull] = useState(false);
	const status = useStatusBacking(filmFull);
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
	}, [slug]);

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

	return (
		<View style={styles.root}>
			<ScrollView
				ref={scroller}
				scrollEnabled={!filmFull}
				contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
				showsVerticalScrollIndicator={false}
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
					frameCredits={parseSubtitles(data.frameCredits)}
					showPlace
					expanded={filmFull}
					onToggleExpand={toggleFilmFull}
					title={{ name: data.name, where: data.state }}
					saved={saved}
					onBack={backOrFeed}
					onToggleSave={() => {
						if (verdictPlace) toggleLike(verdictPlace);
					}}
				/>

				<View style={styles.body} onLayout={status.onBodyLayout}>
					<NameBand
						onLayout={status.onBandLayout}
						name={data.name}
						place={where}
					/>
					<AreaBody data={data} width={width} open={open} />
				</View>
			</ScrollView>
			{status.backing}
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
});
