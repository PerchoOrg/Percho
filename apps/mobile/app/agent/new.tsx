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
	Keyboard,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { androidHairline } from "../../components/android-edge";
import { androidMap } from "../../components/map/android";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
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
	placeFromArea,
	placeFromPoints,
	problem,
} from "../../lib/agent/api";
import {
	type Picked,
	pickMaterial,
	takeMaterial,
} from "../../lib/agent/device";
import { pointsOf } from "../../lib/agent/material";
import { CONSENT, SPOTLIGHT } from "../../lib/agent/words";
import { useBackKey } from "../../lib/back-key";
import { haptics } from "../../lib/haptics";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useUploadsStore } from "../../state/uploads";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** North Fulton / Gwinnett, where every film so far is — the map's start without a photo to centre on. */
const METRO = { lat: 34.02, lng: -84.17 };

type Step = "pick" | "where" | "sending";
type Material = { uri: string; item: NewMedia }[];
type NewPlace = { name: string; lat: number; lng: number; size: AreaSize };

export default function NewSpotlight() {
	const insets = useSafeAreaInsets();
	const reload = useAgentStore((s) => s.reload);
	const startUpload = useUploadsStore((s) => s.start);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);

	const [step, setStep] = useState<Step>("pick");
	const [material, setMaterial] = useState<Material>([]);
	const [note, setNote] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	// Android's back key on "Where is this?" goes back to the photos, which
	// are kept: left to itself it left the page, and what had just been taken
	// was gone without a word. (The arrow in the bar still leaves, as on iOS.)
	useBackKey(step === "where", () => {
		if (!busy) setStep("pick");
	});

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
		took(await takeMaterial(() => setNote("Preparing your video…")));
	};

	// The files go up from the Spotlight's own page (phase651): this screen
	// only asks the server where to send them, then hands the batch over.
	const send = async (filmId: string, items: Material) => {
		setStep("sending");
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
		void startUpload(filmId, added.data.uploads, items);
		if (userId) void reload(userId);
		router.replace({ pathname: "/agent/[id]", params: { id: filmId } });
	};

	const startFilm = async (
		body: { communityId: string } | { newPlace: NewPlace },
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
		<View style={styles.screen}>
			{step === "where" ? (
				<PageBar onBack={() => router.back()} />
			) : (
				<PageBar onClose={() => router.back()} />
			)}
			{/* The page's name over the camera; "Where is this?" is step 2's. */}
			{step === "pick" && <PageTitle>{SPOTLIGHT.create}</PageTitle>}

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
					<Text style={styles.sendingTxt}>Starting…</Text>
				</View>
			)}
		</View>
	);
}

/**
 * The first screen (phase456, design "B"): most of it a viewfinder — plain
 * ink, corner marks and a white shutter; under it one row for the library.
 * Neither shows the agent's own newest photos any more (owner 2026-12-02:
 * 「自动出现photo里的最新一张照片 不要这个 打开相机就好了」).
 */
function Start(props: {
	bottom: number;
	note: string | null;
	error: string | null;
	onShoot: () => void;
	onPick: () => void;
}) {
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
						<View style={[StyleSheet.absoluteFill, styles.finderShade]} />
						<View style={[styles.corner, styles.cornerTL]} />
						<View style={[styles.corner, styles.cornerTR]} />
						<View style={[styles.corner, styles.cornerBL]} />
						<View style={[styles.corner, styles.cornerBR]} />
						<View style={styles.shootWrap}>
							<View style={styles.shutter}>
								<View
									style={[styles.shutterDisc, pressed && styles.shutterDown]}
								/>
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
					<View
						style={[styles.stackPic, styles.stackBack, styles.stackBlank]}
					/>
					<View
						style={[styles.stackPic, styles.stackFront, styles.stackBlankFront]}
					/>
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
					<Image
						resizeMethod="resize"
						key={m.uri}
						source={{ uri: m.uri }}
						style={styles.thumb}
					/>
				))}
				<Pressable
					onPress={props.onShoot}
					onPressIn={() => haptics.press()}
					accessibilityRole="button"
					accessibilityLabel="Take another"
					style={({ pressed }) => [
						styles.thumb,
						styles.more,
						pressed && styles.down,
					]}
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
				style={({ pressed }) => [
					styles.ghost,
					styles.ghostBelow,
					pressed && styles.down,
				]}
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

	// Android: the name box opens the keyboard, which lay over Continue. The
	// page now ends at the keyboard, and is moved up just far enough for
	// Continue to stand above it, the box still in view.
	const scroller = useRef<ScrollView>(null);
	const continueBottom = useRef(0);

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
		<KeyboardAvoidingView
			style={styles.fill}
			behavior="padding"
			enabled={Platform.OS === "android"}
		>
			<ScrollView
				ref={scroller}
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: props.bottom + 24 },
				]}
				keyboardShouldPersistTaps="handled"
				onLayout={(e) => {
					if (Platform.OS !== "android" || !Keyboard.isVisible()) return;
					const room = e.nativeEvent.layout.height;
					scroller.current?.scrollTo({
						y: Math.max(0, continueBottom.current + 12 - room),
					});
				}}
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
						onContinueAt={(bottom) => {
							continueBottom.current = bottom;
						}}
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
							<Image
								resizeMethod="resize"
								key={m.uri}
								source={{ uri: m.uri }}
								style={styles.thumb}
							/>
						))}
					</ScrollView>
				) : null}
			</ScrollView>
		</KeyboardAvoidingView>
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
					? " · it has a Percho tour — yours will be your own version"
					: " · no tour yet — yours will be the one buyers see"}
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
	/** Where Continue ends, down the page it is laid out in. */
	onContinueAt: (bottom: number) => void;
}) {
	const map = useRef<MapView>(null);
	const [q, setQ] = useState("");
	const [town, setTown] = useState("");
	const [pin, setPin] = useState(props.centre);
	// Once the agent has put the pin somewhere, a name no longer moves it.
	const [placed, setPlaced] = useState(false);
	const [size, setSize] = useState<AreaSize>("medium");
	const [matching, setMatching] = useState(false);
	const [match, setMatch] = useState<(Place & { hasFilm: boolean }) | null>(
		null,
	);
	const name = q.trim();
	const city = town.trim();
	const { located, centre } = props;

	const moveTo = (at: { lat: number; lng: number; city?: boolean }) => {
		const span = at.city ? 0.15 : 0.025;
		setPin(at);
		map.current?.animateToRegion(
			{
				latitude: at.lat,
				longitude: at.lng,
				latitudeDelta: span,
				longitudeDelta: span,
			},
			400,
		);
	};

	useEffect(() => {
		setMatch(null);
		if (placed || (located ? name.length < 3 : name.length + city.length < 3))
			return;
		let alive = true;
		const t = setTimeout(() => {
			void locatePlace(name, located ? { near: centre } : { city }).then(
				(r) => {
					if (alive && r.ok && r.data.at) moveTo(r.data.at);
				},
			);
		}, 700);
		return () => {
			alive = false;
			clearTimeout(t);
		};
	}, [name, city, placed, located, centre]);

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
					: "Your photos don’t say where they were taken. What do you call this neighborhood, and what city is it in? Then put the pin on it."}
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
			{!located && (
				<TextInput
					style={styles.input}
					value={town}
					onChangeText={setTown}
					placeholder="City and state"
					placeholderTextColor={colors.ink3}
					autoCorrect={false}
				/>
			)}
			<MapView
				ref={map}
				style={styles.map}
				{...androidMap}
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
				onLayout={(e) =>
					props.onContinueAt(
						e.nativeEvent.layout.y + e.nativeEvent.layout.height,
					)
				}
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
	fill: { flex: 1 },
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
		...androidHairline,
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
	cornerTL: {
		top: 18,
		left: 18,
		borderTopWidth: 2.5,
		borderLeftWidth: 2.5,
		borderTopLeftRadius: 7,
	},
	cornerTR: {
		top: 18,
		right: 18,
		borderTopWidth: 2.5,
		borderRightWidth: 2.5,
		borderTopRightRadius: 7,
	},
	cornerBL: {
		bottom: 18,
		left: 18,
		borderBottomWidth: 2.5,
		borderLeftWidth: 2.5,
		borderBottomLeftRadius: 7,
	},
	cornerBR: {
		bottom: 18,
		right: 18,
		borderBottomWidth: 2.5,
		borderRightWidth: 2.5,
		borderBottomRightRadius: 7,
	},
	shootWrap: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 44,
		alignItems: "center",
		gap: 12,
	},
	shutter: {
		width: 84,
		height: 84,
		borderRadius: 42,
		borderWidth: 5,
		borderColor: colors.onCard,
		alignItems: "center",
		justifyContent: "center",
	},
	shutterDisc: {
		width: 64,
		height: 64,
		borderRadius: 32,
		backgroundColor: colors.onCard,
	},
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
	chev: { fontSize: 28, color: colors.ink3 },
	down: { opacity: 0.82, transform: [{ scale: 0.98 }] },
	takenTitle: {
		...textStyles.title1,
		color: colors.ink,
		marginTop: 8,
		marginBottom: 16,
	},
	more: {
		alignItems: "center",
		justifyContent: "center",
		borderWidth: 1.5,
		borderStyle: "dashed",
		borderColor: colors.ink3,
		backgroundColor: "transparent",
	},
	morePlus: { fontSize: 30, color: colors.ink2 },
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
		fontSize: 14,
		color: colors.ink2,
		marginTop: 16,
	},
	sendingSub: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
	},
});
