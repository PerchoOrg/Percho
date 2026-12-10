/**
 * One client's Community Picks list as a row (phase888; drawn again in
 * phase894 — owner off `/demos/client-picks-v3`: 「结合s1和s3 格式不要乱」):
 *
 *   [initials]  Client name ················ [status]
 *               Opened 2 h ago · 1 note
 *               [cover][cover][cover][cover] +2
 *
 * The status is at the top right of every row (new homes to send, Opened,
 * Not opened, Closed); under the name one line of when; then the list's
 * covers, the same size and gap on every row, each with the client's heart or
 * pass on its corner, the ones they have not looked at grey. Nothing wraps:
 * the name and the line are one line each, the strip stops at six.
 */
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { PickListItem } from "../../lib/agent/api";
import {
	type PickStatusTone,
	initials,
	pickStatus,
	pickWhen,
} from "../../lib/agent/picks";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Covers drawn before "+n". */
const STRIP = 6;
const COVER = 38;

export function PickRow({
	pick,
	first,
}: { pick: PickListItem; first?: boolean }) {
	const status = pickStatus(pick);
	const marks = pick.marks ?? [];
	const more = marks.length - STRIP;
	return (
		<Pressable
			style={[styles.row, first && styles.first]}
			onPress={() =>
				router.push({ pathname: "/agent/picks/[id]", params: { id: pick.id } })
			}
			accessibilityRole="button"
			accessibilityLabel={`${pick.clientName}. ${status.label}`}
		>
			<View style={styles.avatar}>
				<Text style={styles.initials}>{initials(pick.clientName)}</Text>
			</View>
			<View style={styles.body}>
				<View style={styles.head}>
					<Text style={styles.name} numberOfLines={1}>
						{pick.clientName}
					</Text>
					<Text style={[styles.status, TONE[status.tone]]}>{status.label}</Text>
				</View>
				<Text style={styles.when} numberOfLines={1}>
					{pickWhen(pick)}
				</Text>
				{marks.length > 0 ? (
					<View style={styles.strip}>
						{marks.slice(0, STRIP).map((m) => (
							<View key={m.id} style={styles.coverBox}>
								<View
									style={[
										styles.cover,
										!m.seen && !pick.closed && styles.unseen,
									]}
								>
									{m.cover ? (
										<Image
											source={{ uri: m.cover }}
											style={StyleSheet.absoluteFill}
										/>
									) : null}
								</View>
								{m.verdict ? (
									<View
										style={[
											styles.mark,
											m.verdict === "like" ? styles.like : styles.pass,
										]}
									>
										<Text style={styles.markTxt}>
											{m.verdict === "like" ? "♥" : "✕"}
										</Text>
									</View>
								) : null}
							</View>
						))}
						{more > 0 ? <Text style={styles.more}>+{more}</Text> : null}
					</View>
				) : null}
			</View>
		</Pressable>
	);
}

const TONE: Record<PickStatusTone, { color: string; backgroundColor: string }> =
	{
		act: { color: colors.onCard, backgroundColor: colors.accent },
		open: { color: explore.posInk, backgroundColor: explore.posBg },
		wait: { color: colors.ink2, backgroundColor: colors.surface2 },
		closed: { color: colors.ink3, backgroundColor: colors.surface2 },
	};

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 12,
		paddingVertical: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	first: { borderTopWidth: 0 },
	avatar: {
		width: 40,
		height: 40,
		borderRadius: 20,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: { ...textStyles.headline, color: colors.accent },
	body: { flex: 1, minWidth: 0 },
	head: { flexDirection: "row", alignItems: "center", gap: 8 },
	name: { ...textStyles.headline, color: colors.ink, flex: 1, minWidth: 0 },
	status: {
		...textStyles.caption,
		fontWeight: "700",
		borderRadius: radii.pill,
		paddingHorizontal: 8,
		paddingVertical: 2,
		overflow: "hidden",
	},
	when: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	strip: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
	coverBox: { width: COVER, height: COVER },
	cover: {
		width: COVER,
		height: COVER,
		borderRadius: 8,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	unseen: { opacity: 0.45 },
	mark: {
		position: "absolute",
		top: -4,
		right: -4,
		width: 17,
		height: 17,
		borderRadius: 9,
		borderWidth: 1.5,
		borderColor: colors.bg,
		alignItems: "center",
		justifyContent: "center",
	},
	like: { backgroundColor: colors.neg },
	pass: { backgroundColor: colors.ink2 },
	markTxt: {
		color: colors.onCard,
		fontSize: 9,
		lineHeight: 11,
		fontWeight: "700",
	},
	more: { ...textStyles.footnote, color: colors.ink3, marginLeft: 2 },
});
