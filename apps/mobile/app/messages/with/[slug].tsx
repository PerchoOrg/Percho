/**
 * An agent's own code or link opened on a phone with the app (phase1636,
 * `/demos/picks-who-opened-v2` part 5): the conversation with them. Signed in,
 * it opens at once — reading somebody's code is the asking; signed out, whose
 * it is and why to sign in. On the web it is `/messages/with/<slug>` too.
 *
 * An account with no name is asked for one first (phase1659; owner,
 * 2027-01-01: 「我这边名字一直显示a buyer 不对」). Signing up with an email asks
 * for none, and the agent, who has just met them, had "A buyer" in their
 * messages. Asked once: it is the account's name from then on.
 */
import type { AgentToConnect } from "@percho/shared/messages";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { Face } from "../../../components/Face";
import { Text, TextInput } from "../../../components/Text";
import { PageBar } from "../../../components/page-bar/PageBar";
import { accountName } from "../../../lib/account-name";
import { problem } from "../../../lib/agent/api";
import { setAccountName } from "../../../lib/auth";
import { agentToConnect, connectWith } from "../../../lib/messages/api";
import { firstName } from "../../../lib/messages/thread";
import { useAuthStore } from "../../../state/auth";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

const leave = () =>
	router.canGoBack() ? router.back() : router.replace("/(tabs)/feed");

export default function ConnectScreen() {
	const { slug } = useLocalSearchParams<{ slug: string }>();
	const known = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const named = useAuthStore(
		(s) => accountName(s.session?.user.user_metadata) !== "",
	);
	const [agent, setAgent] = useState<AgentToConnect | null>(null);
	/** Why it did not open, and whether trying again may help. */
	const [stopped, setStopped] = useState<{ line: string; again: boolean }>();

	const connect = useCallback(async () => {
		setStopped(undefined);
		const r = await connectWith(slug);
		if (r.ok) {
			router.replace({
				pathname: "/messages/[id]",
				params: { id: r.data.threadId },
			});
			return;
		}
		setStopped(
			r.error === "own"
				? { line: "This is your own link. Send it to a client.", again: false }
				: r.status === 404
					? { line: "This agent is not on Percho.", again: false }
					: { line: problem(r), again: true },
		);
	}, [slug]);

	// On the screen only: left behind under another page, it does not take its place.
	useFocusEffect(
		useCallback(() => {
			if (known && userId && named) void connect();
		}, [known, userId, named, connect]),
	);

	// Whose it is, for who has yet to sign in or to say their name.
	const look = useCallback(async () => {
		setStopped(undefined);
		const a = await agentToConnect(slug);
		if (a === "none")
			setStopped({ line: "This agent is not on Percho.", again: false });
		else if (a === "failed")
			setStopped({ line: problem({ status: 0, error: "" }), again: true });
		else setAgent(a);
	}, [slug]);
	useEffect(() => {
		if (known && !(userId && named)) void look();
	}, [known, userId, named, look]);

	return (
		<KeyboardAvoidingView style={styles.screen} behavior="padding">
			<PageBar onBack={leave} title="" collapsed />
			<View style={styles.body}>
				{stopped ? (
					<>
						<Text style={styles.line}>{stopped.line}</Text>
						{stopped.again ? (
							<Button
								label="Try again"
								onPress={() => void (userId && named ? connect() : look())}
							/>
						) : null}
					</>
				) : agent && !userId ? (
					<>
						<Face name={agent.name} photoUrl={agent.photoUrl} size={84} />
						<Text
							style={styles.title}
						>{`Connect with ${firstName(agent.name)}`}</Text>
						<Text
							style={styles.line}
						>{`Sign in, and what ${firstName(agent.name)} sends you comes to your Messages.`}</Text>
						<Button label="Sign in" onPress={() => router.push("/auth")} />
					</>
				) : agent && !named ? (
					<>
						<Face name={agent.name} photoUrl={agent.photoUrl} size={84} />
						<Text
							style={styles.title}
						>{`What should ${firstName(agent.name)} call you?`}</Text>
						<NameField />
					</>
				) : (
					<ActivityIndicator color={colors.ink3} />
				)}
			</View>
		</KeyboardAvoidingView>
	);
}

/** The account's name. Once it has one, the page goes on by itself. */
function NameField() {
	const [name, setName] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const save = async () => {
		const typed = name.trim();
		if (!typed || busy) return;
		setError(null);
		setBusy(true);
		const r = await setAccountName(typed);
		if (r.ok) return;
		setBusy(false);
		setError(r.error ?? "Something went wrong. Please try again.");
	};
	return (
		<>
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
				onSubmitEditing={() => void save()}
				returnKeyType="done"
			/>
			{error ? <Text style={styles.line}>{error}</Text> : null}
			<Button
				label="Continue"
				onPress={() => void save()}
				off={busy || !name.trim()}
			/>
		</>
	);
}

function Button({
	label,
	onPress,
	off = false,
}: {
	label: string;
	onPress: () => void;
	off?: boolean;
}) {
	return (
		<Pressable
			style={[styles.cta, off && styles.ctaOff]}
			onPress={onPress}
			disabled={off}
			accessibilityRole="button"
		>
			<Text style={styles.ctaTxt}>{label}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		paddingBottom: 80,
	},
	title: {
		...textStyles.title1,
		color: colors.ink,
		textAlign: "center",
		marginTop: 16,
	},
	line: {
		...textStyles.body,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 8,
	},
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingVertical: 14,
		alignSelf: "stretch",
		marginTop: 20,
	},
	cta: {
		minHeight: 50,
		minWidth: 200,
		borderRadius: radii.btn,
		backgroundColor: colors.cta,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 24,
		marginTop: 24,
	},
	ctaOff: { opacity: 0.6 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
});
