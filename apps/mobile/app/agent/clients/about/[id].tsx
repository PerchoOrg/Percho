/**
 * A client, opened by their name over the conversation (phase1662, A of
 * `/demos/chat-menus-v1`): the Community Picks made for them with what they
 * answered, so that nobody scrolls back for them; joining them to a client the
 * agent has under another name; Report and Block at the foot.
 */
import { greetingName } from "@percho/shared/picks";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { CoverMarks } from "../../../../components/CoverMarks";
import { InLanguage } from "../../../../components/Text";
import { PickSummary } from "../../../../components/agent/PickRow";
import {
	Arrow,
	PersonPage,
	PersonRows,
	personStyles,
} from "../../../../components/messages/PersonPage";
import { SignedOutThread } from "../../../../components/messages/ThreadPage";
import { openedClients, usePerson } from "../../../../hooks/use-person";
import {
	type ClientDetail,
	type PickListItem,
	actOnClient,
	getClient,
	problem,
} from "../../../../lib/agent/api";
import { joinedLine, marksOf } from "../../../../lib/agent/clients";
import { pickName } from "../../../../lib/agent/picks";
import { PICKS } from "../../../../lib/agent/words";
import { threadAct } from "../../../../lib/messages/api";
import { openMenu, safetyItems } from "../../../../lib/messages/menu";
import { useAgentStore } from "../../../../state/agent";
import { useAuthStore } from "../../../../state/auth";
import { colors } from "../../../../theme/tokens";
import { textStyles } from "../../../../theme/typography";

/** The agent's screens are English. */
const say = (line: string) => line;

const leave = () =>
	router.canGoBack() ? router.back() : router.replace("/(tabs)/agent");

export default function ClientAboutScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const known = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	if (!userId) return <SignedOutThread known={known} onBack={leave} />;
	return (
		<InLanguage lang="en">
			<ClientAbout key={`${userId}:${id}`} id={id} userId={userId} />
		</InLanguage>
	);
}

function ClientAbout({ id, userId }: { id: string; userId: string }) {
	const fetch = useCallback(() => getClient(id), [id]);
	const { page, take } = usePerson(openedClients, `${userId}:${id}`, fetch);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	if (!page) return <View style={styles.blank} />;
	const { client, joined, joins, picks } = page;

	/** That client's lists are this person's too. */
	const merge = (other: ClientDetail["joins"][number]) =>
		Alert.alert(
			`Merge with ${other.name}?`,
			"Their lists and messages go on one page. This can’t be undone.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Merge",
					onPress: async () => {
						const r = await actOnClient(id, { action: "join", key: other.key });
						if (!r.ok) return Alert.alert(problem(r));
						take(r.data);
						void loadPicks();
					},
				},
			],
		);

	return (
		<PersonPage
			name={client.name}
			photoUrl={null}
			line={joinedLine(client.name, joined)}
			onBack={leave}
			safety={
				client.threadId
					? safetyItems({
							name: greetingName(client.name),
							blockedByMe: page.blocked === "me",
							act: async (action) => {
								const r = await actOnClient(id, await threadAct(action));
								if (r.ok) take(r.data);
								return r;
							},
							say,
						})
					: []
			}
		>
			{picks.length > 0 ? (
				<>
					<Text style={styles.head}>{PICKS.one}</Text>
					<View style={personStyles.card}>
						{picks.map((pick, i) => (
							<ListRow key={pick.id} pick={pick} first={i === 0} />
						))}
					</View>
				</>
			) : null}
			{joins.length > 0 ? (
				<PersonRows
					items={[
						{
							label: "Merge with another client",
							on: true,
							go: () =>
								openMenu(
									joins.map((other) => ({
										label: other.name,
										go: () => merge(other),
									})),
									say,
								),
						},
					]}
				/>
			) : null}
		</PersonPage>
	);
}

/** One list: its name, what they did with it, its covers with their answers. */
function ListRow({ pick, first }: { pick: PickListItem; first: boolean }) {
	const marks = marksOf(pick);
	return (
		<Pressable
			style={({ pressed }) => [
				styles.list,
				!first && personStyles.rule,
				pick.closed && styles.closed,
				pressed && styles.down,
			]}
			onPress={() =>
				router.push({ pathname: "/agent/picks/[id]", params: { id: pick.id } })
			}
			accessibilityRole="button"
		>
			<View style={styles.text}>
				<Text style={styles.name} numberOfLines={2}>
					{pickName(pick)}
				</Text>
				<PickSummary pick={pick} />
				{marks.length > 0 ? (
					<View style={styles.covers}>
						<CoverMarks marks={marks} />
					</View>
				) : null}
			</View>
			<Arrow />
		</Pressable>
	);
}

const styles = StyleSheet.create({
	blank: { flex: 1, backgroundColor: colors.bg },
	head: { ...textStyles.sectionHead, color: colors.ink, marginBottom: 10 },
	list: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 12,
		paddingHorizontal: 14,
	},
	closed: { opacity: 0.6 },
	down: { opacity: 0.8 },
	text: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	covers: { marginTop: 10 },
});
