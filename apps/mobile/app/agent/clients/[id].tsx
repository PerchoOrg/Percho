/**
 * One of the agent's clients (phase1137), off `/demos/agent-messages-v2`:
 * their messages, the lists sent, what they hearted and passed on, their
 * notes and their new homes, on one page in the order they came. Opened from
 * the Agent tab, a notice, or an email's link; the buyer's side is
 * `app/messages/[id].tsx`.
 *
 * A client who has only opened a link on the web cannot be written to: their
 * page has Share link where the message field would be.
 */
import type { Client } from "@percho/shared/messages";
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Alert, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { ui } from "../../../components/agent/picks/flow-ui";
import { ThreadBar } from "../../../components/messages/ThreadBar";
import {
	MessageFoot,
	SignedOutThread,
	ThreadPage,
} from "../../../components/messages/ThreadPage";
import { PageBar } from "../../../components/page-bar/PageBar";
import { useConversation } from "../../../hooks/use-conversation";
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
	homesToSend,
	linkToShare,
	listsWithHomes,
} from "../../../lib/agent/clients";
import { sendText } from "../../../lib/agent/picks";
import { CLIENTS } from "../../../lib/agent/words";
import { haptics } from "../../../lib/haptics";
import { threadAct } from "../../../lib/messages/api";
import { clientMark } from "../../../lib/messages/marks";
import {
	type MenuItem,
	openMenu,
	safetyItems,
} from "../../../lib/messages/menu";
import { useAgentStore } from "../../../state/agent";
import { useAuthStore } from "../../../state/auth";
import { useInboxMarks } from "../../../state/inbox-marks";
import { draftInProgress, usePicksDraft } from "../../../state/picks-draft";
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
			markRead(page.client.key);
			const me = useAuthStore.getState().session?.user.id;
			if (me)
				useInboxMarks
					.getState()
					.setUnread(me, clientMark(page.client.key), false);
		},
		[markRead],
	);
	const c = useConversation({
		fetch,
		post: (messageId, body) => sendToClient(id, { id: messageId, body }),
		onPage,
	});
	const page = c.page;
	const client: Client | null = page?.client ?? kept ?? null;
	const who = client ? greetingName(client.name) : "";

	/** This client's lists are that person's too. */
	const join = (other: { key: string; name: string }) =>
		Alert.alert(
			`Same person as ${other.name}?`,
			"Their lists and messages go on one page. This can’t be undone.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Same person",
					onPress: async () => {
						const r = await actOnClient(id, { action: "join", key: other.key });
						if (!r.ok) return Alert.alert(problem(r));
						c.reload();
						void loadPicks();
					},
				},
			],
		);

	const items: MenuItem[] = page
		? [
				...joinItems(page.joins, join),
				...(page.client.threadId
					? safetyItems({
							name: who,
							blockedByMe: page.blocked === "me",
							act: async (action) => {
								const r = await actOnClient(id, await threadAct(action));
								if (r.ok && action !== "report") c.reload();
								return r;
							},
							say,
						})
					: []),
			]
		: [];

	return (
		<ThreadPage
			bar={
				client ? (
					<ThreadBar
						name={client.name}
						photoUrl={null}
						onBack={leave}
						{...(items.length > 0
							? { onMore: () => openMenu(items, say) }
							: {})}
					/>
				) : (
					<PageBar onBack={leave} title={CLIENTS} collapsed />
				)
			}
			items={page?.items ?? null}
			conversation={c}
			side="agent"
			onPicks={(list) =>
				router.push({ pathname: "/agent/picks/[id]", params: { id: list.id } })
			}
		>
			{page ? (
				<>
					{page.blocked === null ? <NewHomes lists={page.picks} /> : null}
					{page.client.threadId === null ? (
						<OnTheWeb
							name={who}
							lists={page.picks}
							onShared={() => {
								c.reload();
								void loadPicks();
							}}
							onSendPicks={() => sendPicksTo(userId, page.client)}
						/>
					) : (
						<>
							{page.blocked === null ? (
								<Pressable
									style={({ pressed }) => [styles.chip, pressed && styles.down]}
									onPress={() => sendPicksTo(userId, page.client)}
									onPressIn={() => haptics.press()}
									hitSlop={4}
									accessibilityRole="button"
								>
									<Text style={styles.chipTxt}>＋ Send picks</Text>
								</Pressable>
							) : null}
							<MessageFoot
								name={who}
								blocked={page.blocked}
								onUnblock={() =>
									void actOnClient(id, { action: "unblock" }).then(() =>
										c.reload(),
									)
								}
								conversation={c}
							/>
						</>
					)}
				</>
			) : null}
		</ThreadPage>
	);
}

/** "Same person as Lily", or a second menu of the names when there are several. */
function joinItems(
	joins: ClientDetail["joins"],
	join: (other: ClientDetail["joins"][number]) => void,
): MenuItem[] {
	const only = joins[0];
	if (!only) return [];
	if (joins.length === 1)
		return [{ label: `Same person as ${only.name}`, go: () => join(only) }];
	return [
		{
			label: "Same person as…",
			go: () =>
				openMenu(
					joins.map((other) => ({ label: other.name, go: () => join(other) })),
					say,
				),
		},
	];
}

/** Send picks, on this client already; what is sent lands in their conversation. */
function sendPicksTo(userId: string, { name, threadId }: Client) {
	const start = () => {
		usePicksDraft.getState().reset(userId, {
			clients: [name],
			...(threadId ? { threads: { [name]: threadId } } : {}),
			step: 2,
			reached: 2,
		});
		router.push("/agent/picks/new");
	};
	if (!draftInProgress(usePicksDraft.getState().draft, userId)) return start();
	Alert.alert(
		"Start new picks?",
		"The picks you were making will be discarded.",
		[
			{ text: "Cancel", style: "cancel" },
			{ text: "Start new", onPress: start },
		],
	);
}

/** "3 new homes to send · Review ›", a list at a time. */
function NewHomes({ lists }: { lists: readonly PickListItem[] }) {
	const list = listsWithHomes(lists)[0];
	if (!list) return null;
	return (
		<Pressable
			style={({ pressed }) => [styles.homes, pressed && styles.down]}
			onPress={() =>
				router.push({ pathname: "/agent/picks/send", params: { id: list.id } })
			}
			accessibilityRole="button"
		>
			<Text style={styles.homesTxt}>{homesToSend(list.newHomes)}</Text>
			<Text style={styles.homesTxt}>Review ›</Text>
		</Pressable>
	);
}

/** The foot of a client with no account: their list's link, by the share sheet. */
function OnTheWeb({
	name,
	lists,
	onShared,
	onSendPicks,
}: {
	name: string;
	lists: readonly PickListItem[];
	/** A draft was shared: it is a list of theirs now. */
	onShared: () => void;
	onSendPicks: () => void;
}) {
	const list = linkToShare(lists);
	const opened = lists.some((p) => p.openedAt !== null);
	const share = async () => {
		if (!list) return;
		const shared = await Share.share({
			message: sendText(list.title, list.url),
		}).catch(() => null);
		if (!list.draft || shared?.action !== Share.sharedAction) return;
		await updatePick(list.id, { shared: true });
		onShared();
	};
	return (
		<>
			<Text style={styles.web}>
				{opened ? `${name} opened this on the web. ` : ""}
				{`You can message here once ${name} ${name.includes(" ") ? "sign" : "signs"} in to the app.`}
			</Text>
			<View style={styles.pair}>
				{list ? (
					<Pressable
						style={[ui.cta, styles.half]}
						onPress={() => void share()}
						accessibilityRole="button"
					>
						<Text style={ui.ctaTxt}>Share link</Text>
					</Pressable>
				) : null}
				<Pressable
					style={[ui.ghost, styles.half]}
					onPress={onSendPicks}
					accessibilityRole="button"
				>
					<Text style={ui.ghostTxt}>＋ Send picks</Text>
				</Pressable>
			</View>
		</>
	);
}

const styles = StyleSheet.create({
	down: { opacity: 0.8 },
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
	chip: {
		alignSelf: "flex-start",
		minHeight: 36,
		justifyContent: "center",
		borderRadius: radii.pill,
		borderWidth: 1.5,
		borderColor: colors.accent,
		paddingHorizontal: 14,
		marginBottom: 10,
	},
	chipTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	web: { ...textStyles.footnote, color: colors.ink2, marginBottom: 12 },
	pair: { flexDirection: "row", gap: 10 },
	half: { flex: 1 },
});
