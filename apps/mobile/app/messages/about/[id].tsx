/**
 * An agent, opened by their name over the conversation (phase1662, A of
 * `/demos/chat-menus-v1`): their phone and email, which were in the "…" there,
 * and Report and Block at the foot.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { StyleSheet, View } from "react-native";
import { useTx } from "../../../components/Text";
import {
	PersonPage,
	PersonRows,
} from "../../../components/messages/PersonPage";
import { SignedOutThread } from "../../../components/messages/ThreadPage";
import { openedThreads, usePerson } from "../../../hooks/use-person";
import { callAgent, emailAgent } from "../../../lib/agent/contact";
import { actOnThread, getThread } from "../../../lib/messages/api";
import { safetyItems } from "../../../lib/messages/menu";
import { firstName } from "../../../lib/messages/thread";
import { useAuthStore } from "../../../state/auth";
import { colors } from "../../../theme/tokens";

const leave = () =>
	router.canGoBack() ? router.back() : router.replace("/(tabs)/messages");

export default function AgentAboutScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const known = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	if (!userId) return <SignedOutThread known={known} onBack={leave} />;
	return <AgentAbout key={`${userId}:${id}`} id={id} userId={userId} />;
}

function AgentAbout({ id, userId }: { id: string; userId: string }) {
	const say = useTx();
	const fetch = useCallback(() => getThread(id), [id]);
	const { page, reload } = usePerson(openedThreads, `${userId}:${id}`, fetch);
	if (!page) return <View style={styles.blank} />;
	const { agent } = page;
	const { phone, email } = agent;
	return (
		<PersonPage
			name={agent.name}
			photoUrl={agent.photoUrl}
			line={agent.brokerage}
			onBack={leave}
			safety={safetyItems({
				name: firstName(agent.name),
				blockedByMe: page.blocked === "me",
				act: async (action) => {
					const r = await actOnThread(id, action);
					if (r.ok && action !== "report") void reload();
					return r;
				},
				say,
			})}
		>
			<PersonRows
				items={[
					...(phone
						? [{ label: "Call", value: phone, go: () => callAgent(phone) }]
						: []),
					{ label: "Email", value: email, go: () => emailAgent(email) },
				]}
			/>
		</PersonPage>
	);
}

const styles = StyleSheet.create({
	blank: { flex: 1, backgroundColor: colors.bg },
});
