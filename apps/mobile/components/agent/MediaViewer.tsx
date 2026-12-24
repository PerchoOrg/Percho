/**
 * The agent's photos and videos, full screen (phase445; owner
 * 2026-11-29: 「可以看到照片了但是点击不能打开」). A tap on a tile of the
 * Spotlight page's grid opens it; a swipe left or right moves to the next
 * or previous one (phase499: 「点开后左右滑动看别的」). Done or a tap on a
 * photo closes it. Only the page on screen mounts a video player — a swipe
 * away unmounts it, which pauses it.
 */
import { useState } from "react";
import {
	FlatList,
	Image,
	Modal,
	Pressable,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { FilmMedia } from "../../lib/agent/api";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { SpotlightPlayer } from "./SpotlightPlayer";

export function MediaViewer({
	items,
	index,
	onClose,
}: {
	items: FilmMedia[];
	/** The item opened, or null when the viewer is closed. */
	index: number | null;
	onClose: () => void;
}) {
	const insets = useSafeAreaInsets();
	const { width, height } = useWindowDimensions();
	const [current, setCurrent] = useState(index ?? 0);
	// A new open starts on the tapped item.
	const [openedAt, setOpenedAt] = useState(index);
	if (index !== openedAt) {
		setOpenedAt(index);
		if (index !== null) setCurrent(index);
	}

	return (
		<Modal
			visible={index !== null}
			animationType="fade"
			presentationStyle="overFullScreen"
			transparent
			onRequestClose={onClose}
		>
			<View style={styles.screen}>
				{index !== null ? (
					<FlatList
						data={items}
						keyExtractor={(m) => m.id}
						horizontal
						pagingEnabled
						showsHorizontalScrollIndicator={false}
						initialScrollIndex={index}
						getItemLayout={(_, i) => ({
							length: width,
							offset: width * i,
							index: i,
						})}
						onMomentumScrollEnd={(e) =>
							setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))
						}
						renderItem={({ item, index: i }) => {
							const full = item.fullUrl ?? item.url ?? null;
							return (
								<View style={{ width, height }}>
									{!full ? null : item.kind === "video" && item.fullUrl ? (
										<View style={styles.center}>
											{i === current ? (
												<SpotlightPlayer
													url={item.fullUrl}
													poster={item.url ?? ""}
													height={Math.round(height * 0.7)}
													width={width}
													fit="contain"
												/>
											) : item.url ? (
												<Image
													resizeMethod="resize"
													source={{ uri: item.url }}
													style={{ width, height: height * 0.7 }}
													resizeMode="contain"
												/>
											) : null}
										</View>
									) : (
										<Pressable style={styles.center} onPress={onClose}>
											<Image
												resizeMethod="resize"
												source={{ uri: full }}
												style={{ width, height: height * 0.8 }}
												resizeMode="contain"
											/>
										</Pressable>
									)}
								</View>
							);
						}}
					/>
				) : null}
				<Pressable
					onPress={onClose}
					hitSlop={12}
					accessibilityRole="button"
					style={[styles.done, { top: insets.top + 10 }]}
				>
					<Text style={styles.doneTxt}>Done</Text>
				</Pressable>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#000000" },
	center: { flex: 1, alignItems: "center", justifyContent: "center" },
	done: { position: "absolute", right: 20 },
	doneTxt: { ...textStyles.headline, color: colors.onCard },
});
