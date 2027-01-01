/**
 * A buyer's conversations and the Community Picks sent to them, one row an
 * agent (phase1148, `lib/messages/inbox.ts`): the Messages tab's list. A row
 * opens the conversation — or the list, while there is no conversation — and
 * each list under it opens by itself.
 *
 * A row pulled left (phase1151, `SwipeRow`) shows Unread — or Read — and
 * Archive; on the page of archived ones, Unarchive and Delete (phase1154). The
 * lists of a phone with no account (phase1643) have neither: no `onArchive`.
 */
import { router } from "expo-router";
import type { ReactNode } from "react";
import {
	Image,
	Text as NativeText,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import type { InboxRow } from "../../lib/messages/inbox";
import { lastIsOurs, lastLine, rowTime } from "../../lib/messages/thread";
import type { BuyerPick } from "../../lib/you/agent-picks";
import { colors, radii, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Face } from "../Face";
import { Text, useTx } from "../Text";
import { SwipeRow } from "./SwipeRow";

const openPick = (p: BuyerPick) =>
	router.push({ pathname: "/picks/[code]", params: { code: p.code } });

export function Inbox({
	rows,
	unread,
	archived = false,
	onArchive,
	onUnread,
	onDelete,
	foot,
}: {
	rows: readonly InboxRow[];
	/** The rows marked unread by hand, by `mark`. */
	unread: Readonly<Record<string, true>>;
	/** These are the archived ones: the pull shows Unarchive and Delete. */
	archived?: boolean;
	onArchive?: (row: InboxRow, on: boolean) => void;
	onUnread?: (row: InboxRow, on: boolean) => void;
	/** An archived row's Delete. */
	onDelete?: (row: InboxRow) => void;
	/** Inside the card, under the rows. */
	foot?: ReactNode;
}) {
	const say = useTx();
	const now = new Date();
	return (
		<View style={styles.card}>
			{rows.map((r, i) => {
				const t = r.thread;
				const line = t ? lastLine(t.last) : "";
				const body = t && lastIsOurs(t.last) ? say(line) : line;
				const first = r.picks[0];
				const fresh = t?.unread === true || unread[r.mark] === true;
				return (
					<SwipeRow
						key={r.key}
						actions={
							!onArchive
								? []
								: archived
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
												label: fresh ? "Read" : "Unread",
												tone: "accent",
												onPress: () => onUnread?.(r, !fresh),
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
							style={[styles.row, i > 0 && styles.rule]}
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
											style={[styles.last, fresh && styles.lastUnread]}
											numberOfLines={1}
										>
											{t.last.mine ? `${say("You:")} ${body}` : body}
										</NativeText>
										{fresh ? <View style={styles.dot} /> : null}
									</View>
								) : null}
								{r.picks.map((p, n) => (
									<Pressable
										key={p.code}
										style={styles.pick}
										onPress={() => openPick(p)}
										accessibilityRole="button"
									>
										{/* The list's name is the agent's own words; once, when the
										    last message is this list itself. */}
										{r.picks.length === 1 && line === p.title ? null : (
											<View style={styles.top}>
												<NativeText
													style={[
														t ? styles.pickTitle : styles.last,
														!t && fresh && styles.lastUnread,
													]}
													numberOfLines={1}
												>
													{p.title}
												</NativeText>
												{!t && n === 0 && fresh ? (
													<View style={styles.dot} />
												) : null}
											</View>
										)}
										{p.covers.length > 0 ? (
											<View style={styles.covers}>
												{p.covers.map((uri) => (
													<View key={uri}>
														<Image
															resizeMethod="resize"
															source={{ uri }}
															style={styles.cover}
														/>
														{p.likedCovers?.includes(uri) ? (
															<View style={styles.heart}>
																<NativeText style={styles.heartTxt}>
																	♥
																</NativeText>
															</View>
														) : null}
													</View>
												))}
											</View>
										) : null}
									</Pressable>
								))}
							</View>
						</Pressable>
					</SwipeRow>
				);
			})}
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
		alignItems: "flex-start",
		gap: 12,
		paddingVertical: 12,
		paddingHorizontal: 14,
	},
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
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
	pickTitle: { ...textStyles.note, fontSize: 13, color: colors.ink3, flex: 1 },
	covers: { flexDirection: "row", gap: 7 },
	heart: {
		position: "absolute",
		right: -4,
		bottom: -4,
		width: 18,
		height: 18,
		borderRadius: 9,
		backgroundColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	heartTxt: { fontSize: 11, lineHeight: 14, color: redline.saved },
	cover: {
		width: 36,
		height: 36,
		borderRadius: 8,
		backgroundColor: colors.surface2,
	},
});
