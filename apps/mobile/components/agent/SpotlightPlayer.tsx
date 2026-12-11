/**
 * A finished Spotlight on its own page (phase439): the poster with a play
 * button; a tap plays it with sound, another pauses. One film at a time,
 * app-wide (`lib/media/one-player.ts`) — it takes over before it plays and
 * lets go when the page closes.
 */
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { letGo, takeOver } from "../../lib/media/one-player";
import { colors, explore, radii } from "../../theme/tokens";

export function SpotlightPlayer({
	url,
	poster,
	height,
	width,
	fit = "cover",
	onStart,
}: {
	url: string;
	poster: string;
	height: number;
	/** Set where the parent does not stretch it — alone it is only as wide as its play button. */
	width?: number;
	/** "contain" shows the whole frame, for material of any shape. */
	fit?: "cover" | "contain";
	/** Its first play — a client's picks tell the agent a tour was watched (phase919). */
	onStart?: () => void;
}) {
	const [playing, setPlaying] = useState(false);
	const [started, setStarted] = useState(false);
	const player = useVideoPlayer(url, (p) => {
		p.loop = true;
		p.muted = false;
	});

	useEffect(() => {
		const sub = player.addListener("playingChange", (e) =>
			setPlaying(e.isPlaying),
		);
		return () => {
			sub.remove();
			// The player may already be released when the page closes; pausing
			// it then throws ("Calling the 'pause' function has failed").
			try {
				player.pause();
			} catch {}
			letGo(player);
		};
	}, [player]);

	const toggle = () => {
		if (player.playing) {
			player.pause();
			return;
		}
		takeOver(player, "spotlight page");
		player.muted = false;
		if (!started) onStart?.();
		setStarted(true);
		player.play();
	};

	return (
		<Pressable
			onPress={toggle}
			style={[styles.box, { height, width }]}
			accessibilityRole="button"
			accessibilityLabel={
				playing ? "Pause the spotlight" : "Play the spotlight"
			}
		>
			<VideoView
				player={player}
				style={StyleSheet.absoluteFill}
				contentFit={fit}
				nativeControls={false}
			/>
			{started ? null : (
				<Image
					source={{ uri: poster }}
					style={StyleSheet.absoluteFill}
					resizeMode={fit}
				/>
			)}
			{playing ? null : (
				<View style={styles.play}>
					<Text style={styles.playGlyph}>▶</Text>
				</View>
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	box: {
		borderRadius: radii.tile,
		overflow: "hidden",
		backgroundColor: colors.ink,
		alignItems: "center",
		justifyContent: "center",
	},
	play: {
		width: 54,
		height: 54,
		borderRadius: 27,
		backgroundColor: explore.scrim,
		alignItems: "center",
		justifyContent: "center",
	},
	playGlyph: { color: colors.onCard, fontSize: 22, marginLeft: 4 },
});
