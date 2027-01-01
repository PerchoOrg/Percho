/**
 * The Agent tab's list (phase1151, `lib/agent/inbox.ts`): a row a person —
 * the agent's clients, and the agents the agent wrote to, told by an "Agent"
 * tag beside the name (owner 2026-12-22: 「不要那个your agent 文字 改成一个
 * agent tag」; "Your agent" in phase1151). A name and one line: the strip of covers a client's
 * row carried until then is on their own page and on Community Picks, and it
 * was what made eight clients a long page (owner 2026-12-22: 「现在显示全部很
 * 长」). A message not read is in bold, with a dot.
 *
 * A row pulled left (`SwipeRow`) shows Unread — or Read — and Archive; on
 * the page of archived ones, Unarchive and Delete (phase1154).
 */
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AgentRow } from "../../lib/agent/inbox";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { SwipeRow } from "../messages/SwipeRow";

function open(row: AgentRow) {
	const { open: o } = row;
	if (o.to === "client")
		router.push({ pathname: "/agent/clients/[id]", params: { id: o.key } });
	else if (o.to === "thread")
		router.push({ pathname: "/messages/[id]", params: { id: o.id } });
	else router.push({ pathname: "/picks/[code]", params: { code: o.code } });
}

export function AgentInbox({
	rows,
	archived = false,
	onArchive,
	onUnread,
	onDelete,
	foot,
}: {
	rows: readonly AgentRow[];
	/** These are the archived ones: the pull shows Unarchive and Delete. */
	archived?: boolean;
	onArchive: (row: AgentRow, on: boolean) => void;
	onUnread: (row: AgentRow, on: boolean) => void;
	/** An archived row's Delete. */
	onDelete?: (row: AgentRow) => void;
	/** The card's last line: "Show more", "Archived". */
	foot?: ReactNode;
}) {
	return (
		<View style={styles.card}>
			{rows.map((r, i) => (
				<SwipeRow
					key={r.key}
					actions={
						archived
							? [
									{
										label: "Unarchive",
										tone: "ink",
										onPress: () => onArchive(r, false),
									},
									{
										label: "Delete",
										tone: "danger",
										onPress: () => onDelete?.(r),
									},
								]
							: [
									{
										label: r.unread ? "Read" : "Unread",
										tone: "accent",
										onPress: () => onUnread(r, !r.unread),
									},
									{
										label: "Archive",
										tone: "ink",
										onPress: () => onArchive(r, true),
									},
								]
					}
				>
					<Pressable
						style={({ pressed }) => [
							styles.row,
							i > 0 && styles.rule,
							r.closed && styles.closed,
							pressed && styles.down,
						]}
						onPress={() => open(r)}
						accessibilityRole="button"
					>
						<Face name={r.name} photoUrl={r.photoUrl} size={44} />
						<View style={styles.text}>
							<View style={styles.line}>
								<View style={styles.who}>
									<Text style={styles.name} numberOfLines={1}>
										{r.name}
									</Text>
									{r.theirs ? (
										<Text style={styles.tag} numberOfLines={1}>
											Agent
										</Text>
									) : null}
								</View>
								{r.time ? <Text style={styles.time}>{r.time}</Text> : null}
							</View>
							<View style={styles.line}>
								<Text
									style={[
										styles.last,
										r.homes && styles.homes,
										r.unread && styles.unread,
									]}
									numberOfLines={1}
								>
									{r.line}
								</Text>
								{r.unread ? <View style={styles.dot} /> : null}
							</View>
						</View>
					</Pressable>
				</SwipeRow>
			))}
			{foot}
		</View>
	);
}

const styles = StyleSheet.create({
	/** Clipped, so a row's action ends at the card's rounded edge. */
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		overflow: "hidden",
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		paddingHorizontal: 14,
		backgroundColor: colors.surface,
	},
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	closed: { opacity: 0.6 },
	down: { opacity: 0.85 },
	text: { flex: 1, minWidth: 0, gap: 2 },
	line: { flexDirection: "row", alignItems: "center", gap: 8 },
	who: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
	},
	name: { ...textStyles.headline, color: colors.ink, flexShrink: 1 },
	/** A word, not a mark: this row is an agent, not a client. */
	tag: {
		...textStyles.note,
		flexShrink: 0,
		fontWeight: "600",
		color: colors.ink2,
		backgroundColor: colors.surface2,
		borderRadius: 6,
		paddingHorizontal: 6,
		paddingVertical: 1,
		overflow: "hidden",
	},
	time: { ...textStyles.note, color: colors.ink3 },
	last: { ...textStyles.footnote, color: colors.ink2, flex: 1 },
	homes: { color: colors.accent, fontWeight: "600" },
	unread: { color: colors.ink, fontWeight: "600" },
	dot: {
		width: 9,
		height: 9,
		borderRadius: 5,
		backgroundColor: colors.accent,
	},
});
