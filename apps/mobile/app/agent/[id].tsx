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
import { useCallback, useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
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
import { RedlineIcon } from "../../components/cards/redline/RedlineChrome";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import {
	type FilmDetail,
	type FilmOptions,
	MAX_ITEMS,
	addMedia,
	deleteFilm,
	getFilm,
	problem,
	publishFilm,
	remakeFilm,
	setFilmActive,
	setFilmOptions,
	shareUrl,
	submitFilm,
} from "../../lib/agent/api";
import { pickMaterial, takeMaterial } from "../../lib/agent/device";
import { SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { openShareSheet } from "../../lib/share/share-sheet";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { uploadsReady, useUploadsStore } from "../../state/uploads";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Past this many characters a name drops from 22 pt to 17 and may take two lines. */
const LONG_NAME = 22;

export default function SpotlightScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const { width } = useWindowDimensions();
	const { id } = useLocalSearchParams<{ id: string }>();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const me = useAgentStore((s) => s.agent);
	const reload = useAgentStore((s) => s.reload);
	const [film, setFilm] = useState<FilmDetail | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState<
		null | "make" | "option" | "remake" | "active" | "publish"
	>(null);
	// Photos and videos on their way up — from New Spotlight or the grid's
	// + tile. The app holds the batch (phase651), so it goes on while the
	// agent is on another screen.
	const job = useUploadsStore((s) => s.jobs[id]);
	const startUpload = useUploadsStore((s) => s.start);
	const clearUpload = useUploadsStore((s) => s.clear);
	const uploading = job?.running === true;
	const resumeUpload = useUploadsStore((s) => s.resume);
	// The last batch's files that did not arrive (tried again when the page is
	// next opened) and those no longer on the phone.
	const [lost, setLost] = useState({ failed: 0, gone: 0 });
	// A video just shot is being re-encoded before it is added (phase653).
	const [preparing, setPreparing] = useState(false);
	const [viewing, setViewing] = useState<number | null>(null);
	// The + tile, open: it is two tiles, the camera and the library (phase454).
	const [addOpen, setAddOpen] = useState(false);

	const load = useCallback(() => {
		void getFilm(id).then((r) => {
			if (r.ok) setFilm(r.data.film);
			else setError(problem(r));
		});
	}, [id]);
	useFocusEffect(load);
	// Whatever an earlier visit or launch left unsent goes up now (phase653).
	useFocusEffect(
		useCallback(() => {
			void uploadsReady().then(() => resumeUpload(id));
		}, [id, resumeUpload]),
	);
	// A batch that has stopped: show what arrived, say what did not.
	useEffect(() => {
		if (!job || job.running) return;
		setLost({ failed: job.failed, gone: job.gone });
		clearUpload(id);
		load();
		if (userId) void reload(userId);
	}, [job, id, clearUpload, load, reload, userId]);
	// While a cut in a voice is being made, look again every 10 s so the switch
	// shows it the moment it is ready (phase472).
	const making =
		film?.voices?.agent === "making" || film?.voices?.percho === "making";
	useEffect(() => {
		if (!making) return;
		const t = setInterval(load, 10_000);
		return () => clearInterval(t);
	}, [making, load]);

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

	// The super admin's button on a Spotlight Percho has made (phase555) —
	// "Activate" (owner 2026-12-02); until it is pressed buyers do not see it.
	const publish = async () => {
		setBusy("publish");
		const r = await publishFilm(id);
		setBusy(null);
		if (!r.ok) {
			Alert.alert("Not activated", problem(r));
			return;
		}
		load();
		if (userId) void reload(userId);
	};

	/**
	 * The grid's + tile (phase446): the library opens over this page and the
	 * picked photos go up here, the tile counting them — no screen of its own.
	 */
	const addMore = async (from: "camera" | "library") => {
		setAddOpen(false);
		const r =
			from === "camera"
				? await takeMaterial(() => setPreparing(true))
				: await pickMaterial(MAX_ITEMS);
		setPreparing(false);
		if (r.kind === "unavailable") {
			Alert.alert(
				"Update Percho",
				"This version can’t do that yet. Update the app from TestFlight or the App Store.",
			);
			return;
		}
		if (r.kind === "cancelled" || r.items.length === 0) return;
		const added = await addMedia(
			id,
			r.items.map((m) => m.item),
		);
		if (!added.ok) {
			Alert.alert("Couldn’t add them", problem(added));
			return;
		}
		setLost({ failed: 0, gone: 0 });
		void startUpload(id, added.data.uploads, r.items);
	};

	const remake = async () => {
		setBusy("remake");
		const r = await remakeFilm(id);
		setBusy(null);
		if (r.ok) setFilm(r.data.film);
		else load();
	};

	/**
	 * On and off, and delete (phase451; owner 2026-11-29: 「状态管理 可以
	 * activate deactivate delete」). The first version hid them behind a •••
	 * and the system's action sheet — 「不是很明显 并且button不像是app自己的」 —
	 * so they are the page's own buttons now (phase452): Deactivate beside
	 * Share, Activate in Share's place while off, Delete at the foot.
	 */
	const switchTo = async (active: boolean) => {
		setBusy("active");
		const r = await setFilmActive(id, active);
		setBusy(null);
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

	/**
	 * The agent's own Spotlight opens the same panel as every other share
	 * button — "Send link" or the video file, the one Rednote and Instagram
	 * take (owner 2026-12-09: 「点击share应该和别的地方一样有两个选项」); the
	 * server's file for this community is their live Spotlight. The super
	 * admin on another agent's Spotlight still sends that agent's link.
	 */
	const share = () => {
		const who = film?.owner ?? me;
		if (!film?.community.slug || !who) return;
		if (who.id === me?.id) {
			const { city, state } = film.community;
			openShareSheet({
				kind: "community",
				slug: film.community.slug,
				name: film.community.name,
				...(film.film ? { image: film.film.poster } : {}),
				where: city ? `${city}, ${state}` : state,
			});
			return;
		}
		void Share.share({
			url: shareUrl(film.community.slug, who.slug),
			message: `${film.community.name} — a Neighborhood Spotlight by ${who.name}`,
		});
	};

	const setOption = async (patch: Partial<FilmOptions>) => {
		if (!film) return;
		const who = film.owner ?? me;
		if (patch.narration === "agent" && !who?.hasVoice) {
			// No voice yet: the agent records it once, from their own phone.
			if (who?.id === me?.id) router.push("/agent/voice");
			else
				Alert.alert(
					"No voice yet",
					`${who?.name ?? "This agent"} hasn’t recorded one.`,
				);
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
			<View style={styles.screen}>
				<PageBar onBack={() => router.back()} />
				<View style={[styles.wait, styles.center]}>
					{error ? (
						<Text style={styles.error}>{error}</Text>
					) : (
						<ActivityIndicator color={colors.ink} />
					)}
				</View>
			</View>
		);
	}

	// The Spotlight's agent: the caller, or — for the super admin — whoever made it.
	const owner = film.owner ?? me;
	const state = film.line.state;
	const long = film.community.name.length > LONG_NAME;
	// The whole frame, as the feed card shows it (owner 2026-11-29: 「显示的video
	// 应该和卡片一样大 或者等比列不然看不到全部」): films are 1080×1576.
	const heroHeight = Math.round(((width - 40) * 1576) / 1080);
	// Explicit on both sides: `aspectRatio` gave the cells no height at all in
	// this wrapping row on device (owner's screenshot, phase444).
	const cellSide = Math.floor((width - 40 - 15) / 4);

	return (
		<View style={styles.screen}>
			{/* Opened from the Agent tab: the disc alone, no "‹ You" (phase915). */}
			<PageBar
				onBack={() => router.back()}
				title={SPOTLIGHT.page}
				collapsed={collapsed}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 28 },
				]}
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{SPOTLIGHT.page}
				</PageTitle>
				{film.film ? (
					<SpotlightPlayer
						url={film.film.url}
						poster={film.film.poster}
						height={heroHeight}
					/>
				) : (
					<View style={[styles.panel, { height: heroHeight }]}>
						<Text style={styles.panelTitle}>
							{uploading
								? "Uploading"
								: state === "checking"
									? SPOTLIGHT.making
									: state === "not_published"
										? "Needs changes"
										: (film.missing ?? "Ready to make")}
						</Text>
						{/* One line under it only when it says something the title
						    does not (owner 2026-11-29: 「很多废话」). */}
						{uploading ? null : state === "checking" ||
							state === "not_published" ? (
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
				{job && uploading ? (
					<View style={styles.upload}>
						<View style={styles.uploadTrack}>
							<View style={[styles.uploadFill, { width: `${job.percent}%` }]} />
						</View>
						<Text style={styles.uploadTxt}>
							Uploading {job.percent}% · {job.done} of {job.total} done
						</Text>
					</View>
				) : lost.gone > 0 ? (
					<Text style={styles.error}>
						{lost.gone} {lost.gone === 1 ? "file is" : "files are"} no longer on
						this phone. Add {lost.gone === 1 ? "it" : "them"} again.
					</Text>
				) : lost.failed > 0 ? (
					<Text style={styles.error}>
						{lost.failed} {lost.failed === 1 ? "file" : "files"} didn’t arrive.
						Percho tries again when you open this page.
					</Text>
				) : null}

				<View style={styles.buttons}>
					{state === "live" ? (
						<>
							<PageButton look="main" label="Share" onPress={share} />
							<PageButton
								look="caution"
								label="Deactivate"
								onPress={() => void switchTo(false)}
								busy={busy === "active"}
							/>
						</>
					) : null}
					{state === "off" ? (
						<PageButton
							look="go"
							label="Activate"
							onPress={() => void switchTo(true)}
							busy={busy === "active"}
						/>
					) : null}
					{film.canPublish ? (
						<PageButton
							look="go"
							label="Activate"
							onPress={() => void publish()}
							busy={busy === "publish"}
						/>
					) : null}
					{state === "needs_material" ? (
						<PageButton
							look="main"
							label={SPOTLIGHT.ask}
							onPress={make}
							busy={busy === "make"}
							disabled={film.missing !== null || uploading}
						/>
					) : null}
				</View>

				{owner ? (
					<>
						<Text style={styles.head}>{SPOTLIGHT.options}</Text>
						<View style={styles.card}>
							{/* Two features, nothing else (owner 2026-11-29: 「照片是系统设置
							    card 和 voice是feature」): the photo is the agent's, edited
							    with their card from the You tab. */}
							<View style={[styles.opt, styles.optFirst]}>
								<View style={styles.optText}>
									<Text style={styles.optLabel}>Your card</Text>
									<Text style={styles.optSub} numberOfLines={1}>
										{[owner.name, owner.brokerage].filter(Boolean).join(" · ")}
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
									<Text style={styles.optLabel}>Voice</Text>
									{/* Both versions are kept and switch at once (phase471); the
									    line says only what cannot be seen from the switch. */}
									{!owner.hasVoice ? (
										<Text style={styles.optSub}>Yours: not recorded</Text>
									) : film.options.narration === "agent" &&
										film.voices?.agent === "making" ? (
										<Text style={styles.optSub}>Making yours…</Text>
									) : null}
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
												{v === "percho" ? "Percho" : "Mine"}
											</Text>
										</Pressable>
									))}
								</View>
							</View>
							{/* The agent's photo speaking the narration in the corner
							    (phase475, owner: 「用agent头像生成一段视频放在agent card的
							    地方 像是在实时解说」). Paid, off until chosen; the cuts
							    with and without are both kept. */}
							<View style={styles.opt}>
								<View style={styles.optText}>
									<Text style={styles.optLabel}>Live portrait</Text>
									{film.options.portraitAllowed === false ? (
										<Text style={styles.optSub}>Not available yet</Text>
									) : !owner.photoUrl ? (
										<Text style={styles.optSub}>
											Add a photo to your card first
										</Text>
									) : film.options.portrait && making ? (
										<Text style={styles.optSub}>Making it…</Text>
									) : null}
								</View>
								<Switch
									value={film.options.portrait ?? false}
									disabled={
										!owner.photoUrl || film.options.portraitAllowed === false
									}
									onValueChange={(v) => void setOption({ portrait: v })}
									trackColor={{ true: colors.pos }}
								/>
							</View>
						</View>
					</>
				) : null}

				<Text style={styles.head}>
					Your photos & videos · {film.media.length}
				</Text>
				<View style={styles.grid}>
					{film.media.map((m, i) => (
						<Pressable
							key={m.id}
							onPress={() => setViewing(i)}
							accessibilityRole="imagebutton"
							style={[styles.cell, { width: cellSide, height: cellSide }]}
						>
							{m.url ? (
								<Image
									resizeMethod="resize"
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
					{/* + — more material, added right here (phase446); opened, it
					    is the camera and the library side by side (phase454). */}
					{addOpen && !uploading ? (
						<>
							<Pressable
								onPress={() => void addMore("camera")}
								onPressIn={() => haptics.press()}
								accessibilityRole="button"
								accessibilityLabel="Take a photo or video"
								style={({ pressed }) => [
									styles.cell,
									styles.addCell,
									styles.addCam,
									{ width: cellSide, height: cellSide },
									pressed && styles.btnDown,
								]}
							>
								<RedlineIcon name="camera" size={24} color={colors.onCard} />
								<Text style={styles.addLabelOn}>Camera</Text>
							</Pressable>
							<Pressable
								onPress={() => void addMore("library")}
								onPressIn={() => haptics.press()}
								accessibilityRole="button"
								accessibilityLabel="Choose from your photos"
								style={({ pressed }) => [
									styles.cell,
									styles.addCell,
									{ width: cellSide, height: cellSide },
									pressed && styles.btnDown,
								]}
							>
								<Text style={styles.addLabel}>Photos</Text>
							</Pressable>
						</>
					) : (
						<Pressable
							onPress={() => setAddOpen(true)}
							onPressIn={() => haptics.press()}
							disabled={uploading || preparing}
							accessibilityRole="button"
							accessibilityLabel="Add photos or videos"
							style={({ pressed }) => [
								styles.cell,
								styles.addCell,
								{ width: cellSide, height: cellSide },
								pressed && styles.btnDown,
							]}
						>
							{preparing ? (
								<ActivityIndicator color={colors.ink} />
							) : job && uploading ? (
								<Text style={styles.addCount}>{job.percent}%</Text>
							) : (
								<Text style={styles.addPlus}>＋</Text>
							)}
						</Pressable>
					)}
				</View>
				{/* A new version, once there is a cut to renew (phase446): the
				    button only when there is something new to put in it. */}
				{film.film && film.remake ? (
					film.remake.state === "available" ? (
						<PageButton
							look="main"
							label={SPOTLIGHT.remake}
							sub={`${film.remake.newItems} new ${film.remake.newItems === 1 ? "photo" : "photos"}`}
							onPress={() => void remake()}
							busy={busy === "remake"}
							style={styles.remake}
						/>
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

				<PageButton
					look="danger"
					label="Delete spotlight"
					onPress={confirmDelete}
					style={styles.delete}
				/>
			</ScrollView>
			<MediaViewer
				items={film?.media ?? []}
				index={viewing}
				onClose={() => setViewing(null)}
			/>
		</View>
	);
}

/**
 * The page's own buttons (phase452–453). Each look says what it does
 * (owner 2026-11-29: 「deactivate 黄色？ act绿色 delete红色实体？」): ink for
 * the next step, amber to switch off, green to switch on, solid red to
 * delete. Going down they shrink a little and dim, with a light tap
 * (「点击button要有点效果」).
 */
const LOOKS = {
	main: { bg: colors.cta, ink: colors.onCard },
	caution: { bg: "#F2B33D", ink: colors.ink },
	go: { bg: colors.pos, ink: colors.onCard },
	danger: { bg: colors.neg, ink: colors.onCard },
} as const;

function PageButton(props: {
	look: keyof typeof LOOKS;
	label: string;
	sub?: string;
	onPress: () => void;
	busy?: boolean;
	disabled?: boolean;
	style?: object;
}) {
	const look = LOOKS[props.look];
	const off = props.disabled || props.busy;
	return (
		<Pressable
			onPressIn={() => haptics.press()}
			onPress={props.onPress}
			disabled={off}
			accessibilityRole="button"
			accessibilityState={{ disabled: !!off, busy: !!props.busy }}
			style={({ pressed }) => [
				styles.btn,
				{ backgroundColor: look.bg },
				props.disabled && styles.btnOff,
				pressed && styles.btnDown,
				props.style,
			]}
		>
			{props.busy ? (
				<ActivityIndicator color={look.ink} />
			) : (
				<>
					<Text style={[styles.btnTxt, { color: look.ink }]}>
						{props.label}
					</Text>
					{props.sub ? (
						<Text style={[styles.remakeSub, { color: look.ink }]}>
							{props.sub}
						</Text>
					) : null}
				</>
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	center: {
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
	},
	wait: { flex: 1 },
	delete: { flex: 0, marginTop: 28 },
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
		fontSize: 18,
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
	title: { ...textStyles.title2, fontSize: 26, color: colors.ink, flex: 1 },
	titleLong: { fontSize: 18, lineHeight: 22 },
	buttons: { flexDirection: "row", gap: 10, marginTop: 14 },
	btn: {
		flex: 1,
		minHeight: 46,
		borderRadius: radii.btn,
		alignItems: "center",
		justifyContent: "center",
	},
	btnGhost: { backgroundColor: colors.surface2 },
	btnOff: { opacity: 0.4 },
	btnDown: { opacity: 0.82, transform: [{ scale: 0.97 }] },
	btnTxt: { ...textStyles.headline },
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 24,
		marginBottom: 10,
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
		fontSize: 14,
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
	addPlus: { fontSize: 32, lineHeight: 37, color: colors.ink2 },
	addCam: { backgroundColor: colors.cta, borderColor: colors.cta, gap: 4 },
	addLabel: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	addLabelOn: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
	},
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
		fontSize: 12,
		fontWeight: "600",
		color: colors.onCard,
	},
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 10 },
	upload: { marginTop: 12 },
	uploadTrack: {
		height: 4,
		borderRadius: 2,
		backgroundColor: colors.border,
		overflow: "hidden",
	},
	uploadFill: { height: 4, backgroundColor: colors.ink },
	uploadTxt: { ...textStyles.footnote, color: colors.ink, marginTop: 6 },
});
