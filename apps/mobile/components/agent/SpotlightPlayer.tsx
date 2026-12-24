/**
 * A finished Spotlight on its own page (phase439): the poster with a play
 * button; a tap plays it with sound, another pauses. One film at a time,
 * app-wide (`lib/media/one-player.ts`) — it takes over before it plays and
 * lets go when the page closes.
 */
import {
	type SpokenLine,
	fillLines,
	lineEm,
} from "@percho/shared/subtitle-lines";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	Image,
	Platform,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { androidFilmBuffer } from "../../lib/media/buffer";
import { letGo, takeOver } from "../../lib/media/one-player";
import { colors, explore, fonts, radii } from "../../theme/tokens";

/** A subtitle's type and its line, as shares of the film's width — the web page's (`Film.tsx`). */
const LINE_SIZE = 0.047;
const LINE_WIDTH = 0.928;
/** What the line holds, a little under: the width is reckoned here, not measured. */
const LINE_EM = (LINE_WIDTH / LINE_SIZE) * 0.95;

export function SpotlightPlayer({
	url,
	poster,
	height,
	width,
	fit = "cover",
	filmWidth,
	subtitles,
	spoken = true,
	onStart,
	onReach,
}: {
	url: string;
	poster: string;
	height: number;
	/** Set where the parent does not stretch it — alone it is only as wide as its play button. */
	width?: number;
	/** "contain" shows the whole frame, for material of any shape. */
	fit?: "cover" | "contain";
	/** How wide the film is drawn, for its subtitles. */
	filmWidth?: number;
	/** Its subtitles, a list a sentence (phase1135), laid to the film's full width. */
	subtitles?: SpokenLine[][];
	/** They are in the narrator's own language. */
	spoken?: boolean;
	/** Its first play — a client's picks tell the agent a tour was watched (phase919). */
	onStart?: () => void;
	/** A quarter, a half and nine tenths of it reached, each told once (phase1063.8). */
	onReach?: (pct: 25 | 50 | 90) => void;
}) {
	const [playing, setPlaying] = useState(false);
	const [started, setStarted] = useState(false);
	const player = useVideoPlayer(url, (p) => {
		p.loop = true;
		p.muted = false;
	});
	// Android holds a player's buffer on a heap with a ceiling (`buffer.ts`); a
	// client's picks have a film for every place.
	useEffect(() => {
		if (Platform.OS !== "android") return;
		player.bufferOptions = androidFilmBuffer(playing);
	}, [player, playing]);
	const reached = useRef(0);
	const told = useRef(onReach);
	told.current = onReach;
	const watched = onReach !== undefined;
	const lines = useMemo(
		() =>
			(subtitles ?? []).flatMap((s) => fillLines(s, lineEm, LINE_EM, spoken)),
		[subtitles, spoken],
	);
	const [line, setLine] = useState("");

	useEffect(() => {
		if (!watched && lines.length === 0) return;
		player.timeUpdateEventInterval = lines.length > 0 ? 0.2 : 1;
		const sub = player.addListener("timeUpdate", (e) => {
			const length = player.duration;
			if (!(length > 0)) return;
			const at = e.currentTime / length;
			setLine(lines.find(([from, to]) => at >= from && at < to)?.[2] ?? "");
			for (const pct of [25, 50, 90] as const) {
				if (pct > reached.current && e.currentTime / length >= pct / 100) {
					reached.current = pct;
					told.current?.(pct);
				}
			}
		});
		return () => sub.remove();
	}, [player, watched, lines]);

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
					resizeMethod="resize"
					source={{ uri: poster }}
					style={StyleSheet.absoluteFill}
					resizeMode={fit}
				/>
			)}
			{line && filmWidth ? (
				<LinearGradient
					colors={["transparent", "rgba(0,0,0,0.55)"]}
					style={styles.shade}
					pointerEvents="none"
				>
					<Text
						style={[
							styles.line,
							{
								fontSize: filmWidth * LINE_SIZE,
								width: filmWidth * LINE_WIDTH,
							},
						]}
						numberOfLines={1}
						adjustsFontSizeToFit
						minimumFontScale={0.8}
					>
						{line}
					</Text>
				</LinearGradient>
			) : null}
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
	shade: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: "32%",
		justifyContent: "flex-end",
		alignItems: "center",
		paddingBottom: 16,
	},
	line: {
		fontFamily: fonts.display,
		fontWeight: "600",
		color: colors.onCard,
		textShadowColor: "rgba(0,0,0,0.85)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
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
