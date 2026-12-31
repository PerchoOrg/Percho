/**
 * PhotoViewer — one of a place's photos, whole, over its Explore page
 * (phase574, owner: 「点一下看大图」). Opened by tapping a still in the hero's
 * Photos half; the listing page's `PhotoViewer` for a community or a city:
 * `contain` on the near-black ground, swipe to the next, the place and its
 * distance underneath — and the photo's author, which Google and a CC BY
 * licence ask for wherever the photo is displayed.
 *
 * An absolutely-positioned View, not a Modal and not a route (he asked for no
 * other page); the screen mounts it only while open.
 */
import { useState } from "react";
import {
	FlatList,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBackKey } from "../../lib/back-key";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import { photoCaption } from "../../lib/community/photos";
import { explore, fonts } from "../../theme/tokens";
import { Text } from "../Text";
import { TimedImage } from "../TimedImage";

export interface PhotoViewerProps {
	photos: readonly CommunityPhotoDTO[];
	initialIndex: number;
	onClose: () => void;
}

export function PhotoViewer({
	photos,
	initialIndex,
	onClose,
}: PhotoViewerProps) {
	const { width, height } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const [index, setIndex] = useState(initialIndex);
	useBackKey(true, onClose);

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
					style={styles.closeBtn}
					accessibilityRole="button"
					accessibilityLabel="Close"
				>
					<Text style={styles.close}>✕</Text>
				</Pressable>
				<Text style={styles.counter}>
					{index + 1} / {photos.length}
				</Text>
				<View style={styles.closeBtn} />
			</View>
			<FlatList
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
				initialNumToRender={1}
				windowSize={3}
				onScroll={handleScroll}
				scrollEventThrottle={32}
				renderItem={({ item }) => (
					<View style={[styles.slide, { width }]}>
						<TimedImage
							resizeMethod="resize"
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

const styles = StyleSheet.create({
	overlay: {
		...StyleSheet.absoluteFill,
		zIndex: 20,
		backgroundColor: explore.overlayBg,
	},
	bar: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 16,
		paddingBottom: 10,
	},
	closeBtn: { width: 32, height: 32, justifyContent: "center" },
	close: { color: explore.onMedia, fontSize: 21 },
	counter: {
		color: explore.onMedia,
		fontSize: 14,
		fontWeight: "600",
		fontVariant: ["tabular-nums"],
		fontFamily: fonts.ui,
	},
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
