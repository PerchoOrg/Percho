/**
 * `/agent/<filmId>` — one Spotlight (phase426): where it stands, the material
 * it has, and the two things an agent does with a draft — add more, and ask
 * for the film.
 *
 * The finished film, its numbers and the share sheet join this page when
 * the first one is live; until then "live" is a state Percho sets.
 */
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StateBadge } from "../../components/agent/StateBadge";
import {
	type FilmDetail,
	getFilm,
	problem,
	submitFilm,
} from "../../lib/agent/api";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function SpotlightScreen() {
	const insets = useSafeAreaInsets();
	const { id, failed } = useLocalSearchParams<{
		id: string;
		failed?: string;
	}>();
	const reload = useAgentStore((s) => s.load);
	const [film, setFilm] = useState<FilmDetail | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const load = useCallback(() => {
		void getFilm(id).then((r) => {
			if (r.ok) setFilm(r.data.film);
			else setError(problem(r));
		});
	}, [id]);
	useFocusEffect(load);

	const ask = async () => {
		setBusy(true);
		const r = await submitFilm(id);
		setBusy(false);
		if (!r.ok) {
			Alert.alert("Not yet", problem(r));
			return;
		}
		load();
		void reload();
	};

	return (
		<View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
			<View style={styles.bar}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.back}>‹ You</Text>
				</Pressable>
			</View>
			{!film ? (
				<View style={styles.center}>
					{error ? (
						<Text style={styles.error}>{error}</Text>
					) : (
						<ActivityIndicator color={colors.ink} />
					)}
				</View>
			) : (
				<ScrollView
					contentContainerStyle={[
						styles.body,
						{ paddingBottom: insets.bottom + 28 },
					]}
				>
					<Text style={styles.eyebrow}>{SPOTLIGHT.full.toUpperCase()}</Text>
					<Text style={styles.title}>{film.community.name}</Text>
					<View style={styles.stateRow}>
						<StateBadge state={film.line.state} />
						<Text style={styles.detail}>{film.line.detail}</Text>
					</View>
					{failed ? (
						<Text style={styles.error}>
							{failed} {failed === "1" ? "file" : "files"} didn’t arrive. Add{" "}
							{failed === "1" ? "it" : "them"} again.
						</Text>
					) : null}

					<Text style={styles.head}>YOUR MATERIAL · {film.media.length}</Text>
					<View style={styles.grid}>
						{film.media.map((m) => (
							<View key={m.id} style={styles.cell}>
								{m.url ? (
									<Image
										source={{ uri: m.url }}
										style={[
											StyleSheet.absoluteFill,
											m.status === "not_used" && styles.dim,
										]}
									/>
								) : null}
								{m.kind === "video" ? (
									<Text style={styles.vid}>
										▶ {m.durationS ? `${Math.round(m.durationS)}s` : ""}
									</Text>
								) : null}
								{m.status === "not_used" ? (
									<Text style={styles.reason} numberOfLines={2}>
										{m.reason ?? "Not used"}
									</Text>
								) : m.inCommunity ? (
									<Text style={styles.inside}>Inside</Text>
								) : null}
							</View>
						))}
					</View>

					{film.status === "draft" ? (
						<>
							<Pressable
								style={styles.ghost}
								onPress={() =>
									router.push({
										pathname: "/agent/new",
										params: { film: film.id },
									})
								}
								accessibilityRole="button"
							>
								<Text style={styles.ghostTxt}>Add photos and videos</Text>
							</Pressable>
							<Pressable
								style={[
									styles.cta,
									(film.missing !== null || busy) && styles.ctaDisabled,
								]}
								disabled={film.missing !== null || busy}
								onPress={ask}
								accessibilityRole="button"
							>
								{busy ? (
									<ActivityIndicator color={colors.onCard} />
								) : (
									<Text style={styles.ctaTxt}>{SPOTLIGHT.ask}</Text>
								)}
							</Pressable>
							<Text style={styles.foot}>
								Percho cuts the film from your material and the schools and
								parks nearby, and watches it before buyers see it.
							</Text>
						</>
					) : null}
				</ScrollView>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	bar: { height: 44, justifyContent: "center", paddingHorizontal: 20 },
	back: { ...textStyles.headline, color: colors.accent },
	center: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
	},
	body: { paddingHorizontal: 20 },
	eyebrow: { ...textStyles.caption, color: colors.ink2 },
	title: { ...textStyles.title1, color: colors.ink, marginTop: 4 },
	stateRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		marginTop: 10,
		flexWrap: "wrap",
	},
	detail: { ...textStyles.footnote, color: colors.ink2, flexShrink: 1 },
	head: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 26,
		marginBottom: 10,
	},
	grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
	cell: {
		width: "31.8%",
		aspectRatio: 3 / 4,
		borderRadius: 10,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	dim: { opacity: 0.35 },
	vid: {
		position: "absolute",
		right: 6,
		top: 6,
		...textStyles.footnote,
		fontSize: 11,
		color: colors.onCard,
		textShadowColor: "rgba(0,0,0,0.6)",
		textShadowRadius: 3,
	},
	inside: {
		position: "absolute",
		left: 6,
		bottom: 6,
		...textStyles.footnote,
		fontSize: 11,
		fontWeight: "600",
		color: colors.onCard,
		textShadowColor: "rgba(0,0,0,0.6)",
		textShadowRadius: 3,
	},
	reason: {
		position: "absolute",
		left: 6,
		right: 6,
		bottom: 6,
		...textStyles.footnote,
		fontSize: 11,
		color: colors.ink,
	},
	ghost: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 22,
	},
	ghostTxt: { ...textStyles.headline, color: colors.ink },
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 10,
	},
	ctaDisabled: { opacity: 0.45 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	foot: { ...textStyles.footnote, color: colors.ink2, marginTop: 12 },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 10 },
});
