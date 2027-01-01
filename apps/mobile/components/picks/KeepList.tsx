/**
 * The ways from an agent's list on this phone to an account that keeps it
 * (phase1643, `/demos/picks-stay-v1`): under the shortlist once it has gone,
 * and as a strip under the list's row in Messages and its places in Saved.
 * It is offered and can be passed by; nothing on the list waits for it.
 */
import * as AppleAuthentication from "expo-apple-authentication";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { appleSignInAvailable, outcome, signInWithApple } from "../../lib/auth";
import { trackUsage } from "../../lib/usage/track";
import { type PhonePick, firstName } from "../../state/phone-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

const byEmail = (code: string) =>
	router.push({ pathname: "/auth", params: { keep: code } });

/** Under "Sent to Grace". */
export function KeepList({
	list,
	onLater,
}: {
	list: Pick<PhonePick, "code" | "name" | "agent">;
	onLater: () => void;
}) {
	const agent = firstName(list.agent.name);
	const [apple, setApple] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => {
		appleSignInAvailable().then(setApple);
	}, []);
	// Signed in, the page sees the session and this goes away.
	const withApple = async () => {
		setError(null);
		setBusy(true);
		const r = await signInWithApple(list.name ?? undefined);
		trackUsage({
			type: "auth",
			method: "apple",
			mode: "signUp",
			...outcome(r),
		});
		setBusy(false);
		if (!r.ok && r.error) setError(r.error);
	};
	return (
		<View style={s.keep}>
			<Text
				style={s.title}
			>{`Keep this list and hear back from ${agent}`}</Text>
			<Text style={s.line}>
				It stays in your Messages, with what you liked, on any phone.
			</Text>
			{apple ? (
				<AppleAuthentication.AppleAuthenticationButton
					buttonType={
						AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
					}
					buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
					cornerRadius={radii.btn}
					style={s.apple}
					onPress={busy ? () => {} : () => void withApple()}
				/>
			) : null}
			<Pressable
				style={s.email}
				onPress={() => byEmail(list.code)}
				disabled={busy}
				accessibilityRole="button"
			>
				<Text style={s.emailTxt}>Use email</Text>
			</Pressable>
			{error ? <Text style={s.error}>{error}</Text> : null}
			<Pressable style={s.later} onPress={onLater} accessibilityRole="button">
				<Text style={s.laterTxt}>Not now</Text>
			</Pressable>
		</View>
	);
}

/** Under what this phone alone has: why to sign in, and the button. */
export function OnThisPhone({ lists }: { lists: readonly PhonePick[] }) {
	const first = lists[0];
	if (!first) return null;
	const agents = new Set(lists.map((l) => l.agent.name));
	return (
		<View style={s.strip}>
			<View style={s.stripText}>
				<Text style={s.stripHead}>On this phone only</Text>
				<Text style={s.stripLine}>
					{agents.size === 1
						? `Sign in to keep it and hear back from ${firstName(first.agent.name)}.`
						: "Sign in to keep them and hear back."}
				</Text>
			</View>
			<Pressable
				style={s.signIn}
				onPress={() => byEmail(first.code)}
				accessibilityRole="button"
			>
				<Text style={s.signInTxt}>Sign in</Text>
			</Pressable>
		</View>
	);
}

const s = StyleSheet.create({
	keep: {
		marginTop: 18,
		paddingTop: 18,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	title: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 4 },
	apple: { height: 48, width: "100%", marginTop: 14 },
	email: {
		minHeight: 48,
		marginTop: 10,
		borderRadius: radii.btn,
		borderWidth: 1.5,
		borderColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	emailTxt: { ...textStyles.headline, color: colors.accent },
	later: {
		minHeight: 44,
		marginTop: 4,
		marginBottom: -8,
		alignItems: "center",
		justifyContent: "center",
	},
	laterTxt: { ...textStyles.footnote, color: colors.ink2 },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 10 },
	strip: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		backgroundColor: colors.surface2,
		paddingHorizontal: 14,
		paddingVertical: 12,
	},
	stripText: { flex: 1, minWidth: 0 },
	stripHead: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
	},
	stripLine: { ...textStyles.footnote, color: colors.ink2 },
	signIn: {
		minHeight: 44,
		justifyContent: "center",
		borderRadius: radii.pill,
		backgroundColor: colors.accent,
		paddingHorizontal: 18,
	},
	signInTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
	},
});
