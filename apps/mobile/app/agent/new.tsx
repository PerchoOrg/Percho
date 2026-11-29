/**
 * `/agent/new` — a new Spotlight (phase426). More material for an existing
 * one is added on its own page, from the grid's + tile (phase446).
 *
 * Material first, place second (owner 2026-11-28: 「如何快速定义并且上传一个
 * 社区 而不是找现有的社区」):
 *   1. Pick — two ways in (phase454; owner 2026-11-29: 「new spotlight默认是
 *      选择已有的？要支持拍摄」): take photos and video with the camera, one
 *      after another, or choose from the library, photos and videos together.
 *      The library opened at once from phase434 to phase453 (a page with a
 *      rights box before it read as being asked twice); with two sources there
 *      is a choice to make. Its look is the owner's pick "B" off
 *      `/demos/spotlight-new-v1` (phase456; the tiles of phase454 were
 *      「也太丑」): a viewfinder with a shutter, the library a row beneath.
 *   2. Where is this? — read from where the picked items were taken; one tap
 *      confirms. Otherwise type a name and pick a suggestion, or add the place
 *      as new with a pin. Photos with no location, or no photo-library access
 *      at all (phase447), land here at the name.
 *   3. Send — straight from the phone to storage, one file at a time; then the
 *      Spotlight's own page.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	AREA_RADIUS_M,
	type AreaSize,
	type FoundPlace,
	MAX_ITEMS,
	type NewMedia,
	type Place,
	addMedia,
	createFilm,
	locatePlace,
	markUploaded,
	placeFromArea,
	placeFromPoints,
	problem,
} from "../../lib/agent/api";
import {
	type Picked,
	pickMaterial,
	recentPhotos,
	takeMaterial,
	uploadAll,
} from "../../lib/agent/device";
import { pointsOf } from "../../lib/agent/material";
import { haptics } from "../../lib/haptics";
import { CONSENT, SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** North Fulton / Gwinnett, where every film so far is — the map's start without a photo to centre on. */
const METRO = { lat: 34.02, lng: -84.17 };

type Step = "pick" | "where" | "sending";
type Material = { uri: string; item: NewMedia }[];
type NewPlace = { name: string; lat: number; lng: number; size: AreaSize };

export default function NewSpotlight() {
	const insets = useSafeAreaInsets();
	const reload = useAgentStore((s) => s.load);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);

	const [step, setStep] = useState<Step>("pick");
	const [material, setMaterial] = useState<Material>([]);
	const [note, setNote] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [sent, setSent] = useState(0);

	/** What a pick or a shot brought back, added to what is there. */
	const took = (r: Picked): Material | null => {
		setError(null);
		setNote(null);
		if (r.kind === "unavailable") {
			setError(
				"This version of Percho can’t do that yet. Update the app from TestFlight or the App Store.",
			);
			return null;
		}
		if (r.kind === "cancelled") return null;
		if (r.refused.length > 0) {
			setNote(
				`${r.refused.length} not added: ${[...new Set(r.refused)].join("; ")}.`,
			);
		}
		const all = [...material, ...r.items].slice(0, MAX_ITEMS);
		setMaterial(all);
		return all;
	};

	// The library is a batch: once chosen, on to where it is.
	const pick = async () => {
		const all = took(await pickMaterial(MAX_ITEMS - material.length));
		if (all && all.length > 0) setStep("where");
	};

	// The camera is one shot at a time: back here to take another or go on.
	const shoot = async () => {
		took(await takeMaterial());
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
		if (userId) void reload(userId);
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
			| { newPlace: NewPlace },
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
				<Text style={styles.barTitle}>{SPOTLIGHT.create}</Text>
				<View style={styles.barSpacer} />
			</View>

			{step === "pick" &&
				(material.length === 0 ? (
					<Start
						bottom={insets.bottom}
						note={note}
						error={error}
						onShoot={() => void shoot()}
						onPick={() => void pick()}
					/>
				) : (
					<Taken
						material={material}
						bottom={insets.bottom}
						note={note}
						error={error}
						onShoot={() => void shoot()}
						onPick={() => void pick()}
						onNext={() => setStep("where")}
					/>
				))}

			{step === "where" && (
				<Where
					material={material}
					busy={busy}
					error={error}
					note={note}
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

/**
 * The first screen (phase456, design "B"): most of it a viewfinder — the
 * agent's newest photo behind it when the library is already open to Percho,
 * else plain ink — with corner marks and a white shutter; under it one row
 * for the library, its icon the two newest photos.
 */
function Start(props: {
	bottom: number;
	note: string | null;
	error: string | null;
	onShoot: () => void;
	onPick: () => void;
}) {
	const [recent, setRecent] = useState<string[]>([]);
	useEffect(() => {
		void recentPhotos(2).then(setRecent);
	}, []);
	const [back, front] = recent;
	return (
		<View style={[styles.start, { paddingBottom: props.bottom + 14 }]}>
			<Pressable
				onPress={props.onShoot}
				onPressIn={() => haptics.press()}
				accessibilityRole="button"
				accessibilityLabel="Take photos or video"
				style={styles.finder}
			>
				{({ pressed }) => (
					<>
						{back ? (
							<Image source={{ uri: back }} style={StyleSheet.absoluteFill} />
						) : null}
						<View style={[StyleSheet.absoluteFill, styles.finderShade]} />
						<View style={[styles.corner, styles.cornerTL]} />
						<View style={[styles.corner, styles.cornerTR]} />
						<View style={[styles.corner, styles.cornerBL]} />
						<View style={[styles.corner, styles.cornerBR]} />
						<View style={styles.shootWrap}>
							<View style={styles.shutter}>
								<View style={[styles.shutterDisc, pressed && styles.shutterDown]} />
							</View>
							<Text style={styles.shootTxt}>Take photos or video</Text>
						</View>
					</>
				)}
			</Pressable>
			<Pressable
				onPress={props.onPick}
				onPressIn={() => haptics.press()}
				accessibilityRole="button"
				style={({ pressed }) => [styles.libRow, pressed && styles.down]}
			>
				<View style={styles.stack}>
					{back && front ? (
						<>
							<Image source={{ uri: back }} style={[styles.stackPic, styles.stackBack]} />
							<Image source={{ uri: front }} style={[styles.stackPic, styles.stackFront]} />
						</>
					) : (
						// No library access yet: the same two cards, blank.
						<>
							<View style={[styles.stackPic, styles.stackBack, styles.stackBlank]} />
							<View style={[styles.stackPic, styles.stackFront, styles.stackBlankFront]} />
						</>
					)}
				</View>
				<Text style={styles.libTxt}>Choose from your photos</Text>
				<Text style={styles.chev}>›</Text>
			</Pressable>
			{props.note ? <Text style={styles.note}>{props.note}</Text> : null}
			{props.error ? <Text style={styles.error}>{props.error}</Text> : null}
		</View>
	);
}

/** After a shot: what has been taken, another, the library, and on. */
function Taken(props: {
	material: Material;
	bottom: number;
	note: string | null;
	error: string | null;
	onShoot: () => void;
	onPick: () => void;
	onNext: () => void;
}) {
	return (
		<View style={[styles.start, { paddingBottom: props.bottom + 14 }]}>
			<Text style={styles.takenTitle}>{props.material.length} taken</Text>
			<ScrollView horizontal showsHorizontalScrollIndicator={false}>
				{props.material.map((m) => (
					<Image key={m.uri} source={{ uri: m.uri }} style={styles.thumb} />
				))}
				<Pressable
					onPress={props.onShoot}
					onPressIn={() => haptics.press()}
					accessibilityRole="button"
					accessibilityLabel="Take another"
					style={({ pressed }) => [styles.thumb, styles.more, pressed && styles.down]}
				>
					<Text style={styles.morePlus}>＋</Text>
				</Pressable>
			</ScrollView>
			{props.note ? <Text style={styles.note}>{props.note}</Text> : null}
			{props.error ? <Text style={styles.error}>{props.error}</Text> : null}
			<View style={styles.spacer} />
			<Pressable
				onPress={props.onNext}
				onPressIn={() => haptics.press()}
				accessibilityRole="button"
				style={({ pressed }) => [styles.cta, pressed && styles.down]}
			>
				<Text style={styles.ctaTxt}>Next</Text>
			</Pressable>
			<Pressable
				onPress={props.onPick}
				onPressIn={() => haptics.press()}
				accessibilityRole="button"
				style={({ pressed }) => [styles.ghost, styles.ghostBelow, pressed && styles.down]}
			>
				<Text style={styles.ghostTxt}>Choose from your photos</Text>
			</Pressable>
		</View>
	);
}

/** Step 2: the place, read from the photos first. */
function Where(props: {
	material: Material;
	busy: boolean;
	error: string | null;
	note: string | null;
	bottom: number;
	onChoose: (communityId: string) => void;
	onAdd: (p: NewPlace) => void;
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

	useEffect(() => {
		if (points.length === 0) {
			setFound(null);
			setSearching(true);
			return;
		}
		void placeFromPoints(points).then((r) => {
			const place = r.ok ? r.data.place : null;
			setFound(place);
			if (!place) setSearching(true);
		});
	}, [points]);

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

			{found && !searching ? (
				<PlaceCard
					place={found}
					lead={`${found.count} of your ${props.material.length} were taken here`}
					busy={props.busy}
					onYes={() => props.onChoose(found.id)}
					no="Somewhere else"
					onNo={() => setSearching(true)}
				/>
			) : (
				<MarkPlace
					centre={centre}
					located={points.length > 0}
					busy={props.busy}
					onChoose={props.onChoose}
					onAdd={props.onAdd}
				/>
			)}
			{props.busy ? (
				<ActivityIndicator style={{ marginTop: 16 }} color={colors.ink} />
			) : null}
			{props.error ? <Text style={styles.error}>{props.error}</Text> : null}
			{/* The rights box became this line (phase434): choosing the place is
			    the moment the material is sent, so that is where it is agreed to. */}
			<Text style={styles.consent}>{CONSENT}</Text>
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

/** One community Percho has, to confirm. */
function PlaceCard(props: {
	place: Place & { hasFilm: boolean };
	lead: string;
	busy: boolean;
	onYes: () => void;
	no: string;
	onNo: () => void;
}) {
	const { place } = props;
	return (
		<View style={styles.found}>
			<Text style={styles.foundSmall}>{props.lead}</Text>
			<Text style={styles.foundName}>{place.name}</Text>
			<Text style={styles.foundSmall}>
				{[place.city, place.state].filter(Boolean).join(", ")}
				{place.hasFilm
					? " · it has a Percho film — yours will be your own version"
					: " · no film yet — yours will be the one buyers see"}
			</Text>
			<View style={styles.two}>
				<Pressable
					style={[styles.cta, styles.half]}
					onPress={props.onYes}
					disabled={props.busy}
					accessibilityRole="button"
				>
					<Text style={styles.ctaTxt}>Yes</Text>
				</Pressable>
				<Pressable
					style={[styles.ghost, styles.half]}
					onPress={props.onNo}
					disabled={props.busy}
					accessibilityRole="button"
				>
					<Text style={styles.ghostTxt}>{props.no}</Text>
				</Pressable>
			</View>
		</View>
	);
}

const SIZES: { key: AreaSize; label: string }[] = [
	{ key: "small", label: "A street or two" },
	{ key: "medium", label: "A subdivision" },
	{ key: "large", label: "Several" },
];

/**
 * The place in the agent's own words, on the map (phase448; owner
 * 2026-11-29: 「不要期待别人会知道我们库里的名字 要根据他的输入以及地图上的标记和
 * 大小去匹配我们的社区」): the name they use — the map jumps to where Google
 * puts it — the pin where it is, and how big. Percho then matches all three
 * to its communities; no list of our names to pick from.
 */
function MarkPlace(props: {
	centre: { lat: number; lng: number };
	located: boolean;
	busy: boolean;
	onChoose: (communityId: string) => void;
	onAdd: (p: NewPlace) => void;
}) {
	const map = useRef<MapView>(null);
	const [q, setQ] = useState("");
	const [pin, setPin] = useState(props.centre);
	// Once the agent has put the pin somewhere, a name no longer moves it.
	const [placed, setPlaced] = useState(false);
	const [size, setSize] = useState<AreaSize>("medium");
	const [matching, setMatching] = useState(false);
	const [match, setMatch] = useState<(Place & { hasFilm: boolean }) | null>(
		null,
	);
	const name = q.trim();

	const moveTo = (at: { lat: number; lng: number }) => {
		setPin(at);
		map.current?.animateToRegion(
			{ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.025, longitudeDelta: 0.025 },
			400,
		);
	};

	useEffect(() => {
		setMatch(null);
		if (name.length < 3 || placed) return;
		const t = setTimeout(() => {
			void locatePlace(name).then((r) => {
				if (r.ok && r.data.at) moveTo(r.data.at);
			});
		}, 700);
		return () => clearTimeout(t);
	}, [name, placed]);

	const area = { name, lat: pin.lat, lng: pin.lng, size };
	const next = async () => {
		setMatching(true);
		const r = await placeFromArea(area);
		setMatching(false);
		if (r.ok && r.data.place) setMatch(r.data.place);
		else props.onAdd(area);
	};

	if (match) {
		return (
			<PlaceCard
				place={match}
				lead="Is this it?"
				busy={props.busy}
				onYes={() => props.onChoose(match.id)}
				no={`No, add “${name}”`}
				onNo={() => props.onAdd(area)}
			/>
		);
	}

	return (
		<>
			<Text style={styles.sub}>
				{props.located
					? "What do you call it? Then put the pin on it."
					: "Your photos don’t say where they were taken. What do you call this neighborhood? Then put the pin on it."}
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
			<MapView
				ref={map}
				style={styles.map}
				initialRegion={{
					latitude: props.centre.lat,
					longitude: props.centre.lng,
					latitudeDelta: props.located ? 0.025 : 0.4,
					longitudeDelta: props.located ? 0.025 : 0.4,
				}}
				onPress={(e) => {
					setPlaced(true);
					setMatch(null);
					setPin({
						lat: e.nativeEvent.coordinate.latitude,
						lng: e.nativeEvent.coordinate.longitude,
					});
				}}
			>
				<Circle
					center={{ latitude: pin.lat, longitude: pin.lng }}
					radius={AREA_RADIUS_M[size]}
					strokeColor={colors.accent}
					strokeWidth={2}
					fillColor="rgba(14,107,87,0.15)"
				/>
				<Marker
					draggable
					coordinate={{ latitude: pin.lat, longitude: pin.lng }}
					onDragEnd={(e) => {
						setPlaced(true);
						setPin({
							lat: e.nativeEvent.coordinate.latitude,
							lng: e.nativeEvent.coordinate.longitude,
						});
					}}
				/>
			</MapView>
			<View style={styles.sizes}>
				{SIZES.map((s) => (
					<Pressable
						key={s.key}
						onPress={() => setSize(s.key)}
						style={[styles.size, size === s.key && styles.sizeOn]}
						accessibilityRole="button"
						accessibilityState={{ selected: size === s.key }}
					>
						<Text style={[styles.sizeTxt, size === s.key && styles.sizeTxtOn]}>
							{s.label}
						</Text>
					</Pressable>
				))}
			</View>
			<Pressable
				style={[
					styles.cta,
					(name.length < 2 || matching || props.busy) && styles.ctaDisabled,
				]}
				disabled={name.length < 2 || matching || props.busy}
				onPress={() => void next()}
				accessibilityRole="button"
			>
				{matching ? (
					<ActivityIndicator color={colors.onCard} />
				) : (
					<Text style={styles.ctaTxt}>Continue</Text>
				)}
			</Pressable>
		</>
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
	map: {
		height: 190,
		borderRadius: radii.tile,
		overflow: "hidden",
		marginBottom: 6,
	},
	sizes: { flexDirection: "row", gap: 6, marginTop: 4, marginBottom: 14 },
	size: {
		flex: 1,
		paddingVertical: 8,
		borderRadius: radii.btn,
		alignItems: "center",
		backgroundColor: colors.surface2,
	},
	sizeOn: { backgroundColor: colors.cta },
	sizeTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink2 },
	sizeTxtOn: { color: colors.onCard },
	strip: { marginTop: 22 },
	start: { flex: 1, paddingHorizontal: 20, paddingTop: 6 },
	finder: {
		flex: 1,
		borderRadius: 22,
		overflow: "hidden",
		backgroundColor: colors.cta,
	},
	finderShade: { backgroundColor: "rgba(20,15,10,0.38)" },
	corner: {
		position: "absolute",
		width: 26,
		height: 26,
		borderColor: "rgba(255,255,255,0.85)",
	},
	cornerTL: { top: 18, left: 18, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 7 },
	cornerTR: { top: 18, right: 18, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 7 },
	cornerBL: { bottom: 18, left: 18, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 7 },
	cornerBR: { bottom: 18, right: 18, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 7 },
	shootWrap: { position: "absolute", left: 0, right: 0, bottom: 44, alignItems: "center", gap: 12 },
	shutter: {
		width: 84,
		height: 84,
		borderRadius: 42,
		borderWidth: 5,
		borderColor: colors.onCard,
		alignItems: "center",
		justifyContent: "center",
	},
	shutterDisc: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.onCard },
	shutterDown: { transform: [{ scale: 0.86 }], opacity: 0.85 },
	shootTxt: { ...textStyles.headline, color: colors.onCard },
	libRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		marginTop: 12,
		padding: 12,
		borderRadius: radii.tile,
		backgroundColor: colors.surface,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
	},
	stack: { width: 50, height: 50 },
	stackPic: {
		position: "absolute",
		width: 40,
		height: 40,
		borderRadius: 9,
		borderWidth: 2,
		borderColor: colors.surface,
	},
	stackBack: { left: 0, top: 7, transform: [{ rotate: "-8deg" }] },
	stackFront: { left: 9, top: 1, transform: [{ rotate: "6deg" }] },
	stackBlank: { backgroundColor: colors.surface2 },
	stackBlankFront: { backgroundColor: colors.border },
	libTxt: { ...textStyles.headline, color: colors.ink, flex: 1 },
	chev: { fontSize: 24, color: colors.ink3 },
	down: { opacity: 0.82, transform: [{ scale: 0.98 }] },
	takenTitle: { ...textStyles.title1, color: colors.ink, marginTop: 8, marginBottom: 16 },
	more: {
		alignItems: "center",
		justifyContent: "center",
		borderWidth: 1.5,
		borderStyle: "dashed",
		borderColor: colors.ink3,
		backgroundColor: "transparent",
	},
	morePlus: { fontSize: 26, color: colors.ink2 },
	spacer: { flex: 1 },
	ghostBelow: { marginTop: 10 },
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
	consent: {
		...textStyles.footnote,
		fontSize: 12,
		color: colors.ink2,
		marginTop: 16,
	},
	sendingSub: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
	},
});
