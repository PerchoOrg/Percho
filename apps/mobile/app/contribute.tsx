/**
 * `/contribute` — a user's photos and videos of a community (phase516).
 *
 * Owner 2026-12-01: 「一般用户可以并且鼓励给community上传视频和照片素材 但是
 * 不做成平台的spotlight agent上传的会最终变成spotlight」 and 「用户的 自己
 * 可以选择署不署名」. So this is NOT `/agent/new`: no Spotlight comes of it.
 * The material goes to Percho, which uses it in its own video of the
 * community, and the user decides whether their name goes with it.
 *
 * One screen: take or choose, the name switch, send, thanks. The place is
 * not asked — the search that led here names the community when it settled
 * on one (`communityId`), else the server reads it from where the items
 * were taken, else it keeps the words searched (`q`) for us to place.
 *
 * From a city's Explore page (phase646) the city is named instead
 * (`cityId`): the material is the city's, and the words say "city".
 *
 * Camera, library and upload are the Spotlight's own (`lib/agent/device`).
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Switch,
	Text,
	TextInput,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAX_ITEMS, type NewMedia, problem } from "../lib/agent/api";
import {
	type Picked,
	pickMaterial,
	takeMaterial,
	uploadAll,
} from "../lib/agent/device";
import { CONSENT } from "../lib/agent/words";
import {
	createContribution,
	markContributionUploaded,
} from "../lib/contribute/api";
import { haptics } from "../lib/haptics";
import { useAuthStore } from "../state/auth";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

type Material = { uri: string; item: NewMedia }[];

/** The account's own name, when sign-in gave one (Google and Apple do). */
function accountName(meta: Record<string, unknown> | undefined): string {
	const n = meta?.full_name ?? meta?.name;
	return typeof n === "string" ? n.trim() : "";
}

export default function Contribute() {
	const insets = useSafeAreaInsets();
	const params = useLocalSearchParams<{
		communityId?: string;
		cityId?: string;
		name?: string;
		q?: string;
	}>();
	const what = params.cityId ? "city" : "community";
	const session = useAuthStore((s) => s.session);

	const [material, setMaterial] = useState<Material>([]);
	const [named, setNamed] = useState(false);
	const [credit, setCredit] = useState(() =>
		accountName(session?.user.user_metadata),
	);
	const [note, setNote] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [step, setStep] = useState<"pick" | "sending" | "done">("pick");
	const [sent, setSent] = useState(0);
	const [placed, setPlaced] = useState<string | null>(params.name ?? null);

	const took = (r: Picked) => {
		setError(null);
		setNote(null);
		if (r.kind === "unavailable") {
			setError(
				"This version of Percho can’t do that yet. Update the app from the App Store.",
			);
			return;
		}
		if (r.kind === "cancelled") return;
		if (r.refused.length > 0) {
			setNote(
				`${r.refused.length} not added: ${[...new Set(r.refused)].join("; ")}.`,
			);
		}
		setMaterial((m) => [...m, ...r.items].slice(0, MAX_ITEMS));
	};

	const nameOk = !named || credit.trim().length >= 2;
	const canSend = material.length > 0 && nameOk;

	const sendAll = async () => {
		if (!canSend) return;
		setStep("sending");
		setSent(0);
		setError(null);
		const r = await createContribution({
			items: material.map((m) => m.item),
			...(params.communityId ? { communityId: params.communityId } : {}),
			...(params.cityId ? { cityId: params.cityId } : {}),
			...(params.q ? { q: params.q } : {}),
			creditName: named ? credit.trim() : null,
		});
		if (!r.ok) {
			setStep("pick");
			setError(
				r.error === "rate_limited"
					? "That’s a lot for one day — thank you! Try again tomorrow."
					: problem(r),
			);
			return;
		}
		const arrived = await uploadAll(
			r.data.uploads,
			material.map((m) => m.uri),
			material.map((m) => m.item.bytes),
			({ fraction }) => setSent(Math.floor(fraction * 100)),
		);
		if (arrived.length > 0) await markContributionUploaded(r.data.id, arrived);
		if (arrived.length === 0) {
			setStep("pick");
			setError("Nothing arrived. Check your connection and try again.");
			return;
		}
		if (r.data.place) setPlaced(r.data.place.name);
		setStep("done");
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
						{step === "done" ? "Done" : "Cancel"}
					</Text>
				</Pressable>
				<View style={styles.barSpacer} />
			</View>

			{step === "sending" && (
				<View style={styles.center}>
					<ActivityIndicator color={colors.ink} />
					<Text style={styles.sendingTxt}>Sending {sent}%</Text>
					<Text style={styles.sub}>Keep Percho open until this finishes.</Text>
				</View>
			)}

			{step === "done" && (
				<View style={styles.center}>
					<Text style={styles.title}>Thank you!</Text>
					<Text style={[styles.sub, styles.centerTxt]}>
						{`They’ll go into ${placed ? `${placed}’s` : `the ${what}’s`} video${
							named ? `, with your name — ${credit.trim()}` : ""
						}.`}
					</Text>
					<Pressable
						onPress={() => router.back()}
						onPressIn={() => haptics.press()}
						accessibilityRole="button"
						style={({ pressed }) => [
							styles.cta,
							styles.doneBtn,
							pressed && styles.down,
						]}
					>
						<Text style={styles.ctaTxt}>Done</Text>
					</Pressable>
				</View>
			)}

			{step === "pick" && (
				<ScrollView
					contentContainerStyle={[
						styles.body,
						{ paddingBottom: insets.bottom + 24 },
					]}
					keyboardShouldPersistTaps="handled"
				>
					<Text style={styles.title}>
						{`Photos or videos of ${params.name ?? `this ${what}`}`}
					</Text>
					<Text style={styles.sub}>
						{`${
							params.cityId
								? "Downtown, parks, trails, festivals"
								: "Streets, parks, the pool, the entrance"
						} — what it’s like to live there. Yours go into ${
							params.name ? `${params.name}’s` : `the ${what}’s`
						} video on Percho — with your name, if you like.`}
					</Text>

					{material.length > 0 && (
						<ScrollView
							horizontal
							showsHorizontalScrollIndicator={false}
							style={styles.strip}
						>
							{material.map((m) => (
								<Image
									key={m.uri}
									source={{ uri: m.uri }}
									style={styles.thumb}
								/>
							))}
						</ScrollView>
					)}

					<View style={styles.two}>
						<Pressable
							onPress={async () =>
								took(await takeMaterial(() => setNote("Preparing your video…")))
							}
							onPressIn={() => haptics.press()}
							accessibilityRole="button"
							style={({ pressed }) => [
								styles.ghost,
								styles.half,
								pressed && styles.down,
							]}
						>
							<Text style={styles.ghostTxt}>
								{material.length > 0 ? "Take another" : "Take photos or video"}
							</Text>
						</Pressable>
						<Pressable
							onPress={async () =>
								took(await pickMaterial(MAX_ITEMS - material.length))
							}
							onPressIn={() => haptics.press()}
							accessibilityRole="button"
							style={({ pressed }) => [
								styles.ghost,
								styles.half,
								pressed && styles.down,
							]}
						>
							<Text style={styles.ghostTxt}>Choose from library</Text>
						</Pressable>
					</View>

					<View style={styles.nameRow}>
						<Text style={styles.nameLabel}>Show my name with them</Text>
						<Switch
							value={named}
							onValueChange={setNamed}
							trackColor={{ true: colors.pos }}
						/>
					</View>
					{named && (
						<TextInput
							value={credit}
							onChangeText={setCredit}
							placeholder="Your name"
							placeholderTextColor={colors.ink2}
							autoCapitalize="words"
							maxLength={60}
							style={styles.input}
						/>
					)}

					{note ? <Text style={styles.note}>{note}</Text> : null}
					{error ? <Text style={styles.error}>{error}</Text> : null}

					<Pressable
						onPress={() => void sendAll()}
						onPressIn={() => haptics.press()}
						disabled={!canSend}
						accessibilityRole="button"
						style={({ pressed }) => [
							styles.cta,
							!canSend && styles.ctaDisabled,
							pressed && styles.down,
						]}
					>
						<Text style={styles.ctaTxt}>
							{material.length > 0 ? `Send ${material.length}` : "Send"}
						</Text>
					</Pressable>
					<Text style={styles.consent}>{CONSENT}</Text>
				</ScrollView>
			)}
		</View>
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
	barSpacer: { flex: 1 },
	body: { paddingHorizontal: 24, paddingTop: 8 },
	center: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		gap: 10,
	},
	centerTxt: { textAlign: "center" },
	title: { ...textStyles.title1, color: colors.ink, marginTop: 6 },
	sub: { ...textStyles.body, color: colors.ink2, marginTop: 6 },
	strip: { marginTop: 18 },
	thumb: {
		width: 84,
		height: 84,
		borderRadius: radii.tile,
		marginRight: 8,
		backgroundColor: colors.surface2,
	},
	two: { flexDirection: "row", gap: 10, marginTop: 18 },
	half: { flex: 1 },
	ghost: {
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 10,
	},
	ghostTxt: { ...textStyles.headline, color: colors.ink, textAlign: "center" },
	nameRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 24,
	},
	nameLabel: { ...textStyles.body, color: colors.ink },
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 13,
		marginTop: 10,
	},
	note: { ...textStyles.footnote, color: colors.ink2, marginTop: 12 },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 14 },
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 16,
		marginTop: 24,
	},
	ctaDisabled: { opacity: 0.45 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	doneBtn: { alignSelf: "stretch" },
	down: { opacity: 0.7 },
	consent: { ...textStyles.footnote, color: colors.ink2, marginTop: 12 },
	sendingTxt: { ...textStyles.headline, color: colors.ink },
});
