/**
 * `/agent/<filmId>` — one Spotlight (phase426): where it stands, the material
 * it has, and the two things an agent does with a draft — add more, and ask
 * for the film.
 *
 * The finished film, its numbers and the share sheet join this page when
 * the first one is live; until then "live" is a state Percho sets.
 */
import * as Haptics from "expo-haptics";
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
import { CONSENT, SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function SpotlightScreen() {
	const insets = useSafeAreaInsets();
	const { id, failed } = useLocalSearchParams<{
		id: string;
		failed?: string;
	}>();
	const reload = useAgentStore((s) => s.load);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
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
		// Show the answer at once, then read it back (owner, 2026-11-29: 「点击之后
		// 没有反应」 — the only change used to be a badge's colour).
		void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
		setFilm((f) =>
			f
				? {
						...f,
						status: "submitted",
						missing: null,
						line: { state: "checking", detail: "" },
					}
				: f,
		);
		load();
		if (userId) void reload(userId);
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

					<Steps film={film} />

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
							<Text style={styles.foot}>{CONSENT}</Text>
						</>
					) : null}
				</ScrollView>
			)}
		</View>
	);
}

/**
 * What happens to a Spotlight, step by step, with where this one is (phase434).
 * Fills the page with the thing the agent is waiting for instead of white
 * space (owner, 2026-11-29: 「这个页面有大量空白 点击之后没有反应」).
 */
function Steps({ film }: { film: FilmDetail }) {
	const usable = film.media.filter((m) => m.status !== "not_used");
	const inside = usable.filter((m) => m.inCommunity).length;
	const at =
		film.status === "draft"
			? 0
			: film.status === "submitted"
				? 1
				: film.status === "live"
					? 3
					: -1;
	const steps = [
		{
			title: "Your material",
			line:
				film.status === "draft" && film.missing
					? film.missing
					: `${usable.length} ${usable.length === 1 ? "item" : "items"}, ${inside} inside ${film.community.name}`,
		},
		{
			title: "Percho makes the film",
			line: "Your shots first, then the schools and parks nearby.",
		},
		{
			title: "Percho watches it",
			line: "Before any buyer sees it — usually within a day.",
		},
		{
			title: "Live in the app",
			line: "Buyers see it with your name, and your link opens it.",
		},
	];
	if (film.status === "rejected") {
		return (
			<View style={styles.steps}>
				<Text style={styles.stepTitle}>Not published</Text>
				<Text style={styles.stepLine}>{film.line.detail}</Text>
			</View>
		);
	}
	return (
		<View style={styles.steps}>
			{steps.map((st, i) => {
				const done =
					i < at ||
					(film.status === "draft" && i === 0 && !film.missing) ||
					film.status === "live";
				const now = i === at && !done;
				return (
					<View key={st.title} style={styles.step}>
						<View
							style={[styles.dot, done && styles.dotDone, now && styles.dotNow]}
						>
							{done ? <Text style={styles.dotTick}>✓</Text> : null}
						</View>
						<View style={styles.stepText}>
							<Text
								style={[styles.stepTitle, !done && !now && styles.stepLater]}
							>
								{st.title}
							</Text>
							<Text style={styles.stepLine}>{st.line}</Text>
						</View>
					</View>
				);
			})}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	steps: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		padding: 14,
		gap: 14,
		marginTop: 18,
	},
	step: { flexDirection: "row", gap: 12 },
	dot: {
		width: 22,
		height: 22,
		borderRadius: 11,
		borderWidth: 1.5,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 1,
	},
	dotDone: { backgroundColor: colors.pos, borderColor: colors.pos },
	dotNow: { borderColor: colors.accent, borderWidth: 6 },
	dotTick: { color: colors.onCard, fontSize: 12, fontWeight: "700" },
	stepText: { flex: 1 },
	stepTitle: { ...textStyles.headline, color: colors.ink },
	stepLater: { color: colors.ink2 },
	stepLine: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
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
	// Four across, square: the material is a check that it all arrived, not
	// the page's subject — the steps above are.
	cell: {
		width: "23.6%",
		aspectRatio: 1,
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
