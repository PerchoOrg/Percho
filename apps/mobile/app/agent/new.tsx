/**
 * `/agent/new` — a new Spotlight, or `/agent/new?film=<id>` — more material
 * for one (phase426).
 *
 * Material first, place second (owner 2026-11-28: 「如何快速定义并且上传一个
 * 社区 而不是找现有的社区」):
 *   1. Pick — the phone's own library, photos and videos together, behind the
 *      rights box.
 *   2. Where is this? — read from where the picked items were taken; one tap
 *      confirms. Otherwise type a name and pick a suggestion, or add the place
 *      as new with a pin. Skipped when adding to an existing Spotlight.
 *   3. Send — straight from the phone to storage, one file at a time; then the
 *      Spotlight's own page.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Linking,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	type FoundPlace,
	type NewMedia,
	type Place,
	addMedia,
	createFilm,
	markUploaded,
	placeFromPoints,
	problem,
	searchPlaces,
} from "../../lib/agent/api";
import { type Picked, pickMaterial, uploadAll } from "../../lib/agent/device";
import { pointsOf } from "../../lib/agent/material";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Matches the server's MAX_ITEMS (`apps/web/lib/agent-films/rules.ts`). */
const MAX_ITEMS = 40;
/** North Fulton / Gwinnett, where every film so far is — the map's start without a photo to centre on. */
const METRO = { lat: 34.02, lng: -84.17 };

type Step = "pick" | "where" | "sending";
type Material = { uri: string; item: NewMedia }[];

export default function NewSpotlight() {
	const insets = useSafeAreaInsets();
	const { film: existingFilm } = useLocalSearchParams<{ film?: string }>();
	const reload = useAgentStore((s) => s.load);

	const [step, setStep] = useState<Step>("pick");
	const [rights, setRights] = useState(false);
	const [material, setMaterial] = useState<Material>([]);
	const [note, setNote] = useState<string | null>(null);
	// Dev builds only: what the library and the file said about each item (phase433).
	const [debug, setDebug] = useState<string[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [sent, setSent] = useState(0);

	const pick = async () => {
		setError(null);
		setNote(null);
		const r: Picked = await pickMaterial(MAX_ITEMS);
		if (r.kind === "unavailable") {
			setError(
				"This version of Percho can’t open your photos yet. Update the app from TestFlight or the App Store.",
			);
			return;
		}
		if (r.kind === "no_permission") {
			setError(
				"Percho needs access to your photos to read where they were taken.",
			);
			return;
		}
		if (r.kind === "cancelled") return;
		if (r.refused.length > 0) {
			setNote(
				`${r.refused.length} not added: ${[...new Set(r.refused)].join("; ")}.`,
			);
		}
		if (r.items.length === 0) return;
		setMaterial(r.items);
		setDebug(r.debug);
		if (existingFilm) await send(existingFilm, r.items);
		else setStep("where");
	};

	const send = async (filmId: string, items: Material) => {
		setStep("sending");
		setSent(0);
		setError(null);
		const added = await addMedia(
			filmId,
			items.map((m) => m.item),
		);
		if (!added.ok) {
			setStep("pick");
			setError(problem(added));
			return;
		}
		const arrived = await uploadAll(
			added.data.uploads,
			items.map((m) => m.uri),
			setSent,
		);
		if (arrived.length > 0) await markUploaded(filmId, arrived);
		void reload();
		router.replace({
			pathname: "/agent/[id]",
			params: {
				id: filmId,
				...(arrived.length < items.length
					? { failed: String(items.length - arrived.length) }
					: {}),
			},
		});
	};

	const startFilm = async (
		body:
			| { communityId: string }
			| { newPlace: { name: string; lat: number; lng: number } },
	) => {
		setBusy(true);
		const r = await createFilm(body);
		setBusy(false);
		if (!r.ok) {
			setError(problem(r));
			return;
		}
		await send(r.data.filmId, material);
	};

	return (
		<View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
			<View style={styles.bar}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.barBtn}>
						{step === "where" ? "‹ Back" : "Cancel"}
					</Text>
				</Pressable>
				<Text style={styles.barTitle}>
					{existingFilm ? "Add material" : SPOTLIGHT.create}
				</Text>
				<View style={styles.barSpacer} />
			</View>

			{step === "pick" && (
				<ScrollView
					contentContainerStyle={[
						styles.body,
						{ paddingBottom: insets.bottom + 24 },
					]}
				>
					<Text style={styles.title}>Add your photos and videos</Text>
					<Text style={styles.sub}>
						The pool, the clubhouse, the entrance, the streets — what you would
						show a buyer on a drive through. Five or more; at least one from
						inside the neighborhood.
					</Text>
					<Pressable
						style={styles.check}
						onPress={() => setRights(!rights)}
						accessibilityRole="checkbox"
						accessibilityState={{ checked: rights }}
					>
						<View style={[styles.box, rights && styles.boxOn]}>
							{rights ? <Text style={styles.tick}>✓</Text> : null}
						</View>
						<Text style={styles.checkTxt}>
							I took these or have the right to use them. They are not MLS
							listing photos.
						</Text>
					</Pressable>
					<Pressable
						style={[styles.cta, !rights && styles.ctaDisabled]}
						disabled={!rights}
						onPress={pick}
						accessibilityRole="button"
					>
						<Text style={styles.ctaTxt}>Choose from your photos</Text>
					</Pressable>
					{note ? <Text style={styles.note}>{note}</Text> : null}
					{error ? <Text style={styles.error}>{error}</Text> : null}
					{error?.startsWith("Percho needs access") ? (
						<Pressable
							onPress={() => void Linking.openSettings()}
							accessibilityRole="link"
						>
							<Text style={styles.link}>Open Settings</Text>
						</Pressable>
					) : null}
				</ScrollView>
			)}

			{step === "where" && (
				<Where
					material={material}
					busy={busy}
					error={error}
					note={note}
					debug={debug}
					bottom={insets.bottom}
					onChoose={(communityId) => void startFilm({ communityId })}
					onAdd={(newPlace) => void startFilm({ newPlace })}
				/>
			)}

			{step === "sending" && (
				<View style={styles.sending}>
					<ActivityIndicator color={colors.ink} />
					<Text style={styles.sendingTxt}>
						Sending {Math.min(sent + 1, material.length)} of {material.length}
					</Text>
					<Text style={styles.sendingSub}>
						Keep Percho open until this finishes.
					</Text>
				</View>
			)}
		</View>
	);
}

/** Step 2: the place, read from the photos first. */
function Where(props: {
	material: Material;
	busy: boolean;
	error: string | null;
	note: string | null;
	debug: string[];
	bottom: number;
	onChoose: (communityId: string) => void;
	onAdd: (p: { name: string; lat: number; lng: number }) => void;
}) {
	const points = useMemo(
		() => pointsOf(props.material.map((m) => m.item)),
		[props.material],
	);
	const centre = useMemo(() => {
		if (points.length === 0) return METRO;
		const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
		const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
		return { lat, lng };
	}, [points]);

	const [found, setFound] = useState<FoundPlace | null | undefined>(undefined);
	const [searching, setSearching] = useState(false);
	const [q, setQ] = useState("");
	const [hits, setHits] = useState<Place[]>([]);
	const [pin, setPin] = useState(centre);
	const [serverLine, setServerLine] = useState<string>("");

	useEffect(() => {
		if (points.length === 0) {
			setFound(null);
			setSearching(true);
			return;
		}
		void placeFromPoints(points).then((r) => {
			const place = r.ok ? r.data.place : null;
			const line = `places → ${r.ok ? `200 ${place ? `${place.name} ${place.count}/${place.located}` : "no place"}` : `${r.status} ${r.error}`} (sent ${points.length} points)`;
			setServerLine(line);
			if (__DEV__) console.warn(`[spotlight] ${line}`);
			setFound(place);
			if (!place) setSearching(true);
		});
	}, [points]);

	useEffect(() => {
		const typed = q.trim();
		if (typed.length < 2) {
			setHits([]);
			return;
		}
		const t = setTimeout(() => {
			void searchPlaces(typed).then((r) => setHits(r.ok ? r.data.places : []));
		}, 250);
		return () => clearTimeout(t);
	}, [q]);

	if (found === undefined) {
		return (
			<View style={styles.sending}>
				<ActivityIndicator color={colors.ink} />
				<Text style={styles.sendingSub}>
					Reading where your photos were taken…
				</Text>
			</View>
		);
	}

	return (
		<ScrollView
			contentContainerStyle={[
				styles.body,
				{ paddingBottom: props.bottom + 24 },
			]}
			keyboardShouldPersistTaps="handled"
		>
			<Text style={styles.title}>Where is this?</Text>
			{props.note ? <Text style={styles.note}>{props.note}</Text> : null}
			{__DEV__ ? (
				<View style={styles.debug}>
					<Text style={styles.debugHead}>
						DEBUG · {points.length} of {props.material.length} located
					</Text>
					{[...props.debug, serverLine].filter(Boolean).map((l) => (
						<Text key={l} style={styles.debugLine} selectable>
							{l}
						</Text>
					))}
				</View>
			) : null}

			{found && !searching ? (
				<View style={styles.found}>
					<Text style={styles.foundSmall}>
						{found.count} of your {props.material.length} were taken here
					</Text>
					<Text style={styles.foundName}>{found.name}</Text>
					<Text style={styles.foundSmall}>
						{[found.city, found.state].filter(Boolean).join(", ")}
						{found.hasFilm
							? " · it has a Percho film — yours will be your own version"
							: " · no film yet — yours will be the one buyers see"}
					</Text>
					<View style={styles.two}>
						<Pressable
							style={[styles.cta, styles.half]}
							onPress={() => props.onChoose(found.id)}
							disabled={props.busy}
							accessibilityRole="button"
						>
							<Text style={styles.ctaTxt}>Yes</Text>
						</Pressable>
						<Pressable
							style={[styles.ghost, styles.half]}
							onPress={() => setSearching(true)}
							accessibilityRole="button"
						>
							<Text style={styles.ghostTxt}>Somewhere else</Text>
						</Pressable>
					</View>
				</View>
			) : (
				<>
					<Text style={styles.sub}>
						{points.length === 0
							? "Your photos don’t say where they were taken. Type the neighborhood’s name."
							: "Type the neighborhood’s name."}
					</Text>
					<TextInput
						style={styles.input}
						value={q}
						onChangeText={setQ}
						placeholder="Neighborhood name"
						placeholderTextColor={colors.ink3}
						autoCorrect={false}
						autoFocus
					/>
					{hits.map((h) => (
						<Pressable
							key={h.id}
							style={styles.hit}
							onPress={() => props.onChoose(h.id)}
							disabled={props.busy}
							accessibilityRole="button"
						>
							<Text style={styles.hitName}>{h.name}</Text>
							<Text style={styles.hitWhere}>
								{[h.city, h.state].filter(Boolean).join(", ")}
							</Text>
						</Pressable>
					))}
					{q.trim().length >= 2 ? (
						<>
							<Text style={styles.mapHint}>
								Not listed? Drag the pin to its entrance and add it.
							</Text>
							<MapView
								style={styles.map}
								initialRegion={{
									latitude: centre.lat,
									longitude: centre.lng,
									latitudeDelta: points.length ? 0.02 : 0.4,
									longitudeDelta: points.length ? 0.02 : 0.4,
								}}
							>
								<Marker
									draggable
									coordinate={{ latitude: pin.lat, longitude: pin.lng }}
									onDragEnd={(e) =>
										setPin({
											lat: e.nativeEvent.coordinate.latitude,
											lng: e.nativeEvent.coordinate.longitude,
										})
									}
								/>
							</MapView>
							<Pressable
								style={[styles.cta, props.busy && styles.ctaDisabled]}
								disabled={props.busy}
								onPress={() =>
									props.onAdd({ name: q.trim(), lat: pin.lat, lng: pin.lng })
								}
								accessibilityRole="button"
							>
								<Text style={styles.ctaTxt}>Add “{q.trim()}” as new</Text>
							</Pressable>
						</>
					) : null}
				</>
			)}
			{props.busy ? (
				<ActivityIndicator style={{ marginTop: 16 }} color={colors.ink} />
			) : null}
			{props.error ? <Text style={styles.error}>{props.error}</Text> : null}
			{props.material.length > 0 ? (
				<ScrollView
					horizontal
					style={styles.strip}
					showsHorizontalScrollIndicator={false}
				>
					{props.material.map((m) => (
						<Image key={m.uri} source={{ uri: m.uri }} style={styles.thumb} />
					))}
				</ScrollView>
			) : null}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	bar: {
		height: 44,
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 20,
	},
	barBtn: { ...textStyles.headline, color: colors.accent, minWidth: 64 },
	barTitle: {
		...textStyles.headline,
		color: colors.ink,
		flex: 1,
		textAlign: "center",
	},
	barSpacer: { minWidth: 64 },
	body: { paddingHorizontal: 24, paddingTop: 8 },
	title: { ...textStyles.title1, color: colors.ink, marginTop: 6 },
	sub: {
		...textStyles.body,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 18,
	},
	check: {
		flexDirection: "row",
		gap: 10,
		alignItems: "flex-start",
		marginBottom: 18,
	},
	box: {
		width: 22,
		height: 22,
		borderRadius: 6,
		borderWidth: 1.5,
		borderColor: colors.ink3,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 1,
	},
	boxOn: { backgroundColor: colors.ink, borderColor: colors.ink },
	tick: { color: colors.onCard, fontSize: 13, fontWeight: "700" },
	checkTxt: { ...textStyles.footnote, color: colors.ink, flex: 1 },
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 16,
		marginTop: 6,
	},
	ctaDisabled: { opacity: 0.45 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	ghost: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 6,
	},
	ghostTxt: { ...textStyles.headline, color: colors.ink },
	two: { flexDirection: "row", gap: 10, marginTop: 12 },
	half: { flex: 1 },
	note: { ...textStyles.footnote, color: colors.ink2, marginTop: 12 },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 14 },
	link: { ...textStyles.headline, color: colors.accent, marginTop: 8 },
	found: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		padding: 16,
		marginTop: 16,
	},
	foundSmall: { ...textStyles.footnote, color: colors.ink2 },
	foundName: { ...textStyles.title2, color: colors.ink, marginVertical: 4 },
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 13,
	},
	hit: {
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	hitName: { ...textStyles.headline, color: colors.ink },
	hitWhere: { ...textStyles.footnote, color: colors.ink2 },
	debug: {
		backgroundColor: colors.surface2,
		borderRadius: radii.tile,
		padding: 10,
		marginTop: 12,
	},
	debugHead: { ...textStyles.caption, color: colors.ink2, marginBottom: 4 },
	debugLine: {
		fontFamily: "Menlo",
		fontSize: 10,
		lineHeight: 14,
		color: colors.ink,
		marginBottom: 3,
	},
	mapHint: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: 16,
		marginBottom: 8,
	},
	map: {
		height: 190,
		borderRadius: radii.tile,
		overflow: "hidden",
		marginBottom: 6,
	},
	strip: { marginTop: 22 },
	thumb: {
		width: 64,
		height: 86,
		borderRadius: 8,
		marginRight: 6,
		backgroundColor: colors.surface2,
	},
	sending: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		gap: 10,
	},
	sendingTxt: { ...textStyles.headline, color: colors.ink },
	sendingSub: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
	},
});
