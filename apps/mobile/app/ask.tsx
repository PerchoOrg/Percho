/**
 * The sheet an agent's button opens (phase1137): who they are, the community
 * the buyer is on, a few questions to tap, and a field. Off
 * `/demos/agent-messages-v2`; owner 2026-12-21: 「做」.
 *
 * Nobody is asked to sign in before they have written: Send does, Apple first,
 * and the message goes by itself once they are in. An account with no name on
 * it is asked for one, since the agent sees who is writing. After that the
 * sheet stays, with what was sent on it; the conversation itself is on the You
 * tab.
 *
 * A route over the page it was opened from, not a `Modal`: the sign-in page
 * can be pushed on top of it and come back to the message as it was.
 */
import {
	type Question,
	type QuestionKey,
	questionsFor,
} from "@percho/shared/messages";
import * as AppleAuthentication from "expo-apple-authentication";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Keyboard,
	KeyboardAvoidingView,
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import Animated, {
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Face } from "../components/Face";
import { GoogleButton } from "../components/GoogleButton";
import { Text, TextInput, useTx } from "../components/Text";
import { Composer } from "../components/messages/Composer";
import { Bubble } from "../components/messages/Conversation";
import { Reach } from "../components/messages/Reach";
import { accountName } from "../lib/account-name";
import { coverWideUrl } from "../lib/api/base";
import {
	type AuthResult,
	appleSignInAvailable,
	outcome,
	setAccountName,
	signInWithApple,
	signInWithGoogle,
} from "../lib/auth";
import { haptics } from "../lib/haptics";
import { messageProblem, sendMessage } from "../lib/messages/api";
import { firstName } from "../lib/messages/thread";
import { askForPush, canAskForPush } from "../lib/push/device";
import { trackUsage } from "../lib/usage/track";
import { makeUuid } from "../lib/uuid";
import { type AskAgent, type AskPlace, useAskStore } from "../state/ask";
import { useAuthStore } from "../state/auth";
import { useMessagesStore } from "../state/messages";
import { useSavedStore } from "../state/saved";
import { useSavedRowsStore } from "../state/saved-rows";
import { colors, explore, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

const IN_MS = 260;
const OUT_MS = 200;

export default function AskScreen() {
	const agent = useAskStore((s) => s.agent);
	const place = useAskStore((s) => s.place);
	// Opened with nobody to write to: a reload landed here.
	useEffect(() => {
		if (!agent) router.back();
	}, [agent]);
	return agent ? <AskSheet agent={agent} place={place} /> : null;
}

type Stage = "write" | "signIn" | "name" | "sent";
type Outgoing = { id: string; body: string; question?: QuestionKey };

function AskSheet({
	agent,
	place,
}: {
	agent: AskAgent;
	place: AskPlace | null;
}) {
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const say = useTx();
	const first = firstName(agent.name);
	const session = useAuthStore((s) => s.session);

	const [stage, setStage] = useState<Stage>("write");
	const [text, setText] = useState("");
	const [picked, setPicked] = useState<Question | null>(null);
	const [name, setName] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	/** The message on its way, kept as it is through signing in. */
	const [out, setOut] = useState<Outgoing | null>(null);
	const [sent, setSent] = useState<Outgoing[]>([]);
	const [mayNotify, setMayNotify] = useState(false);

	const liked = useLastLiked(place?.id ?? null);
	const questions = useMemo(
		// Off a page that is not one community's, only the visit can be asked.
		() => questionsFor(liked).filter((q) => place || q.key === "visit"),
		[liked, place],
	);

	const translateY = useSharedValue(height);
	useEffect(() => {
		translateY.value = withTiming(0, { duration: IN_MS });
		haptics.cardSettle();
	}, [translateY]);
	const sheetStyle = useAnimatedStyle(() => ({
		transform: [{ translateY: translateY.value }],
	}));
	const leave = () => router.back();
	const close = () => {
		Keyboard.dismiss();
		translateY.value = withTiming(height, { duration: OUT_MS }, (finished) => {
			if (finished) runOnJS(leave)();
		});
	};

	const deliver = async (message: Outgoing) => {
		setBusy(true);
		setError(null);
		const r = await sendMessage({
			...message,
			agentId: agent.agentId,
			...(place ? { communityId: place.id } : {}),
		});
		setBusy(false);
		if (!r.ok) {
			setStage(sent.length > 0 ? "sent" : "write");
			setError(messageProblem(r));
			return;
		}
		haptics.cardSettle();
		setSent((s) => [...s, message]);
		setOut(null);
		setText("");
		setPicked(null);
		setStage("sent");
		void canAskForPush().then(setMayNotify);
		const userId = useAuthStore.getState().session?.user.id;
		if (userId) void useMessagesStore.getState().reload(userId);
	};

	/** On from Send, or from being signed in: whatever is still missing. */
	const proceed = (message: Outgoing) => {
		const now = useAuthStore.getState().session;
		if (!now) setStage("signIn");
		else if (!accountName(now.user.user_metadata)) setStage("name");
		else void deliver(message);
	};

	const send = () => {
		const typed = text.trim();
		if (!typed || busy) return;
		// A question sent as it stands reaches the agent in English.
		const asked = picked && typed === say(picked.text) ? picked : null;
		const body = asked ? asked.text : typed;
		// Tried again after it did not go, it is the same message.
		const message: Outgoing =
			out?.body === body
				? out
				: {
						id: makeUuid(),
						body,
						...(asked ? { question: asked.key } : {}),
					};
		setOut(message);
		setError(null);
		Keyboard.dismiss();
		proceed(message);
	};

	// Signed in, here or on the sign-in page: the message goes by itself. Not
	// before the button is done: Apple's name is stored after the session shows.
	const proceedRef = useRef(proceed);
	proceedRef.current = proceed;
	useEffect(() => {
		if (session && stage === "signIn" && !busy && out) proceedRef.current(out);
	}, [session, stage, busy, out]);

	const signIn = async (
		method: "apple" | "google",
		run: () => Promise<AuthResult>,
	) => {
		setError(null);
		setBusy(true);
		const res = await run();
		trackUsage({ type: "auth", method, mode: "signIn", ...outcome(res) });
		setBusy(false);
		if (!res.ok && res.error) setError(res.error);
	};

	const saveName = async () => {
		const typed = name.trim();
		if (!typed || !out || busy) return;
		setError(null);
		setBusy(true);
		const res = await setAccountName(typed);
		setBusy(false);
		if (res.ok) void deliver(out);
		else setError(res.error ?? "Something went wrong. Please try again.");
	};

	const field = (
		<>
			<Composer
				value={text}
				onChange={setText}
				onSend={send}
				sending={busy}
				placeholder={`Message ${first}`}
			/>
			{error ? <Text style={styles.error}>{error}</Text> : null}
			<Reach phone={agent.phone} email={agent.email} />
		</>
	);

	return (
		<KeyboardAvoidingView
			style={styles.root}
			behavior="padding"
			keyboardVerticalOffset={-insets.bottom}
		>
			<Pressable
				style={styles.backdrop}
				onPress={() => (Keyboard.isVisible() ? Keyboard.dismiss() : close())}
				accessibilityLabel="Close"
			/>
			<Animated.View
				style={[
					styles.sheet,
					{
						maxHeight: height - insets.top - 10,
						paddingBottom: insets.bottom + 12,
					},
					sheetStyle,
				]}
			>
				<View style={styles.grabber} />
				<View style={styles.who}>
					<Face name={agent.name} photoUrl={agent.photoUrl ?? null} size={44} />
					<View style={styles.whoText}>
						<NativeText style={styles.name} numberOfLines={1}>
							{agent.name}
						</NativeText>
						{agent.brokerage ? (
							<NativeText style={styles.brokerage} numberOfLines={1}>
								{agent.brokerage}
							</NativeText>
						) : null}
					</View>
					<Pressable
						style={styles.close}
						onPress={close}
						hitSlop={12}
						accessibilityRole="button"
						accessibilityLabel="Close"
					>
						<Text style={styles.closeGlyph}>✕</Text>
					</Pressable>
				</View>

				<ScrollView
					style={styles.scroll}
					contentContainerStyle={styles.body}
					keyboardShouldPersistTaps="handled"
					bounces={false}
				>
					{place ? <About place={place} /> : null}
					{stage === "write" ? (
						<View style={styles.questions}>
							{questions.map((q) => {
								const on = picked?.key === q.key && text === say(q.text);
								return (
									<Pressable
										key={q.key}
										style={[styles.question, on && styles.questionOn]}
										onPress={() => {
											haptics.press();
											setPicked(q);
											setText(say(q.text));
										}}
										accessibilityRole="button"
										accessibilityState={{ selected: on }}
									>
										<Text
											style={[styles.questionTxt, on && styles.questionTxtOn]}
										>
											{q.text}
										</Text>
									</Pressable>
								);
							})}
						</View>
					) : null}
					{stage === "sent" ? (
						<View style={styles.sent}>
							{sent.map((m) => (
								<Bubble
									key={m.id}
									mine
									body={m.body}
									question={m.question !== undefined}
								/>
							))}
							{busy && out ? (
								<Bubble
									mine
									body={out.body}
									question={out.question !== undefined}
									faded
								/>
							) : (
								<Text style={styles.sentTxt}>Sent</Text>
							)}
						</View>
					) : null}
					{(stage === "signIn" || stage === "name") && out ? (
						<View style={styles.sent}>
							<Bubble
								mine
								body={out.body}
								question={out.question !== undefined}
								faded
							/>
						</View>
					) : null}
				</ScrollView>

				{stage === "write" ? field : null}

				{stage === "signIn" ? (
					<SignIn
						title={`Sign in to send this to ${first}`}
						busy={busy}
						error={error}
						onApple={() => signIn("apple", signInWithApple)}
						onGoogle={() => signIn("google", signInWithGoogle)}
						onBack={() => {
							setError(null);
							setStage("write");
						}}
					/>
				) : null}

				{stage === "name" ? (
					<>
						<Text
							style={styles.heading}
						>{`What should ${first} call you?`}</Text>
						<TextInput
							style={styles.input}
							value={name}
							onChangeText={setName}
							placeholder="Your name"
							placeholderTextColor={colors.ink3}
							autoComplete="name"
							textContentType="name"
							autoCapitalize="words"
							maxLength={80}
							editable={!busy}
							onSubmitEditing={() => void saveName()}
							returnKeyType="send"
						/>
						<Pressable
							style={[styles.cta, (busy || !name.trim()) && styles.ctaOff]}
							onPress={() => void saveName()}
							disabled={busy || !name.trim()}
							accessibilityRole="button"
						>
							{busy ? (
								<ActivityIndicator color={colors.onCard} />
							) : (
								<Text style={styles.ctaTxt}>Send</Text>
							)}
						</Pressable>
						{error ? <Text style={styles.error}>{error}</Text> : null}
					</>
				) : null}

				{stage === "sent" ? (
					<>
						{mayNotify ? (
							<View style={styles.notify}>
								<Text style={styles.notifyTxt}>
									{`Get notified when ${first} replies`}
								</Text>
								<Pressable
									onPress={() => {
										setMayNotify(false);
										void askForPush();
									}}
									hitSlop={12}
									accessibilityRole="button"
								>
									<Text style={styles.notifyOn}>Turn on</Text>
								</Pressable>
							</View>
						) : null}
						{field}
					</>
				) : null}
			</Animated.View>
		</KeyboardAvoidingView>
	);
}

/** The community the buyer liked last, other than this one, once it is known. */
function useLastLiked(here: string | null): string | null {
	const items = useSavedStore((s) => s.items);
	const last = items.find((i) => i.kind === "community" && i.id !== here);
	const row = useSavedRowsStore((s) => (last ? s.rows[last.id] : undefined));
	return row?.status === "ready" ? row.title : null;
}

function About({ place }: { place: AskPlace }) {
	return (
		<View style={styles.place}>
			{place.cover ? (
				<Image
					resizeMethod="resize"
					source={{ uri: coverWideUrl(place.cover) }}
					style={styles.placeCover}
				/>
			) : (
				<View style={styles.placeCover} />
			)}
			<View style={styles.whoText}>
				<NativeText style={styles.placeName} numberOfLines={1}>
					{place.name}
				</NativeText>
				{place.where ? (
					<NativeText style={styles.placeSub} numberOfLines={1}>
						{place.where}
					</NativeText>
				) : null}
			</View>
		</View>
	);
}

function SignIn({
	title,
	busy,
	error,
	onApple,
	onGoogle,
	onBack,
}: {
	title: string;
	busy: boolean;
	error: string | null;
	onApple: () => void;
	onGoogle: () => void;
	onBack: () => void;
}): ReactNode {
	const [apple, setApple] = useState(false);
	useEffect(() => {
		void appleSignInAvailable().then(setApple);
	}, []);
	return (
		<>
			<Text style={styles.heading}>{title}</Text>
			{apple ? (
				<AppleAuthentication.AppleAuthenticationButton
					buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
					buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
					cornerRadius={radii.btn}
					style={styles.apple}
					onPress={busy ? () => {} : onApple}
				/>
			) : null}
			<GoogleButton
				label="Sign in with Google"
				onPress={onGoogle}
				disabled={busy}
			/>
			{error ? <Text style={styles.error}>{error}</Text> : null}
			<View style={styles.links}>
				<Pressable
					onPress={onBack}
					disabled={busy}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.link}>Back</Text>
				</Pressable>
				<Pressable
					onPress={() => router.push("/auth")}
					disabled={busy}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.link}>Use email</Text>
				</Pressable>
			</View>
		</>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, justifyContent: "flex-end" },
	backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
	sheet: {
		flexShrink: 1,
		backgroundColor: colors.surface,
		borderTopLeftRadius: radii.sheet,
		borderTopRightRadius: radii.sheet,
		paddingTop: 8,
		paddingHorizontal: 20,
		gap: 12,
	},
	grabber: {
		width: 36,
		height: 5,
		borderRadius: radii.pill,
		backgroundColor: colors.ink3,
		alignSelf: "center",
	},
	who: { flexDirection: "row", alignItems: "center", gap: 12 },
	whoText: { flex: 1, minWidth: 0 },
	name: { ...textStyles.sectionHead, color: colors.ink },
	brokerage: { ...textStyles.footnote, color: colors.ink2 },
	close: {
		width: 32,
		height: 32,
		borderRadius: 16,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	closeGlyph: { fontSize: 16, fontWeight: "600", color: colors.ink2 },
	/** On a short phone the questions scroll and the field stays. */
	scroll: { flexGrow: 0, flexShrink: 1 },
	body: { gap: 14 },
	place: { flexDirection: "row", alignItems: "center", gap: 12 },
	placeCover: {
		width: 48,
		height: 48,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	placeName: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	placeSub: { ...textStyles.footnote, color: colors.ink2 },
	questions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	question: {
		minHeight: 40,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 15,
		paddingVertical: 9,
		justifyContent: "center",
	},
	questionOn: {
		borderColor: colors.accent,
		backgroundColor: explore.posBg,
	},
	questionTxt: { ...textStyles.footnote, fontWeight: "500", color: colors.ink },
	questionTxtOn: { fontWeight: "600", color: colors.accent },
	sent: { gap: 8 },
	sentTxt: { ...textStyles.note, color: colors.ink3, textAlign: "right" },
	heading: { ...textStyles.sectionHead, color: colors.ink },
	apple: { height: 48, width: "100%" },
	links: {
		flexDirection: "row",
		justifyContent: "space-between",
		paddingVertical: 6,
	},
	link: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 14,
	},
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
	},
	ctaOff: { opacity: 0.6 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	error: { ...textStyles.footnote, color: colors.neg },
	notify: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
		paddingHorizontal: 14,
		paddingVertical: 12,
	},
	notifyTxt: { ...textStyles.footnote, color: colors.ink, flex: 1 },
	notifyOn: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
});
