/**
 * `/agent/<filmId>` — one Neighborhood Spotlight (phase426; redrawn phase439
 * from `/demos/spotlight-screens-v6`, owner 2026-11-29: 「按这个做到app里」).
 *
 * Top to bottom: the finished Spotlight when Percho has made one (else a panel
 * saying what is missing or that it is being made), the full name with its
 * state, at most two buttons, the agent's options, then the photos and videos.
 * The owner's notes behind it: one label per state and no explanatory lines
 * (「就显示状态」); "spotlight", never "film"; names in full, smaller when long;
 * the agent's name on the video, their photo, and narration in their voice.
 */
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
	ActionSheetIOS,
	ActivityIndicator,
	Alert,
	Image,
	Platform,
	Pressable,
	ScrollView,
	Share,
	StyleSheet,
	Switch,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MediaViewer } from "../../components/agent/MediaViewer";
import { SpotlightPlayer } from "../../components/agent/SpotlightPlayer";
import { StateBadge } from "../../components/agent/StateBadge";
import {
	type FilmDetail,
	type FilmMedia,
	type FilmOptions,
	MAX_ITEMS,
	addMedia,
	deleteFilm,
	finishPhoto,
	getFilm,
	markUploaded,
	problem,
	remakeFilm,
	setFilmActive,
	setFilmOptions,
	shareUrl,
	startPhoto,
	submitFilm,
} from "../../lib/agent/api";
import {
	pickMaterial,
	pickPhoto,
	uploadAll,
	uploadJpeg,
} from "../../lib/agent/device";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Past this many characters a name drops from 22 pt to 17 and may take two lines. */
const LONG_NAME = 22;

function initials(name: string): string {
	return name
		.split(/\s+/)
		.map((w) => w[0] ?? "")
		.join("")
		.slice(0, 2)
		.toUpperCase();
}

export default function SpotlightScreen() {
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const { id, failed } = useLocalSearchParams<{
		id: string;
		failed?: string;
	}>();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agent = useAgentStore((s) => s.agent);
	const setAgent = useAgentStore((s) => s.setAgent);
	const reload = useAgentStore((s) => s.load);
	const [film, setFilm] = useState<FilmDetail | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState<
		null | "make" | "photo" | "option" | "remake"
	>(null);
	// Material going up from the grid's + tile: done of total.
	const [adding, setAdding] = useState<{ done: number; total: number } | null>(
		null,
	);
	const [viewing, setViewing] = useState<FilmMedia | null>(null);

	const load = useCallback(() => {
		void getFilm(id).then((r) => {
			if (r.ok) setFilm(r.data.film);
			else setError(problem(r));
		});
	}, [id]);
	useFocusEffect(load);

	const make = async () => {
		setBusy("make");
		const r = await submitFilm(id);
		setBusy(null);
		if (!r.ok) {
			Alert.alert("Not yet", problem(r));
			return;
		}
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

	/**
	 * The grid's + tile (phase446): the library opens over this page and the
	 * picked photos go up here, the tile counting them — no screen of its own.
	 */
	const addMore = async () => {
		const r = await pickMaterial(MAX_ITEMS);
		if (r.kind === "unavailable") {
			Alert.alert(
				"Update Percho",
				"This version can’t open your photos yet. Update the app from TestFlight or the App Store.",
			);
			return;
		}
		if (r.kind === "cancelled" || r.items.length === 0) return;
		const total = r.items.length;
		setAdding({ done: 0, total });
		const added = await addMedia(
			id,
			r.items.map((m) => m.item),
		);
		if (!added.ok) {
			setAdding(null);
			Alert.alert("Couldn’t add them", problem(added));
			return;
		}
		const arrived = await uploadAll(
			added.data.uploads,
			r.items.map((m) => m.uri),
			(done) => setAdding({ done, total }),
		);
		if (arrived.length > 0) await markUploaded(id, arrived);
		setAdding(null);
		if (arrived.length < total) {
			const n = total - arrived.length;
			Alert.alert(
				`${n} ${n === 1 ? "file" : "files"} didn’t arrive`,
				"Add again.",
			);
		}
		load();
		if (userId) void reload(userId);
	};

	const remake = async () => {
		setBusy("remake");
		const r = await remakeFilm(id);
		setBusy(null);
		if (r.ok) setFilm(r.data.film);
		else load();
	};

	/**
	 * The ••• menu (phase451; owner 2026-11-29: 「状态管理 可以activate
	 * deactivate delete」): a live Spotlight switches off and on; any can be
	 * deleted, after a second ask.
	 */
	const manage = () => {
		if (!film) return;
		const live = film.status === "live";
		const on = film.active !== false;
		const options = [
			...(live ? [on ? "Deactivate" : "Activate"] : []),
			"Delete",
			"Cancel",
		];
		const pick = (i: number) => {
			if (options[i] === "Delete") confirmDelete();
			else if (options[i] === "Deactivate") void switchTo(false);
			else if (options[i] === "Activate") void switchTo(true);
		};
		if (Platform.OS === "ios") {
			ActionSheetIOS.showActionSheetWithOptions(
				{
					options,
					destructiveButtonIndex: options.indexOf("Delete"),
					cancelButtonIndex: options.length - 1,
				},
				pick,
			);
			return;
		}
		Alert.alert(film.community.name, undefined, [
			...options.slice(0, -1).map((text, i) => ({
				text,
				onPress: () => pick(i),
				...(text === "Delete" ? { style: "destructive" as const } : {}),
			})),
			{ text: "Cancel", style: "cancel" as const },
		]);
	};

	const switchTo = async (active: boolean) => {
		const r = await setFilmActive(id, active);
		if (r.ok) setFilm(r.data.film);
		else Alert.alert("Couldn’t change it", problem(r));
		if (userId) void reload(userId);
	};

	const confirmDelete = () =>
		Alert.alert(
			"Delete this spotlight?",
			"Its video and your photos are removed. This can’t be undone.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Delete",
					style: "destructive",
					onPress: () => {
						void deleteFilm(id).then((r) => {
							if (!r.ok) {
								Alert.alert("Couldn’t delete it", problem(r));
								return;
							}
							if (userId) void reload(userId);
							router.back();
						});
					},
				},
			],
		);

	const share = () => {
		if (!film?.community.slug || !agent) return;
		void Share.share({
			url: shareUrl(film.community.slug, agent.slug),
			message: `${film.community.name} — a Neighborhood Spotlight by ${agent.name}`,
		});
	};

	const changePhoto = async () => {
		const uri = await pickPhoto();
		if (!uri) return;
		setBusy("photo");
		const slot = await startPhoto();
		const sent = slot.ok ? await uploadJpeg(slot.data.url, uri) : false;
		const done = slot.ok && sent ? await finishPhoto(slot.data.path) : null;
		setBusy(null);
		if (!done?.ok) {
			Alert.alert("Couldn’t save the photo", "Please try again.");
			return;
		}
		if (userId) setAgent(userId, done.data.agent);
	};

	const setOption = async (patch: Partial<FilmOptions>) => {
		if (!film) return;
		if (patch.narration === "agent" && !agent?.hasVoice) {
			// No voice yet: record it first; that screen switches this Spotlight to it.
			router.push({ pathname: "/agent/voice", params: { film: film.id } });
			return;
		}
		setFilm({ ...film, options: { ...film.options, ...patch } });
		setBusy("option");
		const r = await setFilmOptions(film.id, patch);
		setBusy(null);
		if (r.ok) setFilm(r.data.film);
		else load();
	};

	if (!film) {
		return (
			<View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
				{error ? (
					<Text style={styles.error}>{error}</Text>
				) : (
					<ActivityIndicator color={colors.ink} />
				)}
			</View>
		);
	}

	const state = film.line.state;
	const long = film.community.name.length > LONG_NAME;
	// The whole frame, as the feed card shows it (owner 2026-11-29: 「显示的video
	// 应该和卡片一样大 或者等比列不然看不到全部」): films are 1080×1576.
	const heroHeight = Math.round(((width - 40) * 1576) / 1080);
	// Explicit on both sides: `aspectRatio` gave the cells no height at all in
	// this wrapping row on device (owner's screenshot, phase444).
	const cellSide = Math.floor((width - 40 - 15) / 4);

	return (
		<View style={[styles.screen, { paddingTop: insets.top + 4 }]}>
			<View style={styles.bar}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={8}
					accessibilityRole="button"
					style={styles.barSide}
				>
					<Text style={styles.back}>‹ You</Text>
				</Pressable>
				<Text style={styles.barTitle}>{SPOTLIGHT.page}</Text>
				<Pressable
					onPress={manage}
					hitSlop={10}
					accessibilityRole="button"
					accessibilityLabel="Manage this spotlight"
					style={[styles.barSide, styles.barRight]}
				>
					<Text style={styles.more}>•••</Text>
				</Pressable>
			</View>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 28 },
				]}
			>
				{film.film ? (
					<SpotlightPlayer
						url={film.film.url}
						poster={film.film.poster}
						height={heroHeight}
					/>
				) : (
					<View style={[styles.panel, { height: heroHeight }]}>
						<Text style={styles.panelTitle}>
							{state === "checking"
								? SPOTLIGHT.making
								: state === "not_published"
									? "Needs changes"
									: (film.missing ?? "Ready to make")}
						</Text>
						{/* One line under it only when it says something the title
						    does not (owner 2026-11-29: 「很多废话」). */}
						{state === "checking" || state === "not_published" ? (
							<Text style={styles.panelLine}>
								{state === "checking"
									? "We’ll let you know when it’s live."
									: film.line.detail}
							</Text>
						) : null}
					</View>
				)}

				<View style={styles.titleRow}>
					<Text
						style={[styles.title, long && styles.titleLong]}
						numberOfLines={3}
					>
						{film.community.name}
					</Text>
					<StateBadge state={state} />
				</View>
				{failed ? (
					<Text style={styles.error}>
						{failed} {failed === "1" ? "file" : "files"} didn’t arrive. Add{" "}
						{failed === "1" ? "it" : "them"} again.
					</Text>
				) : null}

				<View style={styles.buttons}>
					{state === "live" ? (
						<Pressable
							style={[styles.btn, styles.btnMain]}
							onPress={share}
							accessibilityRole="button"
						>
							<Text style={styles.btnMainTxt}>Share</Text>
						</Pressable>
					) : null}
					{state === "needs_material" ? (
						<Pressable
							style={[
								styles.btn,
								styles.btnMain,
								(film.missing !== null || busy === "make") && styles.btnOff,
							]}
							disabled={film.missing !== null || busy === "make"}
							onPress={make}
							accessibilityRole="button"
						>
							{busy === "make" ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={styles.btnMainTxt}>{SPOTLIGHT.ask}</Text>
							)}
						</Pressable>
					) : null}
				</View>

				{agent ? (
					<>
						<Text style={styles.head}>{SPOTLIGHT.options}</Text>
						<View style={styles.card}>
							<Pressable
								style={[styles.opt, styles.optFirst]}
								onPress={changePhoto}
								accessibilityRole="button"
							>
								{agent.photoUrl ? (
									<Image
										source={{ uri: agent.photoUrl }}
										style={styles.avatar}
									/>
								) : (
									<View style={[styles.avatar, styles.avatarEmpty]}>
										<Text style={styles.avatarTxt}>{initials(agent.name)}</Text>
									</View>
								)}
								<View style={styles.optText}>
									<Text style={styles.optLabel}>Your photo</Text>
									<Text style={styles.optSub}>
										On your card and the video’s last frame
									</Text>
								</View>
								{busy === "photo" ? (
									<ActivityIndicator color={colors.ink} />
								) : (
									<Text style={styles.chevron}>›</Text>
								)}
							</Pressable>
							<View style={styles.opt}>
								<View style={styles.optText}>
									<Text style={styles.optLabel}>Show your card</Text>
									<Text style={styles.optSub} numberOfLines={1}>
										{[agent.name, agent.brokerage].filter(Boolean).join(" · ")}
									</Text>
								</View>
								<Switch
									value={film.options.showName}
									onValueChange={(v) => void setOption({ showName: v })}
									trackColor={{ true: colors.pos }}
								/>
							</View>
							<View style={styles.opt}>
								<View style={styles.optText}>
									<Text style={styles.optLabel}>Narration</Text>
									<Text style={styles.optSub}>
										{agent.hasVoice
											? "In your voice, or Percho’s"
											: "Percho’s voice, or yours"}
									</Text>
								</View>
								<View style={styles.seg}>
									{(["percho", "agent"] as const).map((v) => (
										<Pressable
											key={v}
											onPress={() => void setOption({ narration: v })}
											style={[
												styles.segItem,
												film.options.narration === v && styles.segOn,
											]}
											accessibilityRole="button"
											accessibilityState={{
												selected: film.options.narration === v,
											}}
										>
											<Text
												style={[
													styles.segTxt,
													film.options.narration === v && styles.segTxtOn,
												]}
											>
												{v === "percho" ? "Percho" : "My voice"}
											</Text>
										</Pressable>
									))}
								</View>
							</View>
						</View>
					</>
				) : null}

				<Text style={styles.head}>
					YOUR PHOTOS & VIDEOS · {film.media.length}
				</Text>
				<View style={styles.grid}>
					{film.media.map((m) => (
						<Pressable
							key={m.id}
							onPress={() => setViewing(m)}
							accessibilityRole="imagebutton"
							style={[styles.cell, { width: cellSide, height: cellSide }]}
						>
							{m.url ? (
								<Image
									source={{ uri: m.url }}
									style={[
										StyleSheet.absoluteFill,
										m.status === "not_used" && styles.dim,
									]}
									onError={(e) => {
										if (__DEV__) {
											console.warn(
												`[spotlight] photo ${m.id.slice(0, 8)} failed: ${e.nativeEvent.error}`,
											);
										}
									}}
								/>
							) : null}
							{m.kind === "video" ? (
								<Text style={styles.vid}>
									▶ {m.durationS ? `${Math.round(m.durationS)}s` : ""}
								</Text>
							) : null}
						</Pressable>
					))}
					{/* + — more material, added right here (phase446). */}
					<Pressable
						onPress={() => void addMore()}
						disabled={adding !== null}
						accessibilityRole="button"
						accessibilityLabel="Add photos or videos"
						style={[
							styles.cell,
							styles.addCell,
							{ width: cellSide, height: cellSide },
						]}
					>
						{adding ? (
							<Text style={styles.addCount}>
								{adding.done}/{adding.total}
							</Text>
						) : (
							<Text style={styles.addPlus}>＋</Text>
						)}
					</Pressable>
				</View>
				{/* A new version, once there is a cut to renew (phase446): the
				    button only when there is something new to put in it. */}
				{film.film && film.remake ? (
					film.remake.state === "available" ? (
						<Pressable
							style={[styles.btn, styles.btnMain, styles.remake]}
							onPress={() => void remake()}
							disabled={busy === "remake"}
							accessibilityRole="button"
						>
							{busy === "remake" ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<>
									<Text style={styles.btnMainTxt}>{SPOTLIGHT.remake}</Text>
									<Text style={styles.remakeSub}>
										{film.remake.newItems} new{" "}
										{film.remake.newItems === 1 ? "photo" : "photos"}
									</Text>
								</>
							)}
						</Pressable>
					) : (
						<View style={[styles.btn, styles.btnGhost, styles.remake]}>
							<Text style={styles.remakeDone}>
								{film.remake.state === "requested"
									? SPOTLIGHT.remaking
									: SPOTLIGHT.allIn}
							</Text>
						</View>
					)
				) : null}
			</ScrollView>
			<MediaViewer item={viewing} onClose={() => setViewing(null)} />
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: {
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
	},
	bar: {
		height: 44,
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 20,
	},
	barSide: { minWidth: 64 },
	barRight: { alignItems: "flex-end" },
	more: { ...textStyles.headline, color: colors.accent, letterSpacing: 1 },
	barTitle: {
		...textStyles.headline,
		color: colors.ink,
		flex: 1,
		textAlign: "center",
	},
	back: { ...textStyles.headline, color: colors.accent },
	body: { paddingHorizontal: 20 },
	panel: {
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 28,
		gap: 6,
	},
	panelTitle: {
		...textStyles.headline,
		fontSize: 17,
		color: colors.ink,
		textAlign: "center",
	},
	panelLine: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
	},
	titleRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		marginTop: 14,
	},
	title: { ...textStyles.title2, fontSize: 22, color: colors.ink, flex: 1 },
	titleLong: { fontSize: 17, lineHeight: 21 },
	buttons: { flexDirection: "row", gap: 10, marginTop: 14 },
	btn: {
		flex: 1,
		minHeight: 46,
		borderRadius: radii.btn,
		alignItems: "center",
		justifyContent: "center",
	},
	btnMain: { backgroundColor: colors.cta },
	btnMainTxt: { ...textStyles.headline, color: colors.onCard },
	btnGhost: { backgroundColor: colors.surface2 },
	btnGhostTxt: { ...textStyles.headline, color: colors.ink },
	btnOff: { opacity: 0.4 },
	head: {
		...textStyles.caption,
		color: colors.ink2,
		marginTop: 24,
		marginBottom: 8,
	},
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
	},
	opt: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	optFirst: { borderTopWidth: 0 },
	optText: { flex: 1, minWidth: 0 },
	optLabel: { ...textStyles.body, color: colors.ink },
	optSub: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	avatar: { width: 36, height: 36, borderRadius: 18 },
	avatarEmpty: {
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	avatarTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	chevron: { fontSize: 22, lineHeight: 24, color: colors.ink3 },
	seg: {
		flexDirection: "row",
		backgroundColor: colors.surface2,
		borderRadius: 9,
		padding: 2,
	},
	segItem: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7 },
	segOn: { backgroundColor: colors.surface },
	segTxt: {
		...textStyles.footnote,
		fontSize: 12,
		fontWeight: "600",
		color: colors.ink2,
	},
	segTxtOn: { color: colors.ink },
	grid: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
	addCell: {
		alignItems: "center",
		justifyContent: "center",
		borderStyle: "dashed",
		borderWidth: 1.5,
		borderColor: colors.ink3,
		backgroundColor: "transparent",
	},
	addPlus: { fontSize: 28, lineHeight: 32, color: colors.ink2 },
	addCount: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	remake: { flex: 0, marginTop: 16, paddingVertical: 10 },
	remakeSub: { ...textStyles.footnote, color: colors.onCard, opacity: 0.75 },
	remakeDone: { ...textStyles.body, color: colors.ink2 },
	cell: {
		borderRadius: 8,
		overflow: "hidden",
		backgroundColor: colors.surface2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	dim: { opacity: 0.35 },
	vid: {
		position: "absolute",
		right: 4,
		bottom: 3,
		...textStyles.footnote,
		fontSize: 10,
		fontWeight: "600",
		color: colors.onCard,
	},
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 10 },
});
