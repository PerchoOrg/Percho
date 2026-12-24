/**
 * Send feedback (phase665; owner 2026-12-04, `/demos/feedback-v1`).
 *
 * Two ways in, one screen:
 *   · "Send feedback" — Idea / Problem / Question, then the message. The
 *     hint in the box follows the choice.
 *   · "Something wrong on this page?" at the foot of a community's or a
 *     city's page (`communityId` / `cityId` + `name`): the place is named
 *     at the top and the message is a problem with that page; no choice.
 *
 * Up to three screenshots from the library. Anyone may send: the reply
 * goes to the account's email when there is one, else to an address typed
 * here (optional). Version, build and iOS version go along and are shown
 * in the fine print, so nothing is sent that the sender cannot see.
 *
 * The message lands in `app_feedback`; the owner gets it by email (Reply-To
 * the sender) and on /admin/feedback.
 */
import Constants from "expo-constants";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
	ActivityIndicator,
	Image,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, TextInput } from "../components/Text";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../hooks/use-page-collapse";
import { problem } from "../lib/agent/api";
import { pickScreenshots } from "../lib/agent/device";
import {
	type FeedbackKind,
	MAX_SCREENSHOTS,
	type Screenshot,
	sendFeedback,
} from "../lib/feedback/api";
import { haptics } from "../lib/haptics";
import { useAuthStore } from "../state/auth";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

const KINDS: { kind: FeedbackKind; label: string; hint: string }[] = [
	{
		kind: "idea",
		label: "Idea",
		hint: "What would make Percho better for you?",
	},
	{
		kind: "problem",
		label: "Problem",
		hint: "What happened? What did you expect?",
	},
	{ kind: "question", label: "Question", hint: "Ask us anything." },
];

const PAGE_HINT =
	"A price, a school, a photo that isn’t this place — tell us what’s off.";

/** Loose on purpose: the server checks it properly. */
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Feedback() {
	const insets = useSafeAreaInsets();
	const collapse = usePageCollapse();
	const params = useLocalSearchParams<{
		communityId?: string;
		cityId?: string;
		name?: string;
	}>();
	const onPage = Boolean(params.communityId || params.cityId);
	const accountEmail = useAuthStore((s) => s.session?.user.email) ?? null;

	const [kind, setKind] = useState<FeedbackKind>(onPage ? "problem" : "idea");
	const [body, setBody] = useState("");
	const [email, setEmail] = useState("");
	const [shots, setShots] = useState<Screenshot[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [step, setStep] = useState<"write" | "sending" | "done">("write");

	const typedEmail = email.trim();
	const replyTo = accountEmail ?? (typedEmail || null);
	const canSend = body.trim().length > 0;

	const addShots = async () => {
		const picked = await pickScreenshots(MAX_SCREENSHOTS - shots.length);
		if (picked.length > 0)
			setShots((s) => [...s, ...picked].slice(0, MAX_SCREENSHOTS));
	};

	const send = async () => {
		if (!canSend) return;
		if (!accountEmail && typedEmail && !LOOKS_LIKE_EMAIL.test(typedEmail)) {
			setError("That email doesn’t look right. Fix it or leave it empty.");
			return;
		}
		setError(null);
		setStep("sending");
		const r = await sendFeedback({
			kind,
			body: body.trim(),
			...(!accountEmail && typedEmail ? { email: typedEmail } : {}),
			screen: params.communityId ? "community" : params.cityId ? "city" : "you",
			...(params.communityId ? { communityId: params.communityId } : {}),
			...(params.cityId ? { cityId: params.cityId } : {}),
			screenshots: shots,
		});
		if (!r.ok) {
			setStep("write");
			setError(
				r.error === "rate_limited"
					? "That’s a lot for one day. Thank you! Try again tomorrow."
					: r.status === 0
						? "Couldn’t send. Check your connection and try again."
						: problem(r),
			);
			return;
		}
		setStep("done");
	};

	const pageTitle = onPage ? "What’s wrong?" : "Send feedback";
	const hint = onPage
		? PAGE_HINT
		: (KINDS.find((k) => k.kind === kind)?.hint ?? "");

	return (
		<View style={styles.screen}>
			<PageBar
				onClose={() => router.back()}
				{...(step === "write"
					? { title: pageTitle, collapsed: collapse.collapsed }
					: {})}
			/>

			{step === "sending" && (
				<View style={styles.center}>
					<ActivityIndicator color={colors.ink} />
					<Text style={styles.sendingTxt}>Sending…</Text>
				</View>
			)}

			{step === "done" && (
				<View style={[styles.center, { paddingBottom: insets.bottom + 24 }]}>
					<View style={styles.tick}>
						<Text style={styles.tickTxt}>✓</Text>
					</View>
					<Text style={[styles.title, styles.centerTxt]}>
						Thanks, it’s with us
					</Text>
					<Text style={[styles.sub, styles.centerTxt]}>
						{replyTo
							? `We read every message. If you asked something, the answer comes to ${replyTo}.`
							: "We read every message."}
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

			{step === "write" && (
				<ScrollView
					contentContainerStyle={[
						styles.body,
						{ paddingBottom: insets.bottom + 24 },
					]}
					keyboardShouldPersistTaps="handled"
					onScroll={collapse.onScroll}
					scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
				>
					<PageTitle flush onLayout={collapse.onTitleLayout}>
						{pageTitle}
					</PageTitle>

					{onPage ? (
						<View style={styles.place}>
							<Text style={styles.placeTxt} numberOfLines={1}>
								{params.name ?? "This page"}
							</Text>
						</View>
					) : (
						<View style={styles.kinds}>
							{KINDS.map((k) => {
								const on = k.kind === kind;
								return (
									<Pressable
										key={k.kind}
										onPress={() => setKind(k.kind)}
										onPressIn={() => haptics.press()}
										accessibilityRole="button"
										accessibilityState={{ selected: on }}
										style={[styles.kind, on && styles.kindOn]}
									>
										<Text style={[styles.kindTxt, on && styles.kindTxtOn]}>
											{k.label}
										</Text>
									</Pressable>
								);
							})}
						</View>
					)}

					<TextInput
						value={body}
						onChangeText={setBody}
						placeholder={hint}
						placeholderTextColor={colors.ink3}
						multiline
						autoFocus
						maxLength={4000}
						textAlignVertical="top"
						style={styles.box}
					/>

					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						style={styles.shots}
						contentContainerStyle={styles.shotsRow}
					>
						{shots.map((s, i) => (
							<Pressable
								key={s.uri}
								onPress={() => setShots((all) => all.filter((_, j) => j !== i))}
								accessibilityRole="button"
								accessibilityLabel="Remove screenshot"
							>
								<Image
									resizeMethod="resize"
									source={{ uri: s.uri }}
									style={styles.shot}
								/>
								<View style={styles.remove}>
									<Text style={styles.removeTxt}>×</Text>
								</View>
							</Pressable>
						))}
						{shots.length < MAX_SCREENSHOTS && (
							<Pressable
								onPress={() => void addShots()}
								onPressIn={() => haptics.press()}
								accessibilityRole="button"
								accessibilityLabel="Add a screenshot"
								style={({ pressed }) => [styles.add, pressed && styles.down]}
							>
								{/* A plus alone (owner 2026-12-04: 「去掉上传框里的那个
								    screenshot字」). */}
								<Text style={styles.addPlus}>+</Text>
							</Pressable>
						)}
					</ScrollView>

					{accountEmail ? (
						<Text style={styles.reply}>
							We’ll reply to <Text style={styles.replyTo}>{accountEmail}</Text>
						</Text>
					) : (
						<>
							<Text style={styles.reply}>
								Your email, so we can reply{" "}
								<Text style={styles.optional}>(optional)</Text>
							</Text>
							<TextInput
								value={email}
								onChangeText={setEmail}
								placeholder="name@example.com"
								placeholderTextColor={colors.ink3}
								keyboardType="email-address"
								autoCapitalize="none"
								autoCorrect={false}
								autoComplete="email"
								maxLength={254}
								style={styles.input}
							/>
						</>
					)}

					<Text style={styles.fine}>{sentWith()}</Text>

					{error ? <Text style={styles.error}>{error}</Text> : null}

					<Pressable
						onPress={() => void send()}
						onPressIn={() => haptics.press()}
						disabled={!canSend}
						accessibilityRole="button"
						style={({ pressed }) => [
							styles.cta,
							!canSend && styles.ctaDisabled,
							pressed && styles.down,
						]}
					>
						<Text style={styles.ctaTxt}>Send</Text>
					</Pressable>
				</ScrollView>
			)}
		</View>
	);
}

/** "Sent with Percho 1.1.4 (30) · iOS 18.2" — what goes along with the message. */
function sentWith(): string {
	const version = Constants.expoConfig?.version ?? "?";
	const build = Constants.expoConfig?.ios?.buildNumber;
	const os = Platform.OS === "ios" ? "iOS" : Platform.OS;
	return `Sent with Percho ${version}${build ? ` (${build})` : ""} · ${os} ${String(Platform.Version)}`;
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 24 },
	center: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		gap: 10,
	},
	centerTxt: { textAlign: "center" },
	title: { ...textStyles.title1, color: colors.ink },
	sub: { ...textStyles.body, color: colors.ink2 },
	kinds: { flexDirection: "row", gap: 8, marginTop: 18 },
	kind: {
		flex: 1,
		minHeight: 40,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	kindOn: { backgroundColor: colors.cta, borderColor: colors.cta },
	kindTxt: { ...textStyles.footnote, color: colors.ink },
	kindTxtOn: { color: colors.onCard, fontWeight: "600" },
	place: {
		alignSelf: "flex-start",
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 12,
		paddingVertical: 8,
		marginTop: 14,
		maxWidth: "100%",
	},
	placeTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	box: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		paddingTop: 12,
		paddingBottom: 12,
		minHeight: 150,
		marginTop: 16,
	},
	shots: { marginTop: 12 },
	shotsRow: { gap: 8, paddingTop: 6, paddingRight: 6 },
	shot: {
		width: 72,
		height: 72,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	remove: {
		position: "absolute",
		top: -6,
		right: -6,
		width: 22,
		height: 22,
		borderRadius: 11,
		backgroundColor: colors.ink,
		alignItems: "center",
		justifyContent: "center",
	},
	removeTxt: { color: colors.onCard, fontSize: 15, lineHeight: 17 },
	add: {
		width: 72,
		height: 72,
		borderRadius: 12,
		borderWidth: 1.5,
		borderStyle: "dashed",
		borderColor: colors.seriesMuted,
		alignItems: "center",
		justifyContent: "center",
	},
	addPlus: { fontSize: 28, lineHeight: 30, color: colors.ink2 },
	reply: { ...textStyles.footnote, color: colors.ink2, marginTop: 16 },
	replyTo: { color: colors.ink, fontWeight: "500" },
	optional: { color: colors.ink3 },
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 13,
		marginTop: 8,
	},
	fine: { ...textStyles.note, color: colors.ink3, marginTop: 10 },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 14 },
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 16,
		marginTop: 20,
	},
	ctaDisabled: { opacity: 0.45 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	doneBtn: { alignSelf: "stretch", marginTop: 18 },
	down: { opacity: 0.7 },
	sendingTxt: { ...textStyles.headline, color: colors.ink },
	tick: {
		width: 64,
		height: 64,
		borderRadius: 32,
		backgroundColor: colors.cta,
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 8,
	},
	tickTxt: { color: colors.onCard, fontSize: 30, fontWeight: "600" },
});
