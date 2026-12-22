/**
 * A buyer's conversation with an agent (phase1136), off
 * `/demos/agent-messages-v2`: opened from the You tab, a notice, or an email's
 * link. The agent's side is `app/agent/clients/[id].tsx`.
 */
import type { BuyerThreadPage, MessageAgent } from "@percho/shared/messages";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, useTx } from "../../components/Text";
import { Composer } from "../../components/messages/Composer";
import { Conversation } from "../../components/messages/Conversation";
import { ThreadBar } from "../../components/messages/ThreadBar";
import { PageBar } from "../../components/page-bar/PageBar";
import { useConversation } from "../../hooks/use-conversation";
import type { Result } from "../../lib/agent/api";
import { callAgent, emailAgent } from "../../lib/agent/contact";
import { actOnThread, getThread, sendMessage } from "../../lib/messages/api";
import { openMenu, safetyItems } from "../../lib/messages/menu";
import { firstName } from "../../lib/messages/thread";
import { useAuthStore } from "../../state/auth";
import { useMessagesStore } from "../../state/messages";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Back to where it was opened from; from an email's link, to the You tab. */
const leave = () =>
	router.canGoBack() ? router.back() : router.replace("/you");

export default function MessagesScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const known = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	if (userId) return <Thread key={`${userId}:${id}`} id={id} />;
	return (
		<View style={styles.screen}>
			<PageBar onBack={leave} title="Messages" collapsed />
			{known ? (
				<State
					line="Sign in to read your messages."
					button="Sign in"
					onPress={() => router.push("/auth")}
				/>
			) : null}
		</View>
	);
}

function Thread({ id }: { id: string }) {
	const insets = useSafeAreaInsets();
	const say = useTx();
	const kept = useMessagesStore((s) => s.threads.find((t) => t.id === id));
	const markRead = useMessagesStore((s) => s.read);

	const fetch = useCallback(() => getThread(id), [id]);
	const onPage = useCallback(() => markRead(id), [markRead, id]);
	const post = async (
		messageId: string,
		body: string,
	): Promise<Result<BuyerThreadPage>> => {
		if (!agent) return { ok: false, status: 0, error: "" };
		return sendMessage({ id: messageId, agentId: agent.id, body });
	};
	const c = useConversation({ fetch, post, onPage });
	const agent: MessageAgent | null = c.page?.agent ?? kept?.agent ?? null;
	const page = c.page;

	const more = () => {
		if (!agent || !page) return;
		const { phone, email } = agent;
		openMenu(
			[
				...(phone
					? [{ label: `Call ${phone}`, go: () => callAgent(phone) }]
					: []),
				{ label: `Email ${email}`, go: () => emailAgent(email) },
				...safetyItems({
					name: firstName(agent.name),
					blockedByMe: page.blocked === "me",
					act: async (action) => {
						const r = await actOnThread(id, action);
						if (r.ok && action !== "report") c.reload();
						return r;
					},
					say,
				}),
			],
			say,
		);
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior="padding"
			keyboardVerticalOffset={Math.min(0, 8 - insets.bottom)}
		>
			{agent ? (
				<ThreadBar
					name={agent.name}
					sub={agent.brokerage}
					photoUrl={agent.photoUrl}
					phone={agent.phone}
					onBack={leave}
					{...(page ? { onMore: more } : {})}
				/>
			) : (
				<PageBar onBack={leave} title="Messages" collapsed />
			)}
			{page ? (
				<Conversation
					items={page.items}
					pending={c.pending}
					side="buyer"
					onPicks={(list) =>
						router.push({
							pathname: "/picks/[code]",
							params: { code: list.code },
						})
					}
				/>
			) : c.failed ? (
				<State
					line={
						c.failed.gone ? "This conversation is not here." : c.failed.line
					}
					{...(c.failed.gone ? {} : { button: "Try again", onPress: c.reload })}
				/>
			) : (
				<View style={styles.fill}>
					<ActivityIndicator color={colors.ink3} />
				</View>
			)}
			{page && agent ? (
				<View style={[styles.foot, { paddingBottom: insets.bottom + 8 }]}>
					{page.blocked === "me" ? (
						<View style={styles.off}>
							<Text style={styles.offTxt}>
								{`You blocked ${firstName(agent.name)}.`}
							</Text>
							<Pressable
								onPress={() =>
									void actOnThread(id, "unblock").then(() => c.reload())
								}
								hitSlop={12}
								accessibilityRole="button"
							>
								<Text style={styles.offBtn}>Unblock</Text>
							</Pressable>
						</View>
					) : page.blocked === "them" ? (
						<Text style={styles.offTxt}>
							Messages are off in this conversation.
						</Text>
					) : (
						<Composer
							value={c.draft}
							onChange={c.setDraft}
							onSend={() => void c.send()}
							sending={c.pending !== null}
							placeholder={`Message ${firstName(agent.name)}`}
						/>
					)}
				</View>
			) : null}
		</KeyboardAvoidingView>
	);
}

function State({
	line,
	button,
	onPress,
}: {
	line: string;
	button?: string;
	onPress?: () => void;
}) {
	return (
		<View style={styles.fill}>
			<Text style={styles.stateTxt}>{line}</Text>
			{button ? (
				<Pressable
					style={styles.stateBtn}
					onPress={onPress}
					accessibilityRole="button"
				>
					<Text style={styles.stateBtnTxt}>{button}</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	fill: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 32,
		gap: 16,
	},
	foot: { paddingHorizontal: 16, paddingTop: 8 },
	off: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 12,
	},
	offTxt: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		paddingVertical: 12,
	},
	offBtn: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	stateTxt: { ...textStyles.body, color: colors.ink2, textAlign: "center" },
	stateBtn: {
		minHeight: 48,
		borderRadius: radii.btn,
		backgroundColor: colors.cta,
		paddingHorizontal: 24,
		justifyContent: "center",
	},
	stateBtnTxt: { ...textStyles.headline, color: colors.onCard },
});
