/**
 * The photos and videos of one message (phase1174; `/demos/client-chat-v2`,
 * "发出去的样子"): chosen together, they go as one group — a picture alone at
 * its own shape, more as a grid two across — a video with a play mark and its
 * length. A tap opens them full screen, where a swipe moves between them
 * (`MediaViewer`, which the conversation holds once, outside its list: the
 * list is drawn upside down, and nothing full-screen should hang inside it).
 *
 * A file is at the server's own address, which answers this account only when
 * asked with its token; one still on its way is drawn from the phone.
 */
import type { MessageMedia } from "@percho/shared/messages";
import { VideoView, useVideoPlayer } from "expo-video";
import { useMemo, useState } from "react";
import {
	FlatList,
	Image,
	Modal,
	Text as NativeText,
	Pressable,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MEDIA_WIDE, aloneHeight, lengthWords } from "../../lib/messages/media";
import { useAuthStore } from "../../state/auth";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

const WIDE = MEDIA_WIDE;
const GAP = 3;
const HALF = (WIDE - GAP) / 2;

/**
 * How the server's address is asked for; a file on the phone needs nothing.
 * The same object from one drawing to the next, so a conversation read again
 * every ten seconds does not fetch its pictures again.
 */
function useSource(url: string) {
	const token = useAuthStore((s) => s.session?.access_token);
	return useMemo(
		() =>
			url.startsWith("http") && token
				? { uri: url, headers: { Authorization: `Bearer ${token}` } }
				: { uri: url },
		[url, token],
	);
}

export function MediaGroup({
	media,
	faded = false,
	onOpen,
	style,
}: {
	media: readonly MessageMedia[];
	/** On its way. */
	faded?: boolean;
	/** The one tapped, by its place in the group. */
	onOpen: (index: number) => void;
	style?: StyleProp<ViewStyle>;
}) {
	const alone = media.length === 1 ? media[0] : undefined;
	return (
		<View style={[styles.group, faded && styles.faded, style]}>
			{media.map((m, i) => {
				// Two across; a last one left over takes the row.
				const wide =
					alone !== undefined || (i === media.length - 1 && i % 2 === 0);
				return (
					<Pressable
						key={`${m.url}:${i}`}
						style={{
							width: wide ? WIDE : HALF,
							height: alone ? aloneHeight(alone) : HALF,
						}}
						onPress={() => onOpen(i)}
						disabled={faded}
						accessibilityRole="imagebutton"
					>
						<Tile item={m} />
					</Pressable>
				);
			})}
		</View>
	);
}

function Tile({ item }: { item: MessageMedia }) {
	const source = useSource(item.url);
	if (item.kind === "photo")
		return (
			<Image
				resizeMethod="resize"
				source={source}
				style={styles.fill}
				resizeMode="cover"
			/>
		);
	return (
		<View style={styles.fill}>
			<Still source={source} />
			<View style={styles.play}>
				<View style={styles.playDisc}>
					<View style={styles.playMark} />
				</View>
			</View>
			{item.seconds ? (
				<NativeText style={styles.length}>
					{lengthWords(item.seconds)}
				</NativeText>
			) : null}
		</View>
	);
}

/** A video at rest: its first frame, with no sound and nothing to press. */
function Still({ source }: { source: ReturnType<typeof useSource> }) {
	const player = useVideoPlayer(source, (p) => {
		p.muted = true;
	});
	return (
		<VideoView
			player={player}
			style={styles.fill}
			contentFit="cover"
			nativeControls={false}
			pointerEvents="none"
		/>
	);
}

export function MediaViewer({
	media,
	index,
	onClose,
}: {
	media: readonly MessageMedia[];
	/** The one opened, or null when closed. */
	index: number | null;
	onClose: () => void;
}) {
	const insets = useSafeAreaInsets();
	const { width, height } = useWindowDimensions();
	const [current, setCurrent] = useState(index ?? 0);
	// A new open starts on the one tapped.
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
						data={media}
						keyExtractor={(m, i) => `${m.url}:${i}`}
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
						renderItem={({ item, index: i }) => (
							<View style={[styles.page, { width, height }]}>
								{item.kind === "photo" ? (
									<Pressable onPress={onClose}>
										<Whole item={item} width={width} height={height * 0.8} />
									</Pressable>
								) : i === current ? (
									// Only the page on screen holds a player: a swipe away stops it.
									<Playing item={item} width={width} height={height * 0.8} />
								) : null}
							</View>
						)}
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

type Sized = { item: MessageMedia; width: number; height: number };

function Whole({ item, width, height }: Sized) {
	return (
		<Image
			resizeMethod="resize"
			source={useSource(item.url)}
			style={{ width, height }}
			resizeMode="contain"
		/>
	);
}

function Playing({ item, width, height }: Sized) {
	const player = useVideoPlayer(useSource(item.url), (p) => {
		p.play();
	});
	return (
		<VideoView
			player={player}
			style={{ width, height }}
			contentFit="contain"
			nativeControls
		/>
	);
}

const PLAY = 44;

const styles = StyleSheet.create({
	group: {
		width: WIDE,
		flexDirection: "row",
		flexWrap: "wrap",
		gap: GAP,
		borderRadius: 18,
		overflow: "hidden",
	},
	faded: { opacity: 0.6 },
	fill: { flex: 1, backgroundColor: colors.surface2 },
	play: {
		position: "absolute",
		left: 0,
		right: 0,
		top: 0,
		bottom: 0,
		alignItems: "center",
		justifyContent: "center",
	},
	playDisc: {
		width: PLAY,
		height: PLAY,
		borderRadius: PLAY / 2,
		backgroundColor: "rgba(0,0,0,0.5)",
		alignItems: "center",
		justifyContent: "center",
	},
	/** A triangle from three borders: the app bundles no SVG renderer. */
	playMark: {
		width: 0,
		height: 0,
		marginLeft: 4,
		borderTopWidth: 9,
		borderBottomWidth: 9,
		borderLeftWidth: 14,
		borderTopColor: "transparent",
		borderBottomColor: "transparent",
		borderLeftColor: colors.onCard,
	},
	length: {
		...textStyles.note,
		position: "absolute",
		right: 8,
		bottom: 8,
		overflow: "hidden",
		borderRadius: 8,
		paddingHorizontal: 7,
		paddingVertical: 1,
		backgroundColor: "rgba(0,0,0,0.55)",
		color: colors.onCard,
		fontWeight: "600",
	},
	screen: { flex: 1, backgroundColor: "#000000" },
	page: { alignItems: "center", justifyContent: "center" },
	done: { position: "absolute", right: 20 },
	doneTxt: { ...textStyles.headline, color: colors.onCard },
});
