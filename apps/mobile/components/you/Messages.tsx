/**
 * Messages — the buyer's conversations with agents (phase1137), over the
 * Community Picks sent to them; nothing shows until there is one. The last
 * answer is kept on the phone and drawn at once, and read again when the tab
 * is shown, as `AgentPicks` is.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Text as NativeText, Pressable, StyleSheet, View } from "react-native";
import { lastLine, rowTime } from "../../lib/messages/thread";
import { useMessagesStore } from "../../state/messages";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { Text, useTx } from "../Text";

export function Messages({ userId }: { userId: string | null }) {
	const say = useTx();
	const kept = useMessagesStore((s) => s.threads);
	const keptFor = useMessagesStore((s) => s.userId);
	const load = useMessagesStore((s) => s.load);
	useFocusEffect(
		useCallback(() => {
			if (userId) void load(userId);
		}, [userId, load]),
	);

	const threads = userId && keptFor === userId ? kept : [];
	if (threads.length === 0) return null;
	const now = new Date();
	return (
		<>
			<Text style={styles.head}>Messages</Text>
			<View style={styles.card}>
				{threads.map((t, i) => {
					const line = lastLine(t.last);
					const body = t.last.question ? say(line) : line;
					return (
						<Pressable
							key={t.id}
							style={[styles.row, i === 0 && styles.rowFirst]}
							onPress={() =>
								router.push({
									pathname: "/messages/[id]",
									params: { id: t.id },
								})
							}
							accessibilityRole="button"
						>
							<Face name={t.agent.name} photoUrl={t.agent.photoUrl} size={44} />
							<View style={styles.text}>
								<View style={styles.top}>
									<NativeText style={styles.name} numberOfLines={1}>
										{t.agent.name}
									</NativeText>
									<Text style={styles.time}>{rowTime(t.last.at, now)}</Text>
								</View>
								<View style={styles.top}>
									<NativeText
										style={[styles.last, t.unread && styles.lastUnread]}
										numberOfLines={1}
									>
										{t.last.mine ? `${say("You:")} ${body}` : body}
									</NativeText>
									{t.unread ? <View style={styles.dot} /> : null}
								</View>
							</View>
						</Pressable>
					);
				})}
			</View>
		</>
	);
}

const styles = StyleSheet.create({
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
	text: { flex: 1, minWidth: 0, gap: 2 },
	top: { flexDirection: "row", alignItems: "center", gap: 8 },
	name: { ...textStyles.headline, color: colors.ink, flex: 1 },
	time: { ...textStyles.note, color: colors.ink3 },
	last: { ...textStyles.footnote, color: colors.ink2, flex: 1 },
	lastUnread: { color: colors.ink, fontWeight: "600" },
	dot: {
		width: 9,
		height: 9,
		borderRadius: 5,
		backgroundColor: colors.accent,
	},
});
