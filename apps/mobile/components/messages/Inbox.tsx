/**
 * A buyer's conversations and the Community Picks sent to them, one row an
 * agent (phase1148, `lib/messages/inbox.ts`): the Messages tab's list, and
 * the "Your agent" rows under an agent's own clients. A row opens the
 * conversation — or the list, while there is no conversation — and each list
 * under it opens by itself.
 */
import { router } from "expo-router";
import {
	Image,
	Text as NativeText,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import type { InboxRow } from "../../lib/messages/inbox";
import { lastLine, rowTime } from "../../lib/messages/thread";
import type { BuyerPick } from "../../lib/you/agent-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { Text, useTx } from "../Text";

const openPick = (p: BuyerPick) =>
	router.push({ pathname: "/picks/[code]", params: { code: p.code } });

export function Inbox({ rows }: { rows: readonly InboxRow[] }) {
	const say = useTx();
	const now = new Date();
	return (
		<View style={styles.card}>
			{rows.map((r, i) => {
				const t = r.thread;
				const line = t ? lastLine(t.last) : "";
				const body = t?.last.question ? say(line) : line;
				const first = r.picks[0];
				return (
					<Pressable
						key={r.key}
						style={[styles.row, i === 0 && styles.rowFirst]}
						onPress={() => {
							if (t)
								router.push({
									pathname: "/messages/[id]",
									params: { id: t.id },
								});
							else if (first) openPick(first);
						}}
						accessibilityRole="button"
					>
						<Face name={r.name} photoUrl={r.photoUrl} size={44} />
						<View style={styles.text}>
							<View style={styles.top}>
								<NativeText style={styles.name} numberOfLines={1}>
									{r.name}
								</NativeText>
								<Text style={styles.time}>{rowTime(r.at, now)}</Text>
							</View>
							{t ? (
								<View style={styles.top}>
									<NativeText
										style={[styles.last, t.unread && styles.lastUnread]}
										numberOfLines={1}
									>
										{t.last.mine ? `${say("You:")} ${body}` : body}
									</NativeText>
									{t.unread ? <View style={styles.dot} /> : null}
								</View>
							) : null}
							{r.picks.map((p) => (
								<Pressable
									key={p.code}
									style={styles.pick}
									onPress={() => openPick(p)}
									accessibilityRole="button"
								>
									{/* The list's name is the agent's own words. */}
									<NativeText
										style={t ? styles.pickTitle : styles.last}
										numberOfLines={1}
									>
										{p.title}
									</NativeText>
									{p.covers.length > 0 ? (
										<View style={styles.covers}>
											{p.covers.map((uri) => (
												<Image
													key={uri}
													source={{ uri }}
													style={styles.cover}
												/>
											))}
										</View>
									) : null}
								</Pressable>
							))}
						</View>
					</Pressable>
				);
			})}
		</View>
	);
}

const styles = StyleSheet.create({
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
		alignItems: "flex-start",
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
	pick: { gap: 6, paddingTop: 2 },
	pickTitle: { ...textStyles.note, fontSize: 13, color: colors.ink3 },
	covers: { flexDirection: "row", gap: 7 },
	cover: {
		width: 36,
		height: 36,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
});
