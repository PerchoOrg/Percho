/**
 * Finding an agent to write to (phase1151; owner 2026-12-22: 「message是空的
 * 时候有没有办法搜索agent 然后说话？」, then 「做」 on
 * `/demos/messages-tab-v6`): a box for an agent's name or a community's, over
 * the agents with a Spotlight on show — those of a community the buyer liked
 * first. Message opens the sheet an agent's button on a card does
 * (`app/ask.tsx`), about the community the search named, if it named one.
 */
import type { FoundAgent } from "@percho/shared/messages";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Text as NativeText, Pressable, StyleSheet, View } from "react-native";
import { contactAgent } from "../../lib/agent/contact";
import { haptics } from "../../lib/haptics";
import { listAgents } from "../../lib/messages/api";
import { communitiesLine, findAgents } from "../../lib/messages/inbox";
import { useSavedStore } from "../../state/saved";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { Text, TextInput } from "../Text";

/** The last answer, so the list is there at once the next time it is shown. */
let known: FoundAgent[] | null = null;

export function AgentFinder({
	intro,
}: {
	/** Shown under the box while nothing is typed: what an empty tab says. */
	intro?: ReactNode;
}) {
	const [agents, setAgents] = useState(known);
	const [query, setQuery] = useState("");
	const saved = useSavedStore((s) => s.items);
	useEffect(() => {
		let live = true;
		void listAgents().then((found) => {
			if (!found) return;
			known = found;
			if (live) setAgents(found);
		});
		return () => {
			live = false;
		};
	}, []);

	const rows = useMemo(
		() =>
			findAgents(
				agents ?? [],
				query,
				saved.map((s) => s.id),
			),
		[agents, query, saved],
	);
	const typed = query.trim();

	return (
		<>
			<TextInput
				style={styles.box}
				value={query}
				onChangeText={setQuery}
				placeholder="Agent’s name or a community"
				placeholderTextColor={colors.ink3}
				autoCorrect={false}
				autoCapitalize="words"
				clearButtonMode="while-editing"
				returnKeyType="search"
			/>
			{typed ? null : intro}
			{agents === null || (rows.length === 0 && !typed) ? null : rows.length ===
				0 ? (
				<Text style={styles.none}>{`No agent matches "${typed}".`}</Text>
			) : (
				<>
					<Text style={styles.head}>Agents on Percho</Text>
					<View style={styles.card}>
						{rows.map((row, i) => {
							const { agent, about } = row;
							return (
								<View
									key={agent.id}
									style={[styles.row, i === 0 && styles.rowFirst]}
								>
									<Face name={agent.name} photoUrl={agent.photoUrl} size={44} />
									<View style={styles.text}>
										<NativeText style={styles.name} numberOfLines={1}>
											{agent.name}
										</NativeText>
										{agent.brokerage ? (
											<NativeText style={styles.firm} numberOfLines={1}>
												{agent.brokerage}
											</NativeText>
										) : null}
										<Text style={styles.places} numberOfLines={1}>
											{communitiesLine(row)}
										</Text>
									</View>
									<Pressable
										style={({ pressed }) => [
											styles.message,
											pressed && styles.down,
										]}
										onPress={() =>
											contactAgent(
												{
													agentId: agent.id,
													name: agent.name,
													brokerage: agent.brokerage,
													phone: agent.phone,
													email: agent.email,
													photoUrl: agent.photoUrl,
												},
												about
													? {
															id: about.id,
															name: about.name,
															where: about.place,
															cover: null,
														}
													: null,
											)
										}
										onPressIn={() => haptics.press()}
										accessibilityRole="button"
									>
										<Text style={styles.messageTxt}>Message</Text>
									</Pressable>
								</View>
							);
						})}
					</View>
				</>
			)}
		</>
	);
}

const styles = StyleSheet.create({
	box: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: 22,
		minHeight: 44,
		paddingHorizontal: 16,
	},
	none: {
		...textStyles.footnote,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 22,
	},
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 22,
		marginBottom: 10,
	},
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 4,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowFirst: { borderTopWidth: 0 },
	text: { flex: 1, minWidth: 0, gap: 1 },
	name: { ...textStyles.headline, color: colors.ink },
	firm: { ...textStyles.footnote, color: colors.ink2 },
	places: { ...textStyles.note, fontSize: 13, color: colors.ink3 },
	message: {
		backgroundColor: colors.cta,
		borderRadius: 18,
		minHeight: 36,
		paddingHorizontal: 16,
		alignItems: "center",
		justifyContent: "center",
	},
	messageTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
	},
	down: { opacity: 0.8 },
});
