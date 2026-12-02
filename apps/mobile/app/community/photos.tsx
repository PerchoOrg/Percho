/**
 * `/community/photos` — a community's Photos wall (phase572).
 *
 * Owner, 2026-12-02: a buyer should be able to see all of a community's
 * photos, "even they are not part of video". Opened from the count on the
 * Explore page's film. Built like the listing page's `PhotoGrid` and
 * `PhotoViewer` — the same near-black ground, three tiles across, a tap opens
 * the whole photo — with the film's places where the listing has rooms: one
 * section per place, its distance beside the name.
 *
 * A route rather than an overlay on the Explore page, so that page's film
 * pauses while this is up (`TourHero` waits whenever its page loses focus).
 * It asks for the page's own answer again; the CDN holds it.
 *
 * The viewer credits the photo's author when it has one — Google's Places
 * policy asks for the credit wherever the photo is displayed.
 */
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	FlatList,
	Image,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiBase } from "../../lib/api/base";
import type {
	CommunityDetailDTO,
	CommunityPhotoDTO,
} from "../../lib/community/detail-dto";
import {
	photoCaption,
	photoSections,
	wallPhotos,
} from "../../lib/community/photos";
import { backOrFeed } from "../../lib/share/back-or-feed";
import { explore, fonts } from "../../theme/tokens";

const GUTTER = 4;
const SIDE = 12;

function Viewer({
	photos,
	initialIndex,
	onClose,
}: {
	photos: readonly CommunityPhotoDTO[];
	initialIndex: number;
	onClose: () => void;
}) {
	const { width, height } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const [index, setIndex] = useState(initialIndex);
	const listRef = useRef<FlatList<CommunityPhotoDTO>>(null);

	const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const next = Math.round(e.nativeEvent.contentOffset.x / width);
		if (next !== index && next >= 0 && next < photos.length) setIndex(next);
	};

	const current = photos[index];
	const caption = current ? photoCaption(current) : "";

	return (
		<View style={styles.overlay}>
			<View style={[styles.bar, { paddingTop: insets.top }]}>
				<Pressable
					onPress={onClose}
					hitSlop={12}
					style={styles.barBtn}
					accessibilityRole="button"
					accessibilityLabel="Close"
				>
					<Text style={styles.barGlyph}>✕</Text>
				</Pressable>
				<Text style={styles.counter}>
					{index + 1} / {photos.length}
				</Text>
				<View style={styles.barBtn} />
			</View>
			<FlatList
				ref={listRef}
				data={photos as CommunityPhotoDTO[]}
				keyExtractor={(p) => p.id}
				horizontal
				pagingEnabled
				showsHorizontalScrollIndicator={false}
				initialScrollIndex={initialIndex}
				getItemLayout={(_, i) => ({
					length: width,
					offset: width * i,
					index: i,
				})}
				onScroll={handleScroll}
				scrollEventThrottle={32}
				renderItem={({ item }) => (
					<View style={[styles.slide, { width }]}>
						<Image
							source={{ uri: item.url }}
							style={{ width, height: height * 0.72 }}
							resizeMode="contain"
						/>
					</View>
				)}
			/>
			<View style={[styles.captionWrap, { paddingBottom: insets.bottom + 14 }]}>
				{!!caption && <Text style={styles.caption}>{caption}</Text>}
				{!!current?.credit && (
					<Text style={styles.credit}>Photo: {current.credit}</Text>
				)}
			</View>
		</View>
	);
}

export default function CommunityPhotosScreen() {
	const { slug, name } = useLocalSearchParams<{
		slug: string;
		name?: string;
	}>();
	const { width } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const [photos, setPhotos] = useState<CommunityPhotoDTO[] | null>(null);
	const [failed, setFailed] = useState(false);
	/** The photo the viewer is open on; null while the wall is up. */
	const [viewing, setViewing] = useState<number | null>(null);

	useEffect(() => {
		if (!slug) return;
		let alive = true;
		(async () => {
			try {
				const res = await fetch(
					`${apiBase()}/api/mobile/community/${encodeURIComponent(slug)}`,
				);
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				const json = (await res.json()) as CommunityDetailDTO;
				if (alive) setPhotos(wallPhotos(json));
			} catch {
				if (alive) setFailed(true);
			}
		})();
		return () => {
			alive = false;
		};
	}, [slug]);

	const sections = useMemo(() => photoSections(photos ?? []), [photos]);
	const tile = (width - SIDE * 2 - GUTTER * 2) / 3;

	return (
		<View style={styles.root}>
			<View style={[styles.bar, { paddingTop: insets.top }]}>
				<Pressable
					onPress={backOrFeed}
					hitSlop={12}
					style={styles.barBtn}
					accessibilityRole="button"
					accessibilityLabel="Back"
				>
					<Text style={styles.barGlyph}>←</Text>
				</Pressable>
				<Text style={styles.title} numberOfLines={1}>
					{name ? `${name} · Photos` : "Photos"}
				</Text>
				<View style={styles.barBtn} />
			</View>

			{photos === null && !failed && (
				<View style={styles.center}>
					<ActivityIndicator color={explore.onMedia} />
				</View>
			)}
			{(failed || photos?.length === 0) && (
				<View style={styles.center}>
					<Text style={styles.empty}>
						{failed ? "Couldn't load the photos." : "No photos yet."}
					</Text>
				</View>
			)}

			{!!photos?.length && (
				<ScrollView
					contentContainerStyle={{
						paddingHorizontal: SIDE,
						paddingBottom: insets.bottom + 20,
					}}
				>
					{sections.map((section) => (
						<View key={section.key}>
							<View style={styles.head}>
								<Text style={styles.headName} numberOfLines={1}>
									{section.name || "More photos"}
								</Text>
								{!!section.distance && (
									<Text style={styles.headDistance}>{section.distance}</Text>
								)}
							</View>
							<View style={styles.grid}>
								{section.indices.map((i) => {
									const photo = photos[i];
									if (!photo) return null;
									return (
										<Pressable
											key={photo.id}
											onPress={() => setViewing(i)}
											style={{ width: tile, height: tile }}
											accessibilityRole="imagebutton"
											accessibilityLabel={photoCaption(photo) || "Photo"}
										>
											<Image
												source={{ uri: photo.thumbUrl }}
												style={styles.tileImg}
												resizeMode="cover"
											/>
										</Pressable>
									);
								})}
							</View>
						</View>
					))}
				</ScrollView>
			)}

			{/* Mounted only while open, as on the listing page (`PhotoViewer`). */}
			{photos && viewing !== null && (
				<Viewer
					photos={photos}
					initialIndex={viewing}
					onClose={() => setViewing(null)}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: explore.overlayBg },
	overlay: {
		...StyleSheet.absoluteFill,
		zIndex: 20,
		backgroundColor: explore.overlayBg,
	},
	bar: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		paddingHorizontal: 16,
		paddingBottom: 10,
	},
	barBtn: { width: 24, alignItems: "center" },
	barGlyph: { color: explore.onMedia, fontSize: 19 },
	title: {
		flexShrink: 1,
		color: explore.onMedia,
		fontSize: 16,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	counter: {
		color: explore.onMedia,
		fontSize: 14,
		fontWeight: "600",
		fontVariant: ["tabular-nums"],
		fontFamily: fonts.ui,
	},
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	empty: { color: explore.onMediaDim, fontSize: 15, fontFamily: fonts.ui },
	head: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 10,
		paddingTop: 18,
		paddingBottom: 7,
	},
	headName: {
		flexShrink: 1,
		color: explore.onMedia,
		fontSize: 15,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	headDistance: {
		color: explore.onMediaDim,
		fontSize: 14,
		fontFamily: fonts.ui,
	},
	grid: { flexDirection: "row", flexWrap: "wrap", gap: GUTTER },
	tileImg: { width: "100%", height: "100%", borderRadius: 8 },
	slide: { flex: 1, justifyContent: "center" },
	captionWrap: {
		paddingHorizontal: 18,
		paddingTop: 14,
		minHeight: 30,
		gap: 3,
	},
	caption: {
		color: explore.onMedia,
		fontSize: 15,
		lineHeight: 20,
		fontFamily: fonts.ui,
	},
	credit: {
		color: explore.onMediaDim,
		fontSize: 13,
		lineHeight: 18,
		fontFamily: fonts.ui,
	},
});
