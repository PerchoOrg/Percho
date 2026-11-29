/**
 * One of the agent's photos or videos, full screen (phase445; owner
 * 2026-11-29: 「可以看到照片了但是点击不能打开」). A tap on a tile of the
 * Spotlight page's grid opens it; Done or a tap on the photo closes it.
 */
import { Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { FilmMedia } from "../../lib/agent/api";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { SpotlightPlayer } from "./SpotlightPlayer";

export function MediaViewer({
	item,
	onClose,
}: {
	item: FilmMedia | null;
	onClose: () => void;
}) {
	const insets = useSafeAreaInsets();
	const { width, height } = useWindowDimensions();
	const full = item?.fullUrl ?? item?.url ?? null;
	return (
		<Modal
			visible={item !== null}
			animationType="fade"
			presentationStyle="overFullScreen"
			transparent
			onRequestClose={onClose}
		>
			<View style={styles.screen}>
				{item && full ? (
					item.kind === "video" && item.fullUrl ? (
						<View style={styles.center}>
							<SpotlightPlayer
								url={item.fullUrl}
								poster={item.url ?? ""}
								height={Math.round(height * 0.7)}
							/>
						</View>
					) : (
						<Pressable style={styles.center} onPress={onClose}>
							<Image
								source={{ uri: full }}
								style={{ width, height: height * 0.8 }}
								resizeMode="contain"
							/>
						</Pressable>
					)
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
