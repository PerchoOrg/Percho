/**
 * Sign-in screen. Pushed over whatever prompted it (a bookmark tap, the You
 * tab's account row); success dismisses it and the caller's surface reacts to
 * the session via `useAuthStore` — nothing is passed back.
 *
 * Laid out the way sign-in screens usually are (phase311, owner: sign-up
 * belongs under the sign-in form, not "New here, or forgot it? Email me a
 * code"):
 *   - Sign in: email + password with "Forgot password?", then "or" Apple and
 *     Google (phase314; under the form since phase315), and "Don't have an
 *     account? Sign up" at the foot.
 *   - Sign up: email + password (`signUpWithPassword`), then "or" Apple and
 *     Google, with "Already have an account? Sign in".
 *   - Forgot password: email → 6-digit code → signed in → Set a password.
 *     `lib/auth-form.ts` explains why recovery is a code rather than a link.
 *
 * Dismissal is driven by the SESSION, not the button handler: whichever path
 * signs in, `onAuthStateChange` fills the store and the effect below leaves
 * the screen — back to the caller, or on to Set a password after a reset.
 *
 * Opened by "agent or buyer?" for an agent (phase876,
 * `lib/agent/role-ask.ts`) it carries `role=agent`: no Cancel and no swipe, a
 * Back to the question instead, sign-up first, and "step 1 of 2". No subtitle
 * (phase884, owner: 「不要小标题解释 以及除了第一页之外的其他bullet points」) —
 * the reasons to sign up are on the question's own page. A buyer had the same
 * page ending on "Not now" until phase1083 (owner 2026-12-20, on
 * `/demos/app-subtraction-v1`): a buyer now goes from the question to the
 * feed, and meets this screen as plain sign-in at the first heart.
 *
 * phase1514 (owner 2026-12-29, 「按照你说的做」 on `/demos/content-first-v1`):
 *   - a phone no account has been signed in on opens on "Create account"
 *     (`useAuthStore`'s `returning`), and one opened by a heart says what it
 *     is keeping: "Save Seven Oaks" (`pendingSaveName`);
 *   - Apple and Google say "Continue with", which is true of both forms —
 *     still under the email form, as he set on 2026-11-14;
 *   - opened from an agent's list on this phone (`keep=<code>`, phase1643) it
 *     says whose list it keeps, with the name the agent knows them by already
 *     in: what the agent calls them, for them to change;
 *   - the foot has "I'm a real estate agent" as a row: it turns this screen
 *     into the agent's (`role=agent`). There is no question to go back to —
 *     the agent's Back takes the tap back and leaves the screen.
 *
 * phase1657 (owner 2027-01-01, 「做吧」 on `/demos/one-account-v2`): on a phone
 * that last signed in with Apple or Google, that button is above the form
 * (`wayOnTop`). Everybody else has the order of 2026-11-14. "Sign in" has no
 * line under it: 「有没有必要说 pick up on any device」.
 */
import * as AppleAuthentication from "expo-apple-authentication";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Text as NativeText,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentRow } from "../components/AgentRow";
import { Face } from "../components/Face";
import { GoogleButton } from "../components/GoogleButton";
import { Text, TextInput } from "../components/Text";
import { PageBar, PageTitle } from "../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../hooks/use-page-collapse";
import {
	appleSignInAvailable,
	outcome,
	requestEmailCode,
	signInWithApple,
	signInWithGoogle,
	signInWithPassword,
	signUpWithPassword,
	verifyEmailCode,
} from "../lib/auth";
import {
	MIN_PASSWORD_LENGTH,
	credentialMessage,
	isEmailShaped,
	normalizeEmail,
	validateCredentials,
	wayOnTop,
} from "../lib/auth-form";
import { trackUsage } from "../lib/usage/track";
import { useAuthStore } from "../state/auth";
import { firstName, usePhonePicks } from "../state/phone-picks";
import { startAgent, useRoleAsk } from "../state/role-ask";
import { pendingSaveName } from "../state/saved";
import { colors, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";

type Mode = "signIn" | "signUp" | "reset";

const TITLES: Record<Mode, string> = {
	signIn: "Sign in",
	signUp: "Create account",
	reset: "Reset password",
};

export default function AuthScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const session = useAuthStore((s) => s.session);
	const setStage = useRoleAsk((s) => s.set);
	const { role, keep } = useLocalSearchParams<{
		role?: string;
		keep?: string;
	}>();
	const agentFlow = role === "agent";

	// As it was when the page opened: the buttons do not change places while a
	// sign-in that went through is taking the page away.
	const [lastWay] = useState(() => useAuthStore.getState().lastWay);
	// Used here before, so it is there: the form does not move down for it.
	const [appleAvailable, setAppleAvailable] = useState(
		Platform.OS === "ios" && lastWay === "apple",
	);
	const [mode, setMode] = useState<Mode>(() =>
		agentFlow || !useAuthStore.getState().returning ? "signUp" : "signIn",
	);
	/** The place whose heart opened this screen, when the heart said. */
	const [saving] = useState(pendingSaveName);
	/** Reset only: whether the code has been sent and we are waiting for it. */
	const [codeSent, setCodeSent] = useState(false);
	/** The agent's list this is to keep, and what its reader is called. */
	const [list] = useState(() =>
		usePhonePicks.getState().lists.find((l) => l.code === keep),
	);
	const [name, setName] = useState(list?.name ?? "");
	const [naming, setNaming] = useState(!list?.name);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [code, setCode] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const codeRef = useRef<TextInput>(null);
	const passwordRef = useRef<TextInput>(null);
	// Read inside the session effect without making it re-run on mode changes.
	const modeRef = useRef<Mode>(mode);
	modeRef.current = mode;

	useEffect(() => {
		appleSignInAvailable().then(setAppleAvailable);
	}, []);

	// Session appeared → whichever path produced it, this screen is done. A
	// reset lands signed in with no password yet, so it goes on to set one.
	useEffect(() => {
		if (!session) return;
		if (modeRef.current === "reset") router.replace("/set-password");
		else router.back();
	}, [session]);

	const switchMode = (next: Mode) => {
		setMode(next);
		setCodeSent(false);
		setCode("");
		setPassword("");
		setError(null);
	};

	const runApple = async () => {
		setError(null);
		setBusy(true);
		const res = await signInWithApple(name.trim() || undefined);
		trackUsage({ type: "auth", method: "apple", mode, ...outcome(res) });
		setBusy(false);
		if (!res.ok && res.error) setError(res.error);
	};

	const runGoogle = async () => {
		setError(null);
		setBusy(true);
		const res = await signInWithGoogle();
		trackUsage({ type: "auth", method: "google", mode, ...outcome(res) });
		setBusy(false);
		if (!res.ok && res.error) setError(res.error);
	};

	const submitPassword = async () => {
		const problem = validateCredentials(email, password);
		if (problem) {
			setError(
				mode === "signUp" && problem === "password"
					? `Use at least ${MIN_PASSWORD_LENGTH} characters.`
					: credentialMessage(problem),
			);
			return;
		}
		setError(null);
		setBusy(true);
		const addr = normalizeEmail(email);
		const res =
			mode === "signUp"
				? await signUpWithPassword(addr, password, name.trim() || undefined)
				: await signInWithPassword(addr, password);
		trackUsage({ type: "auth", method: "password", mode, ...outcome(res) });
		setBusy(false);
		// Success dismisses via the session effect; only failure lands here.
		if (!res.ok) setError(res.error ?? "That didn’t work.");
	};

	const sendCode = async () => {
		const addr = normalizeEmail(email);
		if (!isEmailShaped(addr)) {
			setError(credentialMessage("email"));
			return;
		}
		setError(null);
		setBusy(true);
		const res = await requestEmailCode(addr);
		setBusy(false);
		if (!res.ok) {
			setError(res.error ?? "Couldn’t send the code.");
			return;
		}
		setEmail(addr);
		setCodeSent(true);
		setTimeout(() => codeRef.current?.focus(), 50);
	};

	const submitCode = async () => {
		if (code.trim().length < 6) {
			setError("Enter the 6-digit code from the email.");
			return;
		}
		setError(null);
		setBusy(true);
		const res = await verifyEmailCode(email, code);
		setBusy(false);
		// Success moves on via the session effect; only failure lands here.
		if (!res.ok) setError(res.error ?? "That code didn’t work.");
	};

	const emailInput = (
		<TextInput
			style={styles.input}
			value={email}
			onChangeText={setEmail}
			placeholder="Email address"
			placeholderTextColor={colors.ink3}
			keyboardType="email-address"
			autoCapitalize="none"
			autoCorrect={false}
			autoComplete="email"
			textContentType={mode === "signUp" ? "emailAddress" : "username"}
			editable={!busy && !codeSent}
			onSubmitEditing={() =>
				mode === "reset" ? sendCode() : passwordRef.current?.focus()
			}
			returnKeyType={mode === "reset" ? "send" : "next"}
			submitBehavior="submit"
		/>
	);

	/** "I'm a real estate agent" taken back: the phone owes nothing again. */
	const leaveAgent = () => {
		setStage("none");
		router.back();
	};

	/** The foot's row: this screen becomes the agent's first step. */
	const becomeAgent = () => {
		startAgent("sign-in");
		router.setParams({ role: "agent" });
		switchMode("signUp");
	};

	const keeping = mode === "signUp" && !agentFlow && saving !== null;
	const title =
		mode !== "signUp"
			? TITLES[mode]
			: agentFlow
				? "Create your agent account"
				: keeping
					? `Save ${saving}`
					: TITLES.signUp;

	const agentName = list ? firstName(list.agent.name) : null;
	const sub =
		mode === "reset"
			? "We’ll email you a 6-digit code. Enter it, then choose a new password."
			: agentFlow || mode === "signIn"
				? null
				: agentName
					? `Keep ${agentName}’s list, and hear when ${agentName} writes.`
					: keeping
						? "Create an account to keep it on any device."
						: "Keep what you save.";

	const cta = (label: string, onPress: () => void) => (
		<Pressable
			style={[styles.cta, busy && styles.ctaDisabled]}
			onPress={onPress}
			disabled={busy}
			accessibilityRole="button"
		>
			{busy ? (
				<ActivityIndicator color={colors.onCard} />
			) : (
				<Text style={styles.ctaTxt}>{label}</Text>
			)}
		</Pressable>
	);

	const appleButton = appleAvailable ? (
		<AppleAuthentication.AppleAuthenticationButton
			buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
			buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
			cornerRadius={radii.btn}
			style={styles.appleBtn}
			onPress={busy ? () => {} : runApple}
		/>
	) : null;
	const googleButton = (
		<GoogleButton
			label="Continue with Google"
			onPress={runGoogle}
			disabled={busy}
		/>
	);
	const or = <Text style={styles.divider}>or</Text>;
	const last = wayOnTop(mode, lastWay);
	const onTop = last === "apple" && !appleAvailable ? null : last;

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			{agentFlow ? (
				<>
					<Stack.Screen options={{ gestureEnabled: false }} />
					<PageBar
						onBack={leaveAgent}
						discLabel="Back"
						title={title}
						collapsed={collapsed}
						right={<Text style={styles.step}>STEP 1 OF 2</Text>}
					/>
				</>
			) : (
				<PageBar
					onClose={() => router.back()}
					discLabel="Close sign-in"
					title={title}
					collapsed={collapsed}
				/>
			)}
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{title}
				</PageTitle>
				{sub ? (
					<Text style={styles.sub}>{sub}</Text>
				) : (
					<View style={styles.titleGap} />
				)}

				{mode === "reset" ? (
					<>
						{emailInput}
						{codeSent ? (
							<>
								<Text style={styles.codeHint}>
									Enter the 6-digit code sent to {email}.
								</Text>
								<TextInput
									ref={codeRef}
									style={styles.input}
									value={code}
									onChangeText={setCode}
									placeholder="123456"
									placeholderTextColor={colors.ink3}
									keyboardType="number-pad"
									textContentType="oneTimeCode"
									editable={!busy}
									onSubmitEditing={submitCode}
									returnKeyType="done"
									maxLength={6}
								/>
								{cta("Continue", submitCode)}
							</>
						) : (
							cta("Send code", sendCode)
						)}
					</>
				) : (
					<>
						{agentName && mode === "signUp" && !agentFlow ? (
							naming ? (
								<TextInput
									style={styles.input}
									value={name}
									onChangeText={setName}
									placeholder="Your name"
									placeholderTextColor={colors.ink3}
									textContentType="name"
									autoComplete="name"
									maxLength={80}
									editable={!busy}
								/>
							) : (
								<View style={styles.name}>
									<Face name={name} photoUrl={null} size={38} />
									<View style={styles.nameText}>
										<NativeText style={styles.nameIs} numberOfLines={1}>
											{name}
										</NativeText>
										<Text
											style={styles.nameOf}
										>{`The name ${agentName} knows you by`}</Text>
									</View>
									<Pressable
										onPress={() => setNaming(true)}
										hitSlop={12}
										accessibilityRole="button"
									>
										<Text style={styles.footLink}>Change</Text>
									</Pressable>
								</View>
							)
						) : null}
						{onTop ? (
							<>
								{onTop === "apple" ? appleButton : googleButton}
								{or}
							</>
						) : null}
						{emailInput}
						<TextInput
							// A field of its own: iOS goes on offering a strong password in
							// one that began as a new password (phase1645).
							key={mode}
							ref={passwordRef}
							style={styles.input}
							value={password}
							onChangeText={setPassword}
							placeholder={
								mode === "signUp"
									? `Password (${MIN_PASSWORD_LENGTH}+ characters)`
									: "Password"
							}
							placeholderTextColor={colors.ink3}
							secureTextEntry
							autoCapitalize="none"
							autoCorrect={false}
							autoComplete={
								mode === "signUp" ? "new-password" : "current-password"
							}
							textContentType={mode === "signUp" ? "newPassword" : "password"}
							editable={!busy}
							onSubmitEditing={submitPassword}
							returnKeyType="go"
						/>
						{mode === "signIn" ? (
							<Pressable
								style={styles.forgot}
								onPress={() => switchMode("reset")}
								disabled={busy}
								accessibilityRole="button"
							>
								<Text style={styles.linkTxt}>Forgot password?</Text>
							</Pressable>
						) : null}
						{cta(
							mode === "signUp" ? "Create account" : "Sign in",
							submitPassword,
						)}
					</>
				)}

				{/* Apple and Google sit under the email form, after an "or"
				    (owner 2026-11-14: "Sign in with Google 放到登录框下面") —
				    the agent's page has them too (phase885). The one used here
				    last is above the form instead (phase1657). */}
				{mode === "reset" ? null : onTop ? (
					<View style={styles.other}>
						{onTop === "apple" ? googleButton : appleButton}
					</View>
				) : (
					<>
						{or}
						{appleButton}
						<View style={styles.other}>{googleButton}</View>
					</>
				)}

				{error ? <Text style={styles.error}>{error}</Text> : null}

				<View style={styles.foot}>
					{mode === "signIn" ? (
						<Text style={styles.footTxt}>
							Don’t have an account?{" "}
							<Text
								style={styles.footLink}
								onPress={() => switchMode("signUp")}
								accessibilityRole="button"
							>
								Sign up
							</Text>
						</Text>
					) : mode === "signUp" ? (
						<Text style={styles.footTxt}>
							Already have an account?{" "}
							<Text
								style={styles.footLink}
								onPress={() => switchMode("signIn")}
								accessibilityRole="button"
							>
								Sign in
							</Text>
						</Text>
					) : (
						<Text
							style={styles.footLink}
							onPress={() => switchMode("signIn")}
							accessibilityRole="button"
						>
							Back to sign in
						</Text>
					)}
					{!agentFlow && mode !== "reset" ? (
						<View style={styles.agentRow}>
							<AgentRow onPress={becomeAgent} />
						</View>
					) : null}
				</View>
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { flexGrow: 1, paddingHorizontal: 24 },
	step: { ...textStyles.caption, color: colors.ink3 },
	titleGap: { height: 28 },
	sub: {
		...textStyles.body,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 28,
	},
	appleBtn: { height: 48, width: "100%" },
	/** Under another button: Google's under Apple's, either under "Sign in". */
	other: { marginTop: 12 },
	divider: {
		...textStyles.footnote,
		color: colors.ink3,
		textAlign: "center",
		marginVertical: 16,
	},
	codeHint: { ...textStyles.footnote, color: colors.ink2, marginBottom: 10 },
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 14,
		marginBottom: 12,
	},
	/** What the agent calls them, in the account unless they change it. */
	name: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderRadius: radii.btn,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 10,
		marginBottom: 12,
	},
	nameText: { flex: 1, minWidth: 0 },
	nameIs: { ...textStyles.headline, color: colors.ink },
	nameOf: { ...textStyles.footnote, color: colors.ink2 },
	forgot: {
		alignSelf: "flex-end",
		minHeight: 32,
		justifyContent: "center",
		marginTop: -4,
		marginBottom: 8,
	},
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
	},
	ctaDisabled: { opacity: 0.6 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	linkTxt: { ...textStyles.footnote, color: colors.accent },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 14 },
	/** Pinned to the bottom of the sheet when the form is short. */
	foot: {
		marginTop: "auto",
		paddingTop: 28,
		alignItems: "center",
	},
	footTxt: { ...textStyles.footnote, color: colors.ink2 },
	footLink: { ...textStyles.footnote, color: colors.accent, fontWeight: "600" },
	agentRow: { alignSelf: "stretch", marginTop: 20 },
});
