/**
 * The home page's photos (phase543): every one whole, moved only by hand.
 *
 * `PhotoHero` is the top of the page — the first photo in a 3:2 box, the rest
 * a swipe to the side, and under it the next two and a way to all of them.
 * `PhotoColumn` is "all of them": the gallery in the agent's order, each at
 * its own shape, one under another.
 *
 * It replaced `MediaCarousel`, whose hero was the home's film and photos
 * cropped to fill a tall box. Owner, 2026-12-02: 「home explore页面…还没有改成
 * 照片」; and of the feed card, 「explore里完全手动」 — nothing here moves on
 * its own.
 *
 * Photos are drawn as FMLS sent them (`contain`, no crop, no filter).
 */
import { useMemo, useRef, useState } from "react";
import {
	FlatList,
	Image,
	Modal,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import type { DetailPhotoDTO } from "../../../lib/listing/detail-dto";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { Text } from "../../Text";

/** The hero's box, and a photo's shape when its size was not recorded. */
const HERO_ASPECT = 3 / 2;
const GAP = 3;

interface PhotoHeroProps {
	photos: readonly DetailPhotoDTO[];
	width: number;
	/** "Active", as FMLS says it. */
	status?: string;
	/** Open every photo, at this one. */
	onOpen: (index: number) => void;
	/** The buyer swiped to another photo. */
	onSwipe?: (index: number) => void;
}

export function PhotoHero({
	photos,
	width,
	status,
	onOpen,
	onSwipe,
}: PhotoHeroProps) {
	const [index, setIndex] = useState(0);
	const height = Math.round(width / HERO_ASPECT);
	if (photos.length === 0) return null;

	const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const next = Math.round(e.nativeEvent.contentOffset.x / width);
		if (next !== index) {
			setIndex(next);
			onSwipe?.(next);
		}
	};
	const second = photos[1];
	const third = photos[2];
	const fourth = photos[3];
	const rest = photos.length - 3;

	return (
		<View>
			<View style={{ width, height }}>
				<FlatList
					data={photos}
					keyExtractor={(p) => p.id}
					horizontal
					pagingEnabled
					showsHorizontalScrollIndicator={false}
					onMomentumScrollEnd={onEnd}
					getItemLayout={(_, i) => ({
						length: width,
						offset: width * i,
						index: i,
					})}
					initialNumToRender={2}
					windowSize={3}
					renderItem={({ item, index: i }) => (
						<Pressable
							onPress={() => onOpen(i)}
							accessibilityRole="imagebutton"
							accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}
						>
							<Image
								resizeMethod="resize"
								source={{ uri: item.url }}
								resizeMode="contain"
								style={[styles.photo, { width, height }]}
							/>
						</Pressable>
					)}
				/>
				<View style={styles.over} pointerEvents="none">
					{status ? (
						<View style={styles.status}>
							<View style={styles.statusDot} />
							<Text style={styles.statusText}>{status}</Text>
						</View>
					) : (
						<View />
					)}
					{photos.length > 1 && (
						<View style={styles.count}>
							<Text style={styles.countText}>
								{`${index + 1} / ${photos.length}`}
							</Text>
						</View>
					)}
				</View>
			</View>
			{second && third && (
				<View
					style={[
						styles.tiles,
						{ height: Math.round((width - GAP * 2) / 3 / HERO_ASPECT) },
					]}
				>
					{[second, third].map((photo, i) => (
						<Pressable
							key={photo.id}
							style={styles.tile}
							onPress={() => onOpen(i + 1)}
							accessibilityRole="imagebutton"
							accessibilityLabel={`Photo ${i + 2} of ${photos.length}`}
						>
							<Image
								resizeMethod="resize"
								source={{ uri: photo.url }}
								resizeMode="cover"
								style={StyleSheet.absoluteFill}
							/>
						</Pressable>
					))}
					<Pressable
						style={styles.tile}
						onPress={() => onOpen(0)}
						accessibilityRole="button"
						accessibilityLabel={`All ${photos.length} photos`}
					>
						{fourth && (
							<Image
								resizeMethod="resize"
								source={{ uri: fourth.url }}
								resizeMode="cover"
								style={StyleSheet.absoluteFill}
							/>
						)}
						<View style={styles.allWash}>
							<Text style={styles.allText}>
								{rest > 0 ? `+ ${rest} photos` : "All photos"}
							</Text>
						</View>
					</Pressable>
				</View>
			)}
		</View>
	);
}

interface PhotoColumnProps {
	photos: readonly DetailPhotoDTO[];
	width: number;
	topInset: number;
	initialIndex: number;
	onClose: () => void;
}

export function PhotoColumn({
	photos,
	width,
	topInset,
	initialIndex,
	onClose,
}: PhotoColumnProps) {
	const listRef = useRef<FlatList<DetailPhotoDTO>>(null);
	// Each photo's height at this width, and where it starts — so the list
	// can open on the photo that was tapped.
	const layout = useMemo(() => {
		let offset = 0;
		return photos.map((p) => {
			const aspect = p.width && p.height ? p.width / p.height : HERO_ASPECT;
			const length = Math.round(width / aspect) + GAP;
			const at = { length, offset };
			offset += length;
			return at;
		});
	}, [photos, width]);

	return (
		<Modal visible animationType="slide" onRequestClose={onClose}>
			<View style={[styles.column, { paddingTop: topInset }]}>
				<View style={styles.columnHead}>
					<Text style={styles.columnTitle}>{`${photos.length} photos`}</Text>
					<Pressable
						onPress={onClose}
						hitSlop={12}
						accessibilityRole="button"
						accessibilityLabel="Close"
						style={styles.close}
					>
						<Text style={styles.closeGlyph}>✕</Text>
					</Pressable>
				</View>
				<FlatList
					ref={listRef}
					data={photos}
					keyExtractor={(p) => p.id}
					initialScrollIndex={Math.min(initialIndex, photos.length - 1)}
					getItemLayout={(_, i) => ({
						length: layout[i]?.length ?? 0,
						offset: layout[i]?.offset ?? 0,
						index: i,
					})}
					initialNumToRender={4}
					windowSize={5}
					renderItem={({ item, index: i }) => (
						<Image
							resizeMethod="resize"
							source={{ uri: item.url }}
							resizeMode="contain"
							style={[
								styles.photo,
								{
									width,
									height: (layout[i]?.length ?? GAP) - GAP,
									marginBottom: GAP,
								},
							]}
							accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}
						/>
					)}
				/>
			</View>
		</Modal>
	);
}

const PILL = "rgba(14,13,11,0.55)";

const styles = StyleSheet.create({
	photo: { backgroundColor: colors.surface2 },
	over: {
		position: "absolute",
		left: 12,
		right: 12,
		bottom: 12,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	status: {
		height: 28,
		paddingHorizontal: 11,
		borderRadius: 14,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		backgroundColor: "rgba(255,255,255,0.94)",
	},
	statusDot: {
		width: 8,
		height: 8,
		borderRadius: 4,
		backgroundColor: colors.accent,
	},
	statusText: { ...textStyles.note, fontWeight: "700", color: colors.ink },
	count: {
		height: 28,
		paddingHorizontal: 11,
		borderRadius: 14,
		justifyContent: "center",
		backgroundColor: PILL,
	},
	countText: { ...textStyles.note, fontWeight: "600", color: "#FFFFFF" },
	tiles: { flexDirection: "row", gap: GAP, marginTop: GAP },
	tile: { flex: 1, backgroundColor: colors.surface2, overflow: "hidden" },
	allWash: {
		...StyleSheet.absoluteFill,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "rgba(0,0,0,0.55)",
	},
	allText: { ...textStyles.footnote, fontWeight: "700", color: "#FFFFFF" },
	column: { flex: 1, backgroundColor: colors.bg },
	columnHead: {
		height: 48,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 18,
	},
	columnTitle: { ...textStyles.headline, color: colors.ink },
	close: {
		width: 32,
		height: 32,
		borderRadius: 16,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.surface2,
	},
	closeGlyph: { fontSize: 15, color: colors.ink },
});
