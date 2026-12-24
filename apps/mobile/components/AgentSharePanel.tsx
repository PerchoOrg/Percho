/**
 * What a signed-in agent gets from the share button (phase637): the place,
 * and two things to do with it — send its link, or download its film as a
 * file for the apps that take no link. It replaces the system menu of
 * phase592 ("Share link / Share video"), which the owner called a test.
 * A buyer never sees it: their share button opens the link sheet at once.
 *
 * Not a Modal: iOS's share sheet cannot be presented over one, and both
 * buttons end in it. Mounted once, in the root layout.
 */
import { useEffect } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
	FadeIn,
	FadeOut,
	SlideInDown,
	SlideOutDown,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { haptics } from "../lib/haptics";
import { panelWords } from "../lib/share/panel-words";
import { sendLink } from "../lib/share/share-sheet";
import { shareVideo } from "../lib/share/share-video";
import { useAgentStore } from "../state/agent";
import { useSharePanel } from "../state/share-panel";
import { colors, radii } from "../theme/tokens";

const ICON = {
	link: [
		"M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2",
		"M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2",
	],
	down: ["M12 4v11", "M7.5 11l4.5 4.5 4.5-4.5", "M5 19.5h14"],
};

function Tile({
	icon,
	title,
	note,
	onPress,
}: {
	icon: readonly string[];
	title: string;
	note: string;
	onPress: () => void;
}) {
	return (
		<Pressable
			style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${title}. ${note}`}
		>
			<View style={styles.disc}>
				<Svg width={26} height={26} viewBox="0 0 24 24">
					{icon.map((d) => (
						<Path
							key={d}
							d={d}
							fill="none"
							stroke={colors.onBand}
							strokeWidth={1.9}
							strokeLinecap="round"
							strokeLinejoin="round"
						/>
					))}
				</Svg>
			</View>
			<Text style={styles.tileTitle}>{title}</Text>
			<Text style={styles.tileNote}>{note}</Text>
		</Pressable>
	);
}

export function AgentSharePanel() {
	const target = useSharePanel((s) => s.target);
	const onShared = useSharePanel((s) => s.onShared);
	const close = useSharePanel((s) => s.close);
	const shareCard = useAgentStore((s) => s.agent?.shareCard === true);
	const insets = useSafeAreaInsets();

	useEffect(() => {
		if (target) haptics.cardSettle();
	}, [target]);

	if (!target) return null;
	const words = panelWords(shareCard);
	// The panel goes first; the system sheet opens on the page behind it.
	const then = (act: () => void) => () => {
		close();
		act();
	};
	const sent = onShared ?? undefined;

	return (
		<View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
			<Animated.View
				style={styles.backdrop}
				entering={FadeIn.duration(160)}
				exiting={FadeOut.duration(140)}
			>
				<Pressable
					style={StyleSheet.absoluteFill}
					onPress={close}
					accessibilityRole="button"
					accessibilityLabel="Close"
				/>
			</Animated.View>
			<Animated.View
				style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}
				entering={SlideInDown.duration(240)}
				exiting={SlideOutDown.duration(180)}
			>
				<View style={styles.grabber} />
				<View style={styles.what}>
					{target.image ? (
						<Image
							resizeMethod="resize"
							source={{ uri: target.image }}
							style={styles.thumb}
						/>
					) : null}
					<View style={styles.whatWords}>
						<Text style={styles.name} numberOfLines={1}>
							{target.name}
						</Text>
						{target.where ? (
							<Text style={styles.where} numberOfLines={1}>
								{target.where}
							</Text>
						) : null}
					</View>
				</View>
				<View style={styles.tiles}>
					<Tile
						icon={ICON.link}
						{...words.link}
						onPress={then(() => sendLink(target, sent))}
					/>
					<Tile
						icon={ICON.down}
						{...words.video}
						onPress={then(
							() =>
								void shareVideo({ kind: target.kind, slug: target.slug }, sent),
						)}
					/>
				</View>
				<Pressable
					style={styles.cancel}
					onPress={close}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.cancelText}>Cancel</Text>
				</Pressable>
			</Animated.View>
		</View>
	);
}

const styles = StyleSheet.create({
	backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
	sheet: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		backgroundColor: colors.surface,
		borderTopLeftRadius: radii.sheet,
		borderTopRightRadius: radii.sheet,
		paddingTop: 10,
		paddingHorizontal: 20,
	},
	grabber: {
		alignSelf: "center",
		width: 38,
		height: 5,
		borderRadius: radii.pill,
		backgroundColor: colors.border,
		marginBottom: 16,
	},
	what: { flexDirection: "row", alignItems: "center", gap: 13 },
	thumb: {
		width: 54,
		height: 54,
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
	},
	whatWords: { flex: 1, minWidth: 0 },
	name: {
		color: colors.ink,
		fontSize: 20,
		fontWeight: "700",
		letterSpacing: -0.2,
	},
	where: { color: colors.ink2, fontSize: 15, marginTop: 2 },
	tiles: { flexDirection: "row", gap: 12, marginTop: 18 },
	tile: {
		flex: 1,
		alignItems: "center",
		borderRadius: radii.btn,
		backgroundColor: colors.surface2,
		paddingTop: 16,
		paddingBottom: 14,
		paddingHorizontal: 10,
	},
	tilePressed: { opacity: 0.7 },
	disc: {
		width: 52,
		height: 52,
		borderRadius: radii.pill,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 10,
	},
	tileTitle: { color: colors.ink, fontSize: 17, fontWeight: "700" },
	tileNote: {
		color: colors.ink2,
		fontSize: 13.5,
		lineHeight: 18,
		textAlign: "center",
		marginTop: 4,
	},
	cancel: { alignSelf: "center", paddingVertical: 14 },
	cancelText: { color: colors.ink2, fontSize: 17, fontWeight: "600" },
});
