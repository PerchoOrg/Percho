/**
 * A buyer's conversation with an agent (phase1137), off
 * `/demos/agent-messages-v2`: opened from the Messages tab (an agent's own,
 * from the Agent tab), a notice, or an email's link. The agent's side is
 * `app/agent/clients/[id].tsx`.
 *
 * The ＋ beside the field sends photos and videos (phase1174) and a place from
 * Saved (phase1172; `app/messages/saved.tsx`) — or, when the reader is an agent
 * themselves, communities and homes as their own clients' page does
 * (phase1179; owner: 「如果我是agent 身份 那就可以发communities / homes. 不论对方是
 * 什么身份」).
 */
import type { BuyerThreadPage, MessageAgent } from "@percho/shared/messages";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { useTx } from "../../components/Text";
import { ThreadBar } from "../../components/messages/ThreadBar";
import {
	MessageFoot,
	SignedOutThread,
	ThreadPage,
} from "../../components/messages/ThreadPage";
import { PageBar } from "../../components/page-bar/PageBar";
import { useConversation } from "../../hooks/use-conversation";
import { useThreadMoves } from "../../hooks/use-thread-moves";
import type { Result } from "../../lib/agent/api";
import { callAgent, emailAgent } from "../../lib/agent/contact";
import { actOnThread, getThread, sendMessage } from "../../lib/messages/api";
import { agentMark } from "../../lib/messages/marks";
import { openMenu, safetyItems } from "../../lib/messages/menu";
import { sendMedia } from "../../lib/messages/send-media";
import { firstName } from "../../lib/messages/thread";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useInboxMarks } from "../../state/inbox-marks";
import { useMessagesStore } from "../../state/messages";

/** Back to where it was opened from; from an email's link, to the tab that lists it. */
function leave(): void {
	if (router.canGoBack()) {
		router.back();
		return;
	}
	const { agent, userId } = useAgentStore.getState();
	const me = useAuthStore.getState().session?.user.id ?? null;
	router.replace(
		agent && userId !== null && userId === me
			? "/(tabs)/agent"
			: "/(tabs)/messages",
	);
}

export default function MessagesScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const known = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	if (userId) return <Thread key={`${userId}:${id}`} id={id} />;
	return <SignedOutThread known={known} onBack={leave} />;
}

function Thread({ id }: { id: string }) {
	const say = useTx();
	/** The reader is an agent themselves: this is one agent writing to another. */
	const iAmAgent = useAgentStore(
		(s) =>
			s.agent !== null && s.userId === useAuthStore.getState().session?.user.id,
	);
	const kept = useMessagesStore((s) => s.threads.find((t) => t.id === id));
	const markRead = useMessagesStore((s) => s.read);

	const fetch = useCallback(() => getThread(id), [id]);
	// Opened: read, and no longer marked unread by hand (phase1151).
	const onPage = useCallback(
		(opened: BuyerThreadPage) => {
			markRead(id);
			const me = useAuthStore.getState().session?.user.id;
			if (me)
				useInboxMarks
					.getState()
					.setUnread(me, agentMark(opened.agent.id), false);
		},
		[markRead, id],
	);
	const post = async (
		messageId: string,
		body: string,
	): Promise<Result<BuyerThreadPage>> => {
		if (!agent) return { ok: false, status: 0, error: "" };
		return sendMessage({ id: messageId, agentId: agent.id, body });
	};
	const c = useConversation({ fetch, post, onPage });
	useThreadMoves(id, c.reload);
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
		<ThreadPage
			bar={
				agent ? (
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
				)
			}
			items={page?.items ?? null}
			conversation={c}
			side="buyer"
			{...(agent && page?.blocked === null
				? {
						hearsOf: firstName(agent.name),
						empty: `You're connected. What ${firstName(agent.name)} sends you comes here.`,
					}
				: {})}
			onPicks={(list) =>
				router.push({
					pathname: "/picks/[code]",
					params: { code: list.code },
				})
			}
		>
			{page && agent ? (
				<MessageFoot
					name={firstName(agent.name)}
					blocked={page.blocked}
					onUnblock={() =>
						void actOnThread(id, "unblock").then(() => c.reload())
					}
					conversation={c}
					plus={[
						{
							label: "Photos and videos",
							onPress: () =>
								void sendMedia(
									c,
									(messageId, media) =>
										sendMessage({
											id: messageId,
											agentId: agent.id,
											body: "",
											media,
										}),
									say,
								),
						},
						// An agent sends communities and homes whoever they write to
						// (phase1179); anybody else, a place from their Saved.
						...(iAmAgent
							? [
									{
										label: "Communities",
										onPress: () =>
											router.push({
												pathname: "/agent/send-communities",
												params: { agentId: agent.id },
											}),
									},
									{
										label: "Homes",
										onPress: () =>
											router.push({
												pathname: "/agent/client-homes",
												params: { agentId: agent.id, name: agent.name },
											}),
									},
								]
							: [
									{
										label: "From Saved",
										onPress: () =>
											router.push({
												pathname: "/messages/saved",
												params: { agentId: agent.id },
											}),
									},
								]),
					]}
				/>
			) : null}
		</ThreadPage>
	);
}
