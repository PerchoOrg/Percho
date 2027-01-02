/**
 * A buyer's conversation with an agent (phase1137), off
 * `/demos/agent-messages-v2`: opened from the Messages tab (an agent's own,
 * from the Agent tab), a notice, or an email's link. The agent's side is
 * `app/agent/clients/[id].tsx`.
 *
 * The ＋ beside the field sends photos and videos (phase1174) and a place from
 * Saved (phase1172; `app/messages/saved.tsx`) — or, when the reader is an agent
 * themselves, Community Picks and homes as their own clients' page does
 * (phase1179; owner: 「如果我是agent 身份 那就可以发communities / homes. 不论对方是
 * 什么身份」; a list since phase1669, and one community by itself again beside
 * it since phase1673).
 */
import type { BuyerThreadPage, MessageAgent } from "@percho/shared/messages";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { useTx } from "../../components/Text";
import type { PlusItem } from "../../components/messages/ComposerPlus";
import { ThreadBar } from "../../components/messages/ThreadBar";
import {
	MessageFoot,
	SignedOutThread,
	ThreadPage,
} from "../../components/messages/ThreadPage";
import { PageBar } from "../../components/page-bar/PageBar";
import { useConversation } from "../../hooks/use-conversation";
import { openedThreads } from "../../hooks/use-person";
import { useThreadMoves } from "../../hooks/use-thread-moves";
import type { Result } from "../../lib/agent/api";
import { sendPicksTo } from "../../lib/agent/picks-to";
import { ONE_COMMUNITY, PICKS } from "../../lib/agent/words";
import { actOnThread, getThread, sendMessage } from "../../lib/messages/api";
import { agentMark } from "../../lib/messages/marks";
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
	if (userId) return <Thread key={`${userId}:${id}`} id={id} userId={userId} />;
	return <SignedOutThread known={known} onBack={leave} />;
}

function Thread({ id, userId }: { id: string; userId: string }) {
	const say = useTx();
	/** The reader is an agent themselves: this is one agent writing to another. */
	const iAmAgent = useAgentStore(
		(s) => s.agent !== null && s.userId === userId,
	);
	const kept = useMessagesStore((s) => s.threads.find((t) => t.id === id));
	const markRead = useMessagesStore((s) => s.read);

	const fetch = useCallback(() => getThread(id), [id]);
	// Opened: read, and no longer marked unread by hand (phase1151).
	const onPage = useCallback(
		(opened: BuyerThreadPage) => {
			markRead(id);
			const me = useAuthStore.getState().session?.user.id;
			if (!me) return;
			openedThreads.set(`${me}:${id}`, opened);
			useInboxMarks.getState().setUnread(me, agentMark(opened.agent.id), false);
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

	/** The ＋'s photos and videos. */
	const media = (agentId: string): PlusItem => ({
		label: "Photos and videos",
		onPress: () =>
			void sendMedia(
				c,
				(messageId, files) =>
					sendMessage({ id: messageId, agentId, body: "", media: files }),
				say,
			),
	});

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
						{...(page
							? {
									onPerson: () =>
										router.push({
											pathname: "/messages/about/[id]",
											params: { id },
										}),
								}
							: {})}
					/>
				) : (
					<PageBar onBack={leave} title="Messages" collapsed />
				)
			}
			items={page?.items ?? null}
			conversation={c}
			{...(agent && page?.blocked === null
				? {
						hearsOf: firstName(agent.name),
						empty: `You're connected. What ${firstName(agent.name)} sends you comes here.`,
					}
				: {})}
		>
			{page && agent ? (
				<MessageFoot
					name={firstName(agent.name)}
					blocked={page.blocked}
					onUnblock={() =>
						void actOnThread(id, "unblock").then(() => c.reload())
					}
					conversation={c}
					plus={
						// An agent sends Community Picks and homes whoever they write to
						// (phase1179); anybody else, a place from their Saved.
						iAmAgent
							? [
									{
										label: PICKS.one,
										onPress: () =>
											sendPicksTo(userId, { name: agent.name, threadId: id }),
									},
									{
										label: ONE_COMMUNITY,
										onPress: () =>
											router.push({
												pathname: "/agent/client-community",
												params: { agentId: agent.id, name: agent.name },
											}),
									},
									{
										label: "Homes for sale",
										onPress: () =>
											router.push({
												pathname: "/agent/client-homes",
												params: { agentId: agent.id, name: agent.name },
											}),
									},
									media(agent.id),
								]
							: [
									media(agent.id),
									{
										label: "From Saved",
										onPress: () =>
											router.push({
												pathname: "/messages/saved",
												params: { agentId: agent.id },
											}),
									},
								]
					}
				/>
			) : null}
		</ThreadPage>
	);
}
