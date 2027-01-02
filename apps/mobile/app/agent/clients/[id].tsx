/**
 * One of the agent's clients (phase1137), off `/demos/agent-messages-v2`:
 * their messages, the lists sent, what they hearted and passed on, their
 * notes and their new homes, on one page in the order they came. Opened from
 * the Agent tab, a notice, or an email's link; the buyer's side is
 * `app/messages/[id].tsx`.
 *
 * The foot is the same for every client (phase1172; owner, 2026-12-22, of a
 * client with no account: 「如果用户没有注册 现在不允许说话 那发送的那些东西却可以
 * 看到 很奇怪」, 「没装app的也可以写 但是提示收不到」, 「做」 on
 * `/demos/client-chat-v2`): the message field with a ＋ for photos and videos
 * (phase1174), Community Picks, one community by itself (phase1673) and homes
 * for sale. What is written to a client with no account waits for them; the line
 * under it says so and offers to invite them. Share link and ＋ Send picks,
 * which stood there, are gone: a list's link is on the list's own page.
 */
import type { Client } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, Text } from "react-native";
import { ThreadBar } from "../../../components/messages/ThreadBar";
import {
	MessageFoot,
	SignedOutThread,
	ThreadPage,
} from "../../../components/messages/ThreadPage";
import { PageBar } from "../../../components/page-bar/PageBar";
import { useConversation } from "../../../hooks/use-conversation";
import { openedClients } from "../../../hooks/use-person";
import { useThreadMoves } from "../../../hooks/use-thread-moves";
import {
	type ClientDetail,
	type PickListItem,
	actOnClient,
	getClient,
	problem,
	sendToClient,
	updatePick,
} from "../../../lib/agent/api";
import {
	homesToReview,
	homesToSend,
	inviteText,
	linkToShare,
} from "../../../lib/agent/clients";
import { sendPicksTo } from "../../../lib/agent/picks-to";
import { CLIENTS, ONE_COMMUNITY, PICKS } from "../../../lib/agent/words";
import { clientMark } from "../../../lib/messages/marks";
import { sendMedia } from "../../../lib/messages/send-media";
import { useAgentStore } from "../../../state/agent";
import { useAuthStore } from "../../../state/auth";
import { useInboxMarks } from "../../../state/inbox-marks";
import { colors, explore, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

/** Back to where it was opened from; from an email's link, to the Agent tab. */
const leave = () =>
	router.canGoBack() ? router.back() : router.replace("/(tabs)/agent");

/** The agent's screens are English. */
const say = (line: string) => line;

export default function ClientScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const known = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	if (userId)
		return <ClientThread key={`${userId}:${id}`} id={id} userId={userId} />;
	return <SignedOutThread known={known} onBack={leave} />;
}

function ClientThread({ id, userId }: { id: string; userId: string }) {
	const kept = useAgentStore((s) =>
		s.userId === userId ? s.clients.find((c) => c.key === id) : undefined,
	);
	const markRead = useAgentStore((s) => s.readClient);
	const loadPicks = useAgentStore((s) => s.loadPicks);

	const fetch = useCallback(() => getClient(id), [id]);
	// Opened: read, and no longer marked unread by hand (phase1151).
	const onPage = useCallback(
		(page: ClientDetail) => {
			openedClients.set(`${userId}:${id}`, page);
			const me = useAuthStore.getState().session?.user.id;
			// The row it was opened from goes by their list's id while they have
			// no account, and by their conversation's once they do (phase1646).
			for (const key of new Set([id, page.client.key])) {
				markRead(key);
				if (me) useInboxMarks.getState().setUnread(me, clientMark(key), false);
			}
		},
		[markRead, id, userId],
	);
	const c = useConversation({
		fetch,
		post: (messageId, body) => sendToClient(id, { id: messageId, body }),
		onPage,
	});
	const page = c.page;
	const client: Client | null = page?.client ?? kept ?? null;
	useThreadMoves(client?.threadId ?? null, c.reload);
	const who = client ? greetingName(client.name) : "";

	/** The invitation and their list's link, by the share sheet; a list not yet shared is, by this. */
	const invite = async () => {
		if (!page) return;
		const list = linkToShare(page.picks);
		const shared = await Share.share({
			message: inviteText(who, list?.url ?? null),
		}).catch(() => null);
		if (!list?.draft || shared?.action !== Share.sharedAction) return;
		await updatePick(list.id, { shared: true });
		c.reload();
		void loadPicks();
	};

	/** It was somebody else who opened this client's link (phase1636). */
	const part = (account: string) =>
		Alert.alert(
			`Not ${who}?`,
			`${account} keeps what they picked, on a page of their own. ${who}’s link is for ${who} again.`,
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: `Not ${who}`,
					onPress: async () => {
						const r = await actOnClient(id, { action: "part" });
						if (!r.ok) return Alert.alert(problem(r));
						c.reload();
						void loadPicks();
					},
				},
			],
		);
	const joined = page?.joined ?? null;
	const account = joined?.name ?? "Someone";
	// The account goes by the name the agent knows them by: said once.
	const sameName =
		joined !== null &&
		joined.name?.trim().toLowerCase() === client?.name.trim().toLowerCase();

	return (
		<ThreadPage
			bar={
				client ? (
					<ThreadBar
						name={client.name}
						// Under the name the agent gave them, the account's own.
						{...(joined
							? {
									sub:
										joined.name && !sameName
											? `${joined.name} in the app`
											: "In the app",
								}
							: {})}
						photoUrl={null}
						onBack={leave}
						{...(page
							? {
									onPerson: () =>
										router.push({
											pathname: "/agent/clients/about/[id]",
											params: { id },
										}),
								}
							: {})}
					/>
				) : (
					<PageBar onBack={leave} title={CLIENTS} collapsed />
				)
			}
			items={page?.items ?? null}
			conversation={c}
			{...(page && page.client.threadId === null
				? { undelivered: { name: who, onInvite: () => void invite() } }
				: {})}
			{...(page?.client.threadId && page.blocked === null
				? { hearsOf: who }
				: {})}
			{...(joined
				? {
						joined: {
							at: joined.at,
							line: (
								<>
									{joined.by === "link"
										? `${account} joined from your own link.`
										: `${account} joined from ${sameName ? "your" : `${who}’s`} link.`}
									{joined.doubt ? (
										<Text
											style={styles.part}
											onPress={() => part(account)}
											accessibilityRole="button"
										>
											{`  Not ${who}?`}
										</Text>
									) : null}
								</>
							),
						},
					}
				: {})}
		>
			{page ? (
				<>
					{page.blocked === null ? <NewHomes lists={page.picks} /> : null}
					<MessageFoot
						name={who}
						blocked={page.blocked}
						onUnblock={() =>
							void actOnClient(id, { action: "unblock" }).then(() => c.reload())
						}
						conversation={c}
						plus={[
							{
								label: PICKS.one,
								onPress: () =>
									sendPicksTo(userId, { ...page.client, chat: id }),
							},
							{
								label: ONE_COMMUNITY,
								onPress: () =>
									router.push({
										pathname: "/agent/client-community",
										params: {
											id,
											name: page.client.name,
											inApp: page.client.threadId === null ? "0" : "1",
										},
									}),
							},
							{
								label: "Homes for sale",
								onPress: () =>
									router.push({
										pathname: "/agent/client-homes",
										params: {
											id,
											name: page.client.name,
											inApp: page.client.threadId === null ? "0" : "1",
										},
									}),
							},
							{
								label: "Photos and videos",
								onPress: () =>
									void sendMedia(
										c,
										(messageId, media) =>
											sendToClient(id, { id: messageId, body: "", media }),
										say,
									),
							},
						]}
					/>
				</>
			) : null}
		</ThreadPage>
	);
}

/**
 * "3 new homes to send · Review ›", a list at a time. Tapped, it is gone,
 * whether they are sent or not (phase1671; owner, 2027-01-01:
 * 「点了review之后不管发不发都取消这个提示」): at once here, and for good by the
 * page it opens, which tells the server they were looked at.
 */
function NewHomes({ lists }: { lists: readonly PickListItem[] }) {
	const [looked, setLooked] = useState<ReadonlySet<string>>(new Set());
	const next = homesToReview(lists, looked);
	if (!next) return null;
	return (
		<Pressable
			style={({ pressed }) => [styles.homes, pressed && styles.down]}
			onPress={() => {
				setLooked(new Set([...looked, ...next.homes]));
				router.push({ pathname: "/agent/picks/send", params: { id: next.id } });
			}}
			accessibilityRole="button"
		>
			<Text style={styles.homesTxt}>{homesToSend(next.homes.length)}</Text>
			<Text style={styles.homesTxt}>Review ›</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	down: { opacity: 0.8 },
	part: { fontWeight: "700", color: colors.accent },
	homes: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: 48,
		borderRadius: radii.tile,
		backgroundColor: explore.posBg,
		paddingHorizontal: 14,
		marginBottom: 12,
	},
	homesTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: explore.posInk,
	},
});
